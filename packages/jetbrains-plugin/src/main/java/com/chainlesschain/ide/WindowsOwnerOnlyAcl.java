package com.chainlesschain.ide;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Applies and independently verifies an exact owner-only Windows DACL.
 *
 * <p>Java's {@code AclFileAttributeView} cannot control or verify the
 * SE_DACL_PROTECTED inheritance bit, so it is not sufficient for this bearer
 * token boundary. This helper uses Windows' .NET ACL APIs through the bundled
 * non-interactive PowerShell host, then reads the final descriptor back in the
 * same process. The lockfile token is never passed to the child process.
 */
final class WindowsOwnerOnlyAcl {

    private static final long TIMEOUT_SECONDS = 30;
    private static final int OUTPUT_LIMIT = 64 * 1024;

    private static final String OWNER_ACCESS_FUNCTIONS = String.join("\n",
            "function Read-OwnerAccessAcl([string]$path, [bool]$directory) {",
            "  $sections =",
            "    [System.Security.AccessControl.AccessControlSections]::Access -bor",
            "    [System.Security.AccessControl.AccessControlSections]::Owner",
            "  if ($directory) {",
            "    return [System.Security.AccessControl.DirectorySecurity]::new(",
            "      $path, $sections)",
            "  }",
            "  return [System.Security.AccessControl.FileSecurity]::new(",
            "    $path, $sections)",
            "}",
            "function Test-OwnerAccessAcl($acl, $sid, $rights, $inheritance) {",
            "  $sidType = [System.Security.Principal.SecurityIdentifier]",
            "  $rules = @($acl.GetAccessRules($true, $true, $sidType))",
            "  if (-not ($acl.AreAccessRulesProtected -and",
            "      $acl.GetOwner($sidType).Value -eq $sid.Value -and $rules.Count -eq 1)) {",
            "    return $false",
            "  }",
            "  $actual = $rules[0]",
            "  return ($actual.IdentityReference.Value -eq $sid.Value -and",
            "    $actual.AccessControlType -eq [System.Security.AccessControl.AccessControlType]::Allow -and",
            "    ($actual.FileSystemRights -band $rights) -eq $rights -and",
            "    -not $actual.IsInherited -and $actual.InheritanceFlags -eq $inheritance -and",
            "    $actual.PropagationFlags -eq [System.Security.AccessControl.PropagationFlags]::None)",
            "}",
            "function Set-OwnerOnlyAcl([string]$path, $sid) {",
            "  $attributes = [System.IO.File]::GetAttributes($path)",
            "  if (($attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {",
            "    throw \"refusing reparse-point ACL target: $path\"",
            "  }",
            "  $directory = ($attributes -band [System.IO.FileAttributes]::Directory) -ne 0",
            "  $current = Read-OwnerAccessAcl $path $directory",
            "  $sidType = [System.Security.Principal.SecurityIdentifier]",
            "  if ($current.GetOwner($sidType).Value -ne $sid.Value) {",
            "    throw \"ACL target is not owned by the current identity: $path\"",
            "  }",
            "  $rights = [System.Security.AccessControl.FileSystemRights]::FullControl",
            "  $inheritance = [System.Security.AccessControl.InheritanceFlags]::None",
            "  if ($directory) {",
            "    $inheritance =",
            "      [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor",
            "      [System.Security.AccessControl.InheritanceFlags]::ObjectInherit",
            "  }",
            "  if (Test-OwnerAccessAcl $current $sid $rights $inheritance) { return }",
            "  if ($directory) {",
            "    $security = [System.Security.AccessControl.DirectorySecurity]::new()",
            "    $item = [System.IO.DirectoryInfo]::new($path)",
            "  } else {",
            "    $security = [System.Security.AccessControl.FileSecurity]::new()",
            "    $item = [System.IO.FileInfo]::new($path)",
            "  }",
            "  $rule = [System.Security.AccessControl.FileSystemAccessRule]::new(",
            "    $sid, $rights, $inheritance,",
            "    [System.Security.AccessControl.PropagationFlags]::None,",
            "    [System.Security.AccessControl.AccessControlType]::Allow)",
            "  $security.SetOwner($sid)",
            "  $security.SetAccessRuleProtection($true, $false)",
            "  [void]$security.AddAccessRule($rule)",
            "  $item.SetAccessControl($security)",
            "  $verified = Read-OwnerAccessAcl $path $directory",
            "  if (-not (Test-OwnerAccessAcl $verified $sid $rights $inheritance)) {",
            "    throw \"final ACL is not owner-only for $path\"",
            "  }",
            "}");

