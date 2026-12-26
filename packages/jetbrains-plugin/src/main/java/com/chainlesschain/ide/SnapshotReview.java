package com.chainlesschain.ide;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.BooleanSupplier;
import java.util.regex.Pattern;

/** Read-only Git review. Never forwards the chat command text to the process. */
public final class SnapshotReview {
    public static final String OLD_CLI = "Update the CLI for snapshot reviews. "
            + "Use /review in chat for a prompt-based working tree review. No request was resent.";
    private static final Pattern UNSUPPORTED = Pattern.compile("(?i)unknown option.*--snapshot-json");
    private static final Pattern CONTROL = Pattern.compile("[\\x00-\\x1f\\x7f\\u2028-\\u202e\\u2066-\\u2069]");

    private SnapshotReview() {}

    public static List<String> arguments(String scope, String ref, String path) {
        List<String> args = new ArrayList<>(List.of("review", "--snapshot-json"));
        switch (scope) {
            case "working" -> {}
            case "staged" -> args.add("--staged");
            case "range", "base" -> {
                String[] refs = ref.split("\\.\\.", -1);
                if (refs.length != ("range".equals(scope) ? 2 : 1)
                        || ref.contains("...") || CONTROL.matcher(ref).find()
                        || ref.contains(" ")) {
                    throw new IllegalArgumentException("Expected a base revision or an A..B range.");
                }
                for (String revision : refs) {
                    if (revision.isBlank() || revision.startsWith("-"))
                        throw new IllegalArgumentException("Enter a Git revision.");
                }
                args.add("--" + scope + "=" + ref);
            }
            default -> throw new IllegalArgumentException("Unknown review scope.");
        }
        if (!path.isEmpty()) {
            if (path.isBlank() || path.startsWith("/") || path.startsWith("\\")
                    || path.matches("^[A-Za-z]:.*") || CONTROL.matcher(path).find()
                    || List.of(path.split("[/\\\\]")).contains(".."))
                throw new IllegalArgumentException("Enter one workspace-relative path.");
            args.add("--paths=" + path);
        }
        return List.copyOf(args);
    }

    public static String run(File root, String scope, String ref, String path,
            BooleanSupplier cancelled) throws IOException, InterruptedException {
        return run(root, scope, ref, path, cancelled, new java.util.HashMap<>());
    }

    public record Draft(String path, int line, String before, String after, String hash) {
        public boolean matches(File root) {
            try {
                java.nio.file.Path base = root.toPath().toRealPath();
                var file = base.resolve(path).normalize();
                if (!file.startsWith(base) || !file.toRealPath().equals(file)
                        || !java.nio.file.Files.isRegularFile(file) || java.nio.file.Files.size(file) > 2097152)
                    return false;
                byte[] content = java.nio.file.Files.readAllBytes(file);
                String actual = java.util.HexFormat.of().formatHex(
                        java.security.MessageDigest.getInstance("SHA-256").digest(content));
                return hash.equals(actual);
            } catch (Exception invalid) {
                return false;
            }
        }
    }

    public static String run(File root, String scope, String ref, String path,
            BooleanSupplier cancelled, Map<Integer, Draft> drafts) throws IOException, InterruptedException {
        List<String> command = new ArrayList<>(
                TeamControlCommandRunner.resolveCommand(AgentChatSession.resolveBinary()));
        command.addAll(arguments(scope, ref, path));
        try {
            return render(SessionHistoryReader.capture(command, root, 600_000, cancelled), scope, 0, drafts);
        } catch (SessionHistoryReader.CaptureFailure failed) {
            if (UNSUPPORTED.matcher(failed.stderr).find()) return OLD_CLI;
            return render(failed.stdout, scope, failed.exit);
        }
    }

    private static String text(Object value) {
        if (!(value instanceof String string)) throw new IllegalArgumentException("Invalid review field.");
        return CONTROL.matcher(string).replaceAll(" ");
    }

    private static String required(Object value) {
        String string = text(value);
        if (string.isBlank()) throw new IllegalArgumentException("Empty snapshot identifier.");
        return string;
    }

    /** Produce plain text only. No clickable or editable file links to a possibly newer workspace. */
    public static String render(String json, String scope, int exit) {
        return render(json, scope, exit, new java.util.HashMap<>());
    }

