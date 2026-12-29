package com.chainlesschain.ide;

import com.chainlesschain.agent.protocol.generated.AgentStreamEventType;
import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Long-lived {@code cc agent} duplex session powering the chat tool window —
 * the Java twin of the VS Code extension's {@code chat/agent-session.js}.
 *
 * Spawns ONE persistent child:
 * <pre>cc agent --input-format stream-json --output-format stream-json
 *           --include-partial-messages [extra args]</pre>
 * and speaks the CLI's SDK-style protocol over its pipes: stdin takes one
 * NDJSON event per line ({@code {"type":"user","text":"…"}}), stdout emits
 * NDJSON events (system/init, stream_event deltas, tool_use, result, …).
 *
 * <p>Wire contract: Agent Protocol v1, documented in
 * {@code packages/agent-sdk/docs/PROTOCOL.md}. Kotlin/Java cannot consume
 * the TypeScript SDK, so this class implements the protocol directly — the
 * protocol document, not the SDK, is the compatibility surface. Argv shape
 * (incl. cmd.exe /c + NoDefaultCurrentDirectoryInExePath hardening) and the
 * event vocabulary must track that document.
 *
 * The child should inherit CHAINLESSCHAIN_IDE_PORT/_TOKEN via
 * {@link Options#extraEnv}, so the agent auto-connects back to THIS IDE's
 * bridge — selection context, diagnostics feedback and openDiff reviews all
 * light up for free.
 *
 * Pure JDK (no IntelliJ imports) so it is smoke-testable headless; the
 * tool-window glue lives in {@code intellij/ChatToolWindowFactory}.
 */
public final class AgentChatSession {

    /** Listener for parsed NDJSON events ({@link MiniJson} maps). */
    public interface EventListener {
        void onEvent(Map<String, Object> event);
    }

    /** Listener for raw stderr lines (tool trace, logs). */
    public interface LineListener {
        void onLine(String line);
    }

    /** Listener for child exit. */
    public interface ExitListener {
        void onExit(int code);
    }

    public static final class Options {
        private boolean interactiveApprovals;

        /** Only the chat panel has a user to answer a blocking approval card. */
        public static Options forChatPanel() {
            Options options = new Options();
            options.interactiveApprovals = !"1".equals(System.getenv("CC_FORMAL_QUALITY_EVAL_HERMETIC"));
            return options;
        }

        /** cc executable; null → resolve cc/chainlesschain/clc (skip a shadowed
         *  `cc`, e.g. the C compiler). Windows npm shims are .cmd → run via cmd.exe. */
        public String command = null;
        /** Extra CLI args appended after the protocol flags. */
        public List<String> extraArgs = new ArrayList<>();
        /** Working directory for the agent (project root). */
        public File cwd;
        /** Extra environment (put the bridge port/token here). */
        public Map<String, String> extraEnv = new LinkedHashMap<>();
        public EventListener onEvent;
        /** Optional actual-host acceptance observer; never writes files or grants permissions. */
        public EventListener onProtocolRecord;
        /** Stable host task id shared with the conversation tab. */
        public String taskId;
        public LineListener onStderr;
        public ExitListener onExit;
        /** Confirmed model configuration at spawn; negative means unmanaged. */
        public long configurationRevision = -1;
        /** Test seam: full base command overriding command+protocol args. */
        public List<String> baseCommandOverride;
        /** Reject stale queued sends after a host mode/session generation changes. */
        public java.util.function.BooleanSupplier canDispatch = () -> true;
        public long stopGraceMs = 350;
        public long stopTimeoutMs = 5000;
    }

    private final Options opts;
    private final String protocolGeneration = java.util.UUID.randomUUID().toString();
    private final String taskId;
    private long protocolSequence;
    private volatile Process child;
    private volatile BufferedWriter stdin;
    private final Object lifecycleLock = new Object();
    private final Object stopLock = new Object();
    private ProcessTreeTermination termination;
    private java.util.concurrent.CompletableFuture<Void> stopConfirmation;
    // Set when WE tear the child down (stop / end / restart). The waiter then
    // suppresses the "agent exited" banner — a deliberate stop already prints
    // its own status line ("force-stopped …" / "next message applies"), so the
    // extra banner reads like an error after a normal action.
    private volatile boolean stopped;
    // A failed write can be partial. Preserve that turn's unknown outcome,
    // and reject later submissions before reserving another delivery.
    private boolean inputFailed;
    private final java.util.concurrent.atomic.AtomicInteger pendingTurns =
            new java.util.concurrent.atomic.AtomicInteger();

    public AgentChatSession(Options opts) {
        this.opts = opts == null ? new Options() : opts;
        this.taskId = this.opts.taskId == null || this.opts.taskId.isBlank()
                ? java.util.UUID.randomUUID().toString() : this.opts.taskId;
    }

    /** The argv this session will spawn (exposed for tests/status). */
    public List<String> buildCommandLine() {
        if (opts.baseCommandOverride != null && !opts.baseCommandOverride.isEmpty()) {
            return new ArrayList<>(opts.baseCommandOverride);
        }
        List<String> cmd = new ArrayList<>();
        if (File.separatorChar == '\\') { // Windows: cc is an npm .cmd shim
            cmd.add("cmd.exe");
            cmd.add("/c");
        }
        String binary = opts.command == null || opts.command.isEmpty() ? resolveBinary() : opts.command;
        cmd.add(binary);
        cmd.addAll(Arrays.asList(
                "agent",
                "--input-format", "stream-json",
                "--output-format", "stream-json",
                "--include-partial-messages"));
        // Probe the selected executable off the EDT before sending any user input.
        // Older CLIs reject unknown flags. Never retry an already dispatched turn.
        if (opts.interactiveApprovals
                && (opts.extraArgs == null || !opts.extraArgs.contains("--interactive-approvals"))
                && supportsInteractiveApprovals(runCaptureWith(binary,
                        List.of("agent", "--capabilities"), null, opts.cwd, 5000))) {
            cmd.add("--interactive-approvals");
        }
        if (opts.extraArgs != null) cmd.addAll(opts.extraArgs);
        return cmd;
    }

    static boolean supportsInteractiveApprovals(String manifest) {
        if (manifest == null || manifest.isBlank()) return false;
        try {
            Map<String, Object> capabilities = MiniJson.parseObject(manifest);
            return "chainlesschain-cli".equals(capabilities.get("name"))
                    && capabilities.get("features") instanceof Map<?, ?> features
                    && Boolean.TRUE.equals(features.get("interactive_approvals"));
        } catch (RuntimeException malformed) {
            return false;
        }
    }

    public boolean isRunning() {
        Process process = child;
        return !stopped && process != null && process.isAlive();
    }

    /** Defer a settings reload until every already submitted turn has finished. */
    public boolean shouldReloadConfiguration(long currentRevision) {
        return opts.configurationRevision >= 0 && opts.configurationRevision != currentRevision
                && !hasPendingTurns();
    }

    public boolean hasPendingTurns() { return pendingTurns.get() > 0; }

    /**
     * One-shot, best-effort {@code cc <args…>} → captured stdout, for short
     * introspection commands (e.g. {@code cc context <id> --json}). Reuses the
     * same {@code cmd.exe /c cc} resolution as {@link #buildCommandLine()}.
     * Returns "" on timeout, non-zero exit, or any failure — callers treat a
     * blank result as "unavailable". Pure JDK; safe to call off the EDT.
     */
    public static String runCapture(List<String> args, File cwd, long timeoutMs) {
        return runCaptureWith(resolveBinary(), args, null, cwd, timeoutMs);
    }

    /** Sessions action output, including the recognized background resume failure. */
    public static String runSessionAction(List<String> args, File cwd, long timeoutMs) {
        return runCaptureWith(resolveBinary(), args, null, cwd, timeoutMs,
                args.size() >= 2 && args.get(0).equals("daemon") && args.get(1).equals("resume"));
    }

    static String backgroundResumeFailure(String stdout) {
        if (stdout.length() > 4096) return "";
        try {
            Object value = MiniJson.parseObject(stdout).get("error");
            if (!(value instanceof Map<?, ?> error) ||
                    !"BACKGROUND_LAUNCH_PROFILE_INCOMPATIBLE".equals(error.get("code"))) return "";
            String reasons = "";
            if (error.get("reasons") instanceof List<?> list) {
                reasons = list.stream().limit(16).filter(reason ->
                                reason instanceof String text && text.matches("[a-z-]{1,64}"))
                        .map(String::valueOf).collect(java.util.stream.Collectors.joining(", "));
            }
            return "Saved launch profile is incompatible" + (reasons.isEmpty() ? "" : " (" + reasons + ")")
                    + ". Review the saved profile with cc daemon view before continuing.";
        } catch (RuntimeException error) {
            return "";
        }
    }

    /** Captured one-shot command with a bounded UTF-8 stdin payload. */
    public static String runCaptureInput(List<String> args, String input,
            File cwd, long timeoutMs) {
        return runCaptureWith(resolveBinary(), args,
                input == null ? "" : input, cwd, timeoutMs);
    }

    private static volatile String resolvedBinary = null;

    /** User-configured cc path (IDE Settings → Tools → ChainlessChain IDE). When
     *  set, it wins over auto-detection — the user told us exactly where cc is. */
    private static volatile String configuredBinary = null;

    /**
     * Set the explicit cc binary/path from IDE Settings. Blank/null clears the
     * override and restores auto-detection. Takes precedence over
     * {@link #resolveBinary()}'s candidate probing.
     */
    private static volatile long binaryConfigurationRevision;

    public static synchronized void setConfiguredBinary(String path) {
        String p = path == null ? null : path.trim();
        configuredBinary = (p == null || p.isEmpty()) ? null : p;
        resolvedBinary = null;
        binaryConfigurationRevision++;
    }

    /** The active cc-path override, or null when unset (auto-detection applies). */
    public static String configuredBinary() {
        return configuredBinary;
    }

    /**
     * Managed-CLI candidate source (see {@link ManagedCliRuntime}): returns a
     * spawnable command for the plugin-managed cc copy, or null. Consulted
     * ONLY after every global probe failed — and NEVER when an explicit
     * configured path is set (iron rule: an explicit setting is never
     * silently replaced). Null (the default) keeps the pre-managed behavior
     * byte-identical. Wired by {@code intellij/CcSettings.applyToRuntime()}
     * according to the "managed CLI enabled" setting.
     */
    private static volatile java.util.function.Supplier<String> managedCliSupplier = null;

    /** Install (or clear, with null) the managed-CLI candidate source. */
    public static synchronized void setManagedCliSupplier(java.util.function.Supplier<String> supplier) {
        managedCliSupplier = supplier;
        resolvedBinary = null;
        binaryConfigurationRevision++;
    }

    /** A fresh probe of one actual command, never a cached version string.
     * The revision prevents a slow probe publishing guidance for old settings. */
    public static final class CliIdentity {
        public final String command;
        public final String configuredPath;
        public final String output;
        public final String version;
        private final long revision;

        private CliIdentity(String command, String configuredPath, String output, long revision) {
            this.command = command;
            this.configuredPath = configuredPath;
            this.output = output;
            this.version = CliVersionCheck.installedVersion(output);
            this.revision = revision;
        }

        public boolean isCurrent() { return revision == binaryConfigurationRevision; }
    }

    public static CliIdentity probeCliIdentity(File cwd, long timeoutMs) {
        long revision = binaryConfigurationRevision;
        String configured = configuredBinary;
        // Re-evaluate global/managed selection as well: an installation can be
        // repaired or replaced at the same path while the IDE remains open.
        String command = configured;
        if (command == null) {
            command = chooseBinary(candidate -> runCaptureWith(candidate,
                    java.util.Collections.singletonList("--version"), null, cwd, timeoutMs));
            if (command == null) command = managedCommandOrNull();
            if (command == null) command = "cc";
        }
        String output = runCaptureWith(command, java.util.Collections.singletonList("--version"),
                null, cwd, timeoutMs);
        return new CliIdentity(command, configured, output, revision);
    }

    /** The managed command, or null (unset supplier / no install / any failure). */
    static String managedCommandOrNull() {
        java.util.function.Supplier<String> s = managedCliSupplier;
        if (s == null) return null;
        try {
            String cmd = s.get();
            return cmd == null || cmd.trim().isEmpty() ? null : cmd;
        } catch (Throwable t) {
            return null; // managed resolution is best-effort — fall through
        }
    }

    /**
     * Pure candidate selection incl. the managed fallback: the first global
     * binary that answers as chainlesschain, else the managed command, else
     * null. Exposed for tests (both sources injected). Mirrors the VS Code
     * twin's {@code resolveCliBinary} ordering: managed is consulted only
     * after EVERY global probe failed.
     */
    static String chooseBinaryOrManaged(
            java.util.function.Function<String, String> versionOf,
            java.util.function.Supplier<String> managedSupplier) {
        String picked = chooseBinary(versionOf);
        if (picked != null) return picked;
        if (managedSupplier == null) return null;
        try {
            String cmd = managedSupplier.get();
            return cmd == null || cmd.trim().isEmpty() ? null : cmd;
        } catch (Throwable t) {
            return null;
        }
    }

    /**
     * Resolve the chainlesschain CLI binary, tolerating a {@code cc} that is
     * shadowed by another tool (classically the C compiler — {@code cc} is also
     * gcc/clang's name). The npm package installs {@code cc}, {@code chainlesschain},
     * {@code clc} and {@code clchain}; we try them in order and pick the first
     * whose {@code --version} prints a BARE chainlesschain version (a leading
     * semver line, not a compiler banner). Cached; probed off the EDT. Falls back
     * to {@code cc} if none resolve (the spawn then surfaces the real error).
     */
    public static String resolveBinary() {
        String cfg = configuredBinary;
        if (cfg != null) return cfg; // explicit user override — skip probing
        String r = resolvedBinary;
        if (r != null) return r;
        String picked = chooseBinary(cand -> runCaptureWith(
                cand, java.util.Collections.singletonList("--version"), null,
                null, 12000));
        if (picked != null) {
            resolvedBinary = picked;
            return picked;
        }
        // All global candidates failed — consult the plugin-managed copy (only
        // now; a usable global or an explicit path always wins). Not cached:
        // the lookup is a cheap state read, and a global cc installed
        // mid-session must win again on the next resolve.
        String managed = managedCommandOrNull();
        if (managed != null) return managed;
        // Nothing anywhere (CLI not installed yet). Do NOT cache the
        // fallback: the user may install the CLI mid-session, and a cached miss
        // would keep this IDE session broken until restart.
        return "cc";
    }

    /** Pure candidate selection: first binary whose {@code --version} output
     *  looks like the chainlesschain CLI, or null when none do. Exposed for
     *  tests (the probe is injected). */
    static String chooseBinary(java.util.function.Function<String, String> versionOf) {
        for (String cand : new String[] { "cc", "chainlesschain", "clc", "clchain" }) {
            if (looksLikeCcVersion(versionOf.apply(cand))) return cand;
        }
        return null;
    }

    /** True when {@code --version} output's first non-blank line is a bare semver
     *  (chainlesschain prints "0.162.95"), distinguishing it from a {@code cc}
     *  that is really a C compiler ("cc (GCC) 12.2.0", "Apple clang …"). */
    public static boolean looksLikeCcVersion(String out) {
        return CliVersionCheck.installedVersion(out) != null;
    }

    /**
     * Force-kill a child AND its descendants. On Windows every spawn here is
     * {@code cmd.exe /c cc …} (npm .cmd shim), so {@code destroyForcibly()}
     * alone only kills the cmd.exe wrapper and orphans the real node agent —
     * a dismissed completion keeps burning a full LLM call, and a hung capture
     * leaves an immortal process holding better_sqlite3.node. Reap the tree
     * first (same trap {@link #stop()} guards). Best-effort, never throws.
     */
    public static void destroyTreeForcibly(Process p) {
        if (p == null) return;
        try {
            p.descendants().forEach(ProcessHandle::destroy);
        } catch (Throwable ignored) {
            // best-effort — fall through to destroyForcibly()
        }
        try {
            p.destroyForcibly();
        } catch (Throwable ignored) {
            // best-effort
        }
    }

    /** Build a one-shot capture command without losing structured arguments to
     *  the second cmd.exe parse used by Windows npm shims. */
    static List<String> buildCaptureCommand(
            String binary, List<String> args, boolean windows) {
        List<String> raw = new ArrayList<String>();
        raw.add(binary);
        if (args != null) raw.addAll(args);
        if (!windows) return raw;

        StringBuilder commandLine = new StringBuilder();
        for (String value : raw) {
            if (value == null || value.indexOf('\0') >= 0
                    || value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0
                    || value.indexOf('%') >= 0) {
                // Percent expansion happens even inside cmd quotes. Fail closed
                // instead of executing a different command or corrupting JSON.
                return new ArrayList<String>();
            }
            if (commandLine.length() > 0) commandLine.append(' ');
            commandLine.append('"').append(value.replace("\"", "\"\"")).append('"');
        }
        // ProcessBuilder serializes the final /c argument itself. cmd.exe /s
        // removes its first and last quote, so retain one outer pair around the
        // fully quoted command line; otherwise the leading executable quote is
        // stripped and a Windows npm .cmd shim is never reached.
        commandLine.insert(0, '"').append('"');
        return new ArrayList<String>(Arrays.asList(
                "cmd.exe", "/d", "/s", "/v:off", "/c",
                commandLine.toString()));
    }

    /** {@code <binary> <args…>} → captured stdout, or "" on failure/timeout. */
    private static String runCaptureWith(String binary, List<String> args,
            String input, File cwd, long timeoutMs) {
        return runCaptureWith(binary, args, input, cwd, timeoutMs, false);
    }

    private static String runCaptureWith(String binary, List<String> args,
            String input, File cwd, long timeoutMs, boolean showResumeFailure) {
        List<String> cmd = buildCaptureCommand(
                binary, args, File.separatorChar == '\\');
        if (cmd.isEmpty()) return "";
        try {
            ProcessBuilder pb = new ProcessBuilder(cmd);
            if (cwd != null) pb.directory(cwd);
            CliLauncher.augmentPath(pb); // find cc even when the IDE PATH lacks npm-global
            pb.redirectErrorStream(false);
            Process p = pb.start();
            try (java.io.OutputStream childInput = p.getOutputStream()) {
                if (input != null) {
                    if (input.getBytes(StandardCharsets.UTF_8).length > 80 * 1024) {
                        destroyTreeForcibly(p);
                        return "";
                    }
                    childInput.write(input.getBytes(StandardCharsets.UTF_8));
                }
            }
            // StringBuffer (not StringBuilder): the pump thread appends while the
            // caller thread may read out.toString() after pump.join(500) times out
            // on a chatty child — StringBuilder is not thread-safe and would tear
            // (truncated/garbled text silently parsed as "no sessions").
            StringBuffer out = new StringBuffer();
            Thread pump = new Thread(() -> {
                try (BufferedReader r = new BufferedReader(
                        new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = r.readLine()) != null) out.append(line).append('\n');
                } catch (IOException ignored) {
                    // child closed / killed — return what we have
                }
            }, "cc-capture-pump");
            pump.setDaemon(true);
            pump.start();
            // Drain stderr too: the CLI logs warnings there (0.162.150+), and a
            // child blocked writing to a full, unread stderr pipe never exits —
            // every capture would then eat its full timeout and return "".
            Thread errDrain = new Thread(() -> {
                try (InputStream err = p.getErrorStream()) {
                    byte[] buf = new byte[8192];
                    while (err.read(buf) != -1) {
                        // discard — we only need the pipe kept empty
                    }
                } catch (IOException ignored) {
                    // child closed / killed
                }
            }, "cc-capture-stderr-drain");
            errDrain.setDaemon(true);
            errDrain.start();
            boolean done = p.waitFor(timeoutMs, java.util.concurrent.TimeUnit.MILLISECONDS);
            if (!done) {
                destroyTreeForcibly(p); // kill the real cc, not just cmd.exe
                return "";
            }
            pump.join(500);
            if (p.exitValue() == 0) return out.toString();
            return showResumeFailure && !pump.isAlive() ? backgroundResumeFailure(out.toString()) : "";
        } catch (IOException | InterruptedException e) {
            return "";
        }
    }

    /** Spawn once; repeated calls while running are idempotent. Restarts use a new instance. */
    public synchronized void start() throws IOException {
        synchronized (lifecycleLock) {
            startUnderLifecycleLock();
        }
    }

    private void startUnderLifecycleLock() throws IOException {
        if (isRunning()) return;
        if (stopped || child != null) throw new IOException("An agent session instance cannot be restarted");
        if (!opts.canDispatch.getAsBoolean()) throw new IOException("The requested agent session changed before spawn");
        pendingTurns.set(0);
        ProcessBuilder pb = new ProcessBuilder(buildCommandLine());
        if (opts.cwd != null) pb.directory(opts.cwd);
        CliLauncher.augmentPath(pb); // find cc even when the IDE PATH lacks npm-global
        if (opts.extraEnv != null) pb.environment().putAll(opts.extraEnv);
        pb.environment().put("CC_AGENT_TASK_ID", taskId);
        // Binary probing can block. A stop/mode change during that work must
        // not be undone by the eventual return of the probe.
        if (stopped || !opts.canDispatch.getAsBoolean())
            throw new IOException("The requested agent session changed before spawn");
        final Process proc = pb.start();
        child = proc;
        termination = new ProcessTreeTermination(proc);
        stdin = new BufferedWriter(
                new OutputStreamWriter(proc.getOutputStream(), StandardCharsets.UTF_8));
        final Thread stdoutPump = pump("cc-chat-stdout", proc.getInputStream(), new LineListener() {
            @Override
            public void onLine(String line) {
                emit(parseEventLine(line));
            }
        });
        pump("cc-chat-stderr", proc.getErrorStream(), new LineListener() {
            @Override
            public void onLine(String line) {
                if (opts.onStderr != null) {
                    try {
                        opts.onStderr.onLine(line);
                    } catch (Throwable ignored) {
                        // listener errors must not kill the pump
                    }
                }
            }
        });
        Thread waiter = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    int code = proc.waitFor();
                    // Ordinary UI callbacks need the same terminal-before-exit
                    // ordering as acceptance capture. Keep this wait bounded and
                    // on the background waiter, never the EDT.
                    stdoutPump.join(2000);
                    if (opts.onProtocolRecord != null) {
                        Map<String, Object> exit = MiniJson.obj();
                        exit.put("code", code);
                        exit.put("signal", null);
                        exit.put("stdoutDrained", !stdoutPump.isAlive());
                        recordProtocol("exit", exit);
                    }
                    // Retain the process handle for the explicit stop barrier.
                    // A dead wrapper alone does not prove its descendants exited.
                    // Only surface an exit the user didn't trigger — a deliberate
                    // stop/end/restart already printed its own status line.
                    if (opts.onExit != null && !stopped) opts.onExit.onExit(code);
                } catch (Throwable ignored) {
                    // never let the waiter crash the host
                }
            }
        }, "cc-chat-waiter");
        waiter.setDaemon(true);
        waiter.start();
    }

    /** Non-JSON stdout is surfaced as a {@code raw} event, mirroring VS Code. */
    static Map<String, Object> parseEventLine(String line) {
        try {
            Object parsed = MiniJson.parse(line);
            if (parsed instanceof Map) {
                @SuppressWarnings("unchecked")
                Map<String, Object> m = (Map<String, Object>) parsed;
                return m;
            }
        } catch (RuntimeException ignored) {
            // fall through to raw
        }
        Map<String, Object> raw = MiniJson.obj();
        raw.put("type", AgentStreamEventType.RAW.getWireValue());
        raw.put("text", line);
        return raw;
    }

    private void emit(Map<String, Object> evt) {
        recordProtocol("output", evt);
        if (stopped) return;
        if (evt != null && (AgentStreamEventType.RESULT.getWireValue().equals(evt.get("type"))
                // The CLI answers a plan continuation that cannot start with
                // plan_update + note instead of a terminal result.
                || (AgentStreamEventType.PLAN_UPDATE.getWireValue().equals(evt.get("type"))
                    && evt.get("note") != null && !String.valueOf(evt.get("note")).isBlank()))) {
            pendingTurns.updateAndGet(value -> Math.max(0, value - 1));
        }
        if (opts.onEvent != null && evt != null) {
            try {
                opts.onEvent.onEvent(evt);
            } catch (Throwable ignored) {
                // listener errors must not kill the pump
            }
        }
    }

    private synchronized void recordProtocol(String direction, Map<String, Object> event) {
        if (opts.onProtocolRecord == null || event == null) return;
        long sequence = ++protocolSequence;
        try {
            Map<String, Object> record = MiniJson.obj();
            record.put("schema", "chainlesschain.ide-protocol-record/v1");
            record.put("taskId", taskId);
            record.put("generation", protocolGeneration);
            record.put("sequence", sequence);
            record.put("at", java.time.Instant.now().toString());
            record.put("direction", direction);
            record.put("event", MiniJson.parse(MiniJson.stringify(event)));
            opts.onProtocolRecord.onEvent(record);
        } catch (Throwable ignored) {
            // The importer detects dropped sequence numbers. Observation
            // cannot alter the protocol or imply input acceptance.
        }
    }

    /** One reader thread per stream; EOF/teardown races must not throw. */
    private Thread pump(String name, InputStream in, final LineListener onLine) {
        final BufferedReader reader =
                new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        String trimmed = line.trim();
                        if (!trimmed.isEmpty()) onLine.onLine(trimmed);
                    }
                } catch (Throwable ignored) {
                    // stream closed mid-read on stop() — expected, never crash
                }
            }
        }, name);
        t.setDaemon(true);
        t.start();
        return t;
    }

    /** Send one raw NDJSON event (user turn / interrupt / approval / …). */
    public boolean sendEvent(Map<String, Object> event) {
        return sendEvent(event, null);
    }

    /** Stop either cancels preparation or follows this write in stdin order. */
    public synchronized boolean sendEvent(Map<String, Object> event, InputDispatch dispatch) {
        BufferedWriter writer = stdin;
        if (!isRunning() || inputFailed || writer == null || event == null || !opts.canDispatch.getAsBoolean()) return false;
        if (dispatch != null && !dispatch.reserve()) return false;
        // Account before flushing: a fast child can finish before the send
        // callback reaches the EDT. Partial writes stay conservatively pending
        // until a terminal result or process restart.
        String type = String.valueOf(event.get("type"));
        boolean planContinuation = "plan".equals(type)
                && Arrays.asList("approve", "revise", "regenerate").contains(event.get("action"));
        boolean correction = "feedback".equals(type) && "correction".equals(event.get("kind"));
        if (AgentStreamEventType.USER.getWireValue().equals(type) || planContinuation || correction)
            pendingTurns.incrementAndGet();
        try {
            recordProtocol("input", event);
            writer.write(MiniJson.stringify(event));
            writer.write("\n");
            writer.flush();
            return true;
        } catch (IOException e) {
            inputFailed = true;
            return false;
        }
    }

    /** Send one user turn. Returns false when the session is not running. */
    public boolean send(String text) {
        return send(text, null);
    }

    /**
     * Send a user turn with optional pasted image file paths (vision). The CLI's
     * stream protocol takes file PATHS in `images` (same pipeline as
     * {@code cc agent --image}); it switches to the vision model automatically
     * when images are present. An image-only turn is valid.
     */
    public boolean send(String text, java.util.List<String> images) {
        Map<String, Object> evt = userEvent(text, images);
        return evt != null && sendEvent(evt);
    }

    public boolean sendWithWorklog(String text, java.util.List<String> images, String sourceSessionId) {
        Map<String, Object> evt = userEvent(text, images);
        if (evt == null) return false;
        if (sourceSessionId == null || !sourceSessionId.matches("[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}"))
            return false;
        evt.put("worklog_session_id", sourceSessionId);
        return sendEvent(evt);
    }

    /** Build a {@code user} turn event (text + optional image paths), or null
     *  when there's nothing to send. Pure — exported for tests. */
    public static Map<String, Object> userEvent(String text, java.util.List<String> images) {
        boolean hasText = text != null && !text.trim().isEmpty();
        boolean hasImg = images != null && !images.isEmpty();
        if (!hasText && !hasImg) return null;
        Map<String, Object> evt = MiniJson.obj();
        evt.put("type", "user");
        evt.put("text", hasText ? text : "Please look at the attached image(s).");
        if (hasImg) evt.put("images", new java.util.ArrayList<Object>(images));
        return evt;
    }

    /** Interrupt the in-flight turn (CLI keeps the session alive). */
    public boolean interrupt() {
        Map<String, Object> evt = MiniJson.obj();
        evt.put("type", "interrupt");
        return sendEvent(evt);
    }

    /**
     * Manual `/compact` (Claude-Code IDE parity): ask the CLI to trim its live
     * conversation history between turns. The CLI answers with a `compaction`
     * event; the conversation stays alive.
     */
    public boolean compact() {
        Map<String, Object> evt = MiniJson.obj();
        evt.put("type", "compact");
        return sendEvent(evt);
    }

    /** End the conversation gracefully (close stdin → CLI exits cleanly). */
    public synchronized void end() {
        stopped = true; // deliberate — waiter suppresses the exit banner
        BufferedWriter writer = stdin;
        try {
            if (writer != null) writer.close();
        } catch (IOException ignored) {
            // already closing
        }
    }

    /**
     * Hard stop — kills the child AND its descendants. On Windows the spawn is
     * {@code cmd.exe /c cc …} (npm .cmd shim), so {@code destroy()} alone only
     * ends cmd.exe and orphans the real node agent mid-turn (it keeps running
     * the current tool, burning tokens and holding its SQLite lock) — the same
     * grandchild-orphan trap PreviewService.stop() fixed. Signals the independent
     * termination worker. Use stopAndWait() to gate replacement on confirmed exit.
     */
    public void stop() {
        stopAndWait();
    }

    /** Nonblocking to callers. Replacements must await this future off the EDT. */
    public java.util.concurrent.CompletableFuture<Void> stopAndWait() {
        synchronized (stopLock) {
            stopped = true;
            if (stopConfirmation != null && !stopConfirmation.isCompletedExceptionally())
                return stopConfirmation;
            java.util.concurrent.CompletableFuture<Void> completion = new java.util.concurrent.CompletableFuture<>();
            stopConfirmation = completion;
            Thread worker = new Thread(() -> {
                try {
                    final Process process;
                    final ProcessTreeTermination tree;
                    synchronized (lifecycleLock) { process = child; tree = termination; }
                    if (process == null) { completion.complete(null); return; }
                    // Kill before closing the writer: a blocked pipe send holds
                    // the writer monitor and must not prevent termination.
                    tree.await(opts.stopGraceMs, opts.stopTimeoutMs);
                    try { process.getOutputStream().close(); } catch (IOException ignored) { /* closed */ }
                    stdin = null;
                    completion.complete(null);
                } catch (InterruptedException error) {
                    Thread.currentThread().interrupt();
                    completion.completeExceptionally(error);
                } catch (Exception error) {
                    completion.completeExceptionally(error);
                }
            }, "cc-chat-stop");
            worker.setDaemon(true);
            worker.start();
            return completion;
        }
    }
}