    private static final String APPLY_AND_VERIFY_SCRIPT = String.join("\n",
            "param([string]$target)",
            "$ErrorActionPreference = 'Stop'",
            OWNER_ACCESS_FUNCTIONS,
            "$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User",
            "Set-OwnerOnlyAcl $target $sid");

    // Create with the final ACL, rather than relying on the token's default
    // owner. Elevated Windows tokens can create new objects owned by the
    // Administrators group even though the current user is a different SID.
    private static final String CREATE_DIRECTORY_SCRIPT = String.join("\n",
            "param([string]$target)",
            "$ErrorActionPreference = 'Stop'",
            "$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User",
            "$security = [System.Security.AccessControl.DirectorySecurity]::new()",
            "$security.SetOwner($sid)",
            "$security.SetAccessRuleProtection($true, $false)",
            "$inheritance =",
            "  [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor",
            "  [System.Security.AccessControl.InheritanceFlags]::ObjectInherit",
            "$rule = [System.Security.AccessControl.FileSystemAccessRule]::new(",
            "  $sid, [System.Security.AccessControl.FileSystemRights]::FullControl,",
            "  $inheritance, [System.Security.AccessControl.PropagationFlags]::None,",
            "  [System.Security.AccessControl.AccessControlType]::Allow)",
            "[void]$security.AddAccessRule($rule)",
            "[void][System.IO.Directory]::CreateDirectory($target, $security)",
            OWNER_ACCESS_FUNCTIONS,
            "Set-OwnerOnlyAcl $target $sid");

    private static final String CREATE_EMPTY_FILE_SCRIPT = String.join("\n",
            "param([string]$target)",
            "$ErrorActionPreference = 'Stop'",
            "$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User",
            "$security = [System.Security.AccessControl.FileSecurity]::new()",
            "$security.SetOwner($sid)",
            "$security.SetAccessRuleProtection($true, $false)",
            "$rule = [System.Security.AccessControl.FileSystemAccessRule]::new(",
            "  $sid, [System.Security.AccessControl.FileSystemRights]::FullControl,",
            "  [System.Security.AccessControl.InheritanceFlags]::None,",
            "  [System.Security.AccessControl.PropagationFlags]::None,",
            "  [System.Security.AccessControl.AccessControlType]::Allow)",
            "$security.AddAccessRule($rule) | Out-Null",
            "$stream = [System.IO.FileStream]::new(",
            "  $target, [System.IO.FileMode]::CreateNew,",
            "  [System.Security.AccessControl.FileSystemRights]::Write,",
            "  [System.IO.FileShare]::None, 4096,",
            "  [System.IO.FileOptions]::None, $security)",
            "$stream.Dispose()");

    @FunctionalInterface
    interface Runner {
        Result run(List<String> command, long timeoutSeconds) throws IOException;
    }

    static final class Result {
        final int exitCode;
        final String output;

        Result(int exitCode, String output) {
            this.exitCode = exitCode;
            this.output = output == null ? "" : output;
        }
    }

    static final class CommandTimeout extends IOException {
        private static final long serialVersionUID = 1L;
        private final boolean cleanedUp;

        CommandTimeout(long timeoutSeconds, boolean cleanedUp) {
            super("PowerShell ACL command timed out after " + timeoutSeconds + " seconds");
            this.cleanedUp = cleanedUp;
        }
    }

    private WindowsOwnerOnlyAcl() {}

    static void enforce(Path target) throws IOException {
        enforce(target, WindowsOwnerOnlyAcl::runProcess);
    }

    /** Test seam: executes the real command plan through an injected runner. */
    static void enforce(Path target, Runner runner) throws IOException {
        invokeWithTimeoutRetry(target, APPLY_AND_VERIFY_SCRIPT, runner);
    }

    private static void invokeWithTimeoutRetry(Path target, String script, Runner runner)
            throws IOException {
        try {
            invoke(target, script, runner);
        } catch (CommandTimeout timeout) {
            if (!timeout.cleanedUp || Thread.currentThread().isInterrupted()) throw timeout;
            // The owner-only operation is idempotent. Start a fresh command only
            // after the old one exits, and require its complete DACL readback.
            try {
                invoke(target, script, runner);
            } catch (IOException failure) {
                failure.addSuppressed(timeout);
                throw failure;
            }
        }
    }

    static void createDirectory(Path target) throws IOException {
        createDirectory(target, WindowsOwnerOnlyAcl::runProcess);
    }

    static void createDirectory(Path target, Runner runner) throws IOException {
        invokeWithTimeoutRetry(target, CREATE_DIRECTORY_SCRIPT, runner);
    }