    public static String render(String json, String scope, int exit, Map<Integer, Draft> drafts) {
        drafts.clear();
        Map<String, Object> response = MiniJson.parseObject(json);
        if (!"chainlesschain.review/v1".equals(response.get("schema"))
                || !scope.equals(response.get("scope"))
                || !(response.get("snapshot") instanceof Map<?, ?> snapshot)
                || !(response.get("complete") instanceof Boolean complete)
                || exit != (complete ? 0 : 1)
                || !(snapshot.get("files") instanceof List<?> files)
                || !(snapshot.get("skipped") instanceof List<?> skipped)
                || !(response.get("findings") instanceof List<?> findings)
                || !(response.get("failures") instanceof List<?> failures)
                || (complete && (!failures.isEmpty() || !skipped.isEmpty()))) {
            throw new IllegalArgumentException("Invalid snapshot review.");
        }
        StringBuilder out = new StringBuilder(complete ? "Review complete" : "Review incomplete");
        out.append("\nScope: ").append(scope)
                .append("\nSnapshot: ").append(required(snapshot.get("id")))
                .append("\n").append(required(snapshot.get("left")))
                .append(" → ").append(required(snapshot.get("right")))
                .append("\n\nReviewed files (").append(files.size()).append(")");
        for (Object file : files) out.append("\n  ").append(text(file));
        for (Object item : skipped) {
            Map<?, ?> row = (Map<?, ?>) item;
            out.append("\nSkipped ").append(text(row.get("path")))
                    .append(" · ").append(text(row.get("reason")));
        }
        for (Object item : failures) {
            Map<?, ?> row = (Map<?, ?>) item;
            out.append("\nFailed ").append(text(row.get("stage")))
                    .append(" · ").append(text(row.get("code")));
        }
        out.append("\n\nFindings (").append(findings.size()).append(")");
        int index = 0;
        for (Object entry : findings) {
            index++;
            Map<?, ?> item = (Map<?, ?>) entry;
            out.append("\n[").append(text(item.get("severity"))).append("] ").append(text(item.get("path")));
            String source = null;
            if (item.get("anchor") instanceof Map<?, ?> anchor
                    && "current".equals(anchor.get("status"))
                    && item.get("line") instanceof Long line && line > 0 && line <= 9_007_199_254_740_991L
                    && line.equals(anchor.get("line")) && anchor.get("id") instanceof String id && !id.isEmpty()) {
                out.append(":").append(line).append(" · ").append(text(id));
                if (item.get("path").equals(anchor.get("file")) && files.contains(item.get("path"))
                        && anchor.get("baseHash") instanceof String hash && hash.matches("[0-9a-f]{64}")
                        && anchor.get("anchorLine") instanceof String raw) {
                    if (complete && "working".equals(scope) && Boolean.TRUE.equals(item.get("verified"))
                            && snapshot.get("id") instanceof String snapshotId && snapshotId.matches("[0-9a-f]{64}")
                            && id.matches("[0-9a-f]{64}") && line <= Integer.MAX_VALUE
                            && item.get("path") instanceof String file && !file.contains(":") && !file.contains("\\")
                            && !CONTROL.matcher(file).find()
                            && java.util.Arrays.stream(file.split("/", -1)).noneMatch(part -> part.isEmpty()
                                || part.endsWith(".") || part.endsWith(" ") || part.equalsIgnoreCase(".git"))
                            && item.get("replacement") instanceof String after && !after.isBlank()
                            && after.length() <= 500 && raw.length() <= 501) {
                        String before = raw.endsWith("\r") ? raw.substring(0, raw.length() - 1) : raw;
                        if (!before.equals(after) && !CONTROL.matcher(before.replace("\t", "")).find()
                                && !CONTROL.matcher(after.replace("\t", "")).find())
                            drafts.put(index, new Draft(file, line.intValue(), before, after, hash));
                    }
                    source = "  Snapshot line " + line + " | " + text(raw.substring(0, Math.min(360, raw.length())));
                }
            } else {
                out.append(" · file only");
            }
            out.append(Boolean.TRUE.equals(item.get("verified")) ? " · verified" : " · unverified")
                    .append("\n  ").append(text(item.get("failure_scenario")))
                    .append("\n  ").append(text(item.get("evidence")));
            if (source != null) out.append("\n").append(source);
        }
        return out.toString();
    }
}