    static void createEmptyFile(Path target) throws IOException {
        createEmptyFile(target, WindowsOwnerOnlyAcl::runProcess);
    }

    static void createEmptyFile(Path target, Runner runner) throws IOException {
        invoke(target, CREATE_EMPTY_FILE_SCRIPT, runner);
    }

    private static void invoke(Path target, String script, Runner runner)
            throws IOException {
        String targetLiteral = "'" + target.toAbsolutePath()
                .toString()
                .replace("'", "''") + "'";
        String encodedCommand = Base64.getEncoder().encodeToString(
                ("& { " + script + " } " + targetLiteral)
                        .getBytes(StandardCharsets.UTF_16LE));
        List<String> command = Arrays.asList(
                "powershell.exe",
                "-NoLogo",
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-EncodedCommand",
                encodedCommand);
        Result result = runner.run(command, TIMEOUT_SECONDS);
        if (result == null || result.exitCode != 0) {
            String detail = result == null ? "no process result" : result.output.trim();
            if (detail.isEmpty()) {
                detail = "PowerShell ACL command exited with status "
                        + (result == null ? "unknown" : result.exitCode);
            }
            throw new IOException(detail);
        }
    }

    private static Result runProcess(List<String> command, long timeoutSeconds)
            throws IOException {
        Process process = new ProcessBuilder(command)
                .redirectErrorStream(true)
                .start();
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        AtomicReference<IOException> readFailure = new AtomicReference<>();
        Thread reader = new Thread(() -> drainBounded(
                process.getInputStream(), output, readFailure),
                "chainlesschain-ide-acl-output");
        reader.setDaemon(true);
        reader.start();

        long cleanupDeadline = 0;
        try {
            // This non-interactive command never consumes input. Publish EOF
            // before waiting, rather than holding an unused stdin pipe open.
            process.getOutputStream().close();
            if (process.waitFor(timeoutSeconds, TimeUnit.SECONDS)) {
                cleanupDeadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
                joinUntil(reader, cleanupDeadline);
                if (reader.isAlive()) {
                    throw new IOException("Windows ACL output did not drain within 5 seconds");
                }
                if (readFailure.get() != null) throw readFailure.get();
                return new Result(process.exitValue(),
                        output.toString(StandardCharsets.UTF_8));
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IOException("interrupted while applying Windows ACL", interrupted);
        } finally {
            if (cleanupDeadline == 0) {
                cleanupDeadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
            }
            cleanupOwnedProcess(process, reader, cleanupDeadline);
        }
        throw new CommandTimeout(timeoutSeconds, !process.isAlive() && !reader.isAlive());
    }

    private static void joinUntil(Thread thread, long deadline)
            throws InterruptedException {
        long remaining = deadline - System.nanoTime();
        if (remaining > 0) {
            TimeUnit.NANOSECONDS.timedJoin(thread, remaining);
        }
    }

    private static void cleanupOwnedProcess(Process process, Thread reader,
                                            long deadline) {
        // Only the process started above is owned. A descendant may retain an
        // inherited pipe; never kill an unrelated process to manufacture EOF.
        if (process.isAlive()) process.destroyForcibly();
        // Closing a stream can contend with a blocked reader. Keep that work
        // off the caller and within the same total drain/cleanup wait budget.
        Thread closer = new Thread(() -> {
            try { process.getOutputStream().close(); } catch (IOException ignored) { }
            try { process.getInputStream().close(); } catch (IOException ignored) { }
            try { process.getErrorStream().close(); } catch (IOException ignored) { }
        }, "chainlesschain-ide-acl-cleanup");
        closer.setDaemon(true);
        closer.start();
        boolean interrupted = Thread.interrupted();
        try {
            long remaining = deadline - System.nanoTime();
            if (remaining > 0 && process.isAlive()) {
                process.waitFor(remaining, TimeUnit.NANOSECONDS);
            }
            joinUntil(closer, deadline);
            joinUntil(reader, deadline);
        } catch (InterruptedException stopped) {
            interrupted = true;
        } finally {
            if (interrupted) Thread.currentThread().interrupt();
        }
    }

    private static void drainBounded(InputStream input,
                                     ByteArrayOutputStream output,
                                     AtomicReference<IOException> failure) {
        try (InputStream in = input) {
            byte[] buffer = new byte[4096];
            int read;
            while ((read = in.read(buffer)) >= 0) {
                int remaining = OUTPUT_LIMIT - output.size();
                if (remaining > 0) {
                    output.write(buffer, 0, Math.min(read, remaining));
                }
            }
        } catch (IOException error) {
            failure.compareAndSet(null, error);
        }
    }
}
