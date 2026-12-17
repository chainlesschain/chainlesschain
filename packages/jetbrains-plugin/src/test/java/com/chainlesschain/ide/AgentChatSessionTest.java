package com.chainlesschain.ide;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * Binary resolution coverage plus real JDK child/pipe checks for configuration
 * reloads while chat and plan turns are queued. No installed CLI or model needed.
 */
class AgentChatSessionTest {

    private static final String APPROVAL_MANIFEST =
            "{\"name\":\"chainlesschain-cli\",\"features\":{\"interactive_approvals\":true}}";

    @Test
    void requiresAnExplicitInteractiveApprovalCapability() {
        assertTrue(AgentChatSession.supportsInteractiveApprovals(APPROVAL_MANIFEST));
        for (String unsupported : List.of("", "unknown option --capabilities", "{", "{\"name\":",
                APPROVAL_MANIFEST + " extra output",
                APPROVAL_MANIFEST.replace("chainlesschain-cli", "other"),
                APPROVAL_MANIFEST.replace("true", "\"true\""),
                APPROVAL_MANIFEST.replace("true", "false"),
                APPROVAL_MANIFEST.replace("interactive_approvals", "interactive_questions"))) {
            assertFalse(AgentChatSession.supportsInteractiveApprovals(unsupported), unsupported);
        }
    }

    @Test
    void onlyPanelSessionsProbeTheirSelectedCliAndKeepLegacyArguments(@TempDir Path cwd) throws Exception {
        boolean windows = java.io.File.separatorChar == '\\';
        Path binary = cwd.resolve(windows ? "local cli.cmd" : "local cli");
        Path log = cwd.resolve("probe.txt");
        Path manifest = cwd.resolve("manifest.json");
        Files.writeString(binary, windows
                ? "@echo off\r\n>probe.txt echo %~1 %~2\r\ntype manifest.json\r\nif exist unsupported exit /b 1\r\n"
                : "#!/bin/sh\necho \"$@\" >probe.txt\ncat manifest.json\n[ ! -f unsupported ]\n");
        if (!windows) assertTrue(binary.toFile().setExecutable(true));
        Files.writeString(manifest, APPROVAL_MANIFEST);
        var args = SessionArgs.build("ollama", "local", "panel-1", "acceptEdits");
        var plain = new AgentChatSession.Options();
        plain.command = binary.toString();
        plain.cwd = cwd.toFile();
        plain.extraArgs = args;
        var legacy = new AgentChatSession(plain).buildCommandLine();
        assertFalse(legacy.contains("--interactive-approvals"));
        assertFalse(Files.exists(log));

        var panel = AgentChatSession.Options.forChatPanel();
        panel.command = plain.command;
        panel.cwd = plain.cwd;
        panel.extraArgs = args;
        var session = new AgentChatSession(panel);
        var command = session.buildCommandLine();
        assertEquals("agent --capabilities", Files.readString(log).trim());
        assertTrue(command.remove("--interactive-approvals"));
        assertEquals(legacy, command);

        Files.createFile(cwd.resolve("unsupported")); // non-zero exit even with valid stdout
        assertEquals(legacy, session.buildCommandLine());
        Files.delete(cwd.resolve("unsupported"));
        Files.writeString(manifest, "{}");
        assertEquals(legacy, session.buildCommandLine());

        Files.delete(log);
        panel.extraArgs.add("--interactive-approvals");
        assertEquals(1, java.util.Collections.frequency(session.buildCommandLine(), "--interactive-approvals"));
        assertFalse(Files.exists(log));
    }

    @Test
    void ordinaryExitWaitsForTheFinalStdoutCallbackWithoutAnObserver() throws Exception {
        var entered = new java.util.concurrent.CountDownLatch(1);
        var release = new java.util.concurrent.CountDownLatch(1);
        var exited = new java.util.concurrent.CountDownLatch(1);
        BlockingQueue<String> order = new LinkedBlockingQueue<>();
        AgentChatSession.Options options = new AgentChatSession.Options();
        options.baseCommandOverride = List.of(
                java.nio.file.Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                "-cp", System.getProperty("java.class.path"), ImmediateExitAgent.class.getName());
        options.onEvent = event -> {
            entered.countDown();
            try { release.await(5, TimeUnit.SECONDS); }
            catch (InterruptedException error) { Thread.currentThread().interrupt(); }
            order.add(String.valueOf(event.get("type")));
        };
        options.onExit = code -> { order.add("exit:" + code); exited.countDown(); };
        assertNull(options.onProtocolRecord);
        AgentChatSession session = new AgentChatSession(options);
        try {
            session.start();
            assertTrue(entered.await(10, TimeUnit.SECONDS));
            assertFalse(exited.await(200, TimeUnit.MILLISECONDS), "exit overtook the terminal stdout callback");
            release.countDown();
            assertTrue(exited.await(10, TimeUnit.SECONDS));
            assertEquals(List.of("result", "exit:0"), List.copyOf(order));
        } finally {
            release.countDown();
            session.stopAndWait().get(10, TimeUnit.SECONDS);
        }
    }

    public static final class ImmediateExitAgent {
        public static void main(String[] args) {
            System.out.println("{\"type\":\"result\",\"subtype\":\"success\",\"result\":\"final answer\"}");
            System.out.flush();
        }
    }

    @Test
    void capturesIndependentProtocolSnapshotsAndDrainedExit() throws Exception {
        BlockingQueue<Map<String, Object>> records = new LinkedBlockingQueue<>();
        BlockingQueue<Map<String, Object>> events = new LinkedBlockingQueue<>();
        AgentChatSession.Options options = new AgentChatSession.Options();
        options.baseCommandOverride = List.of(
                java.nio.file.Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                "-cp", System.getProperty("java.class.path"), QueuedAgent.class.getName());
        options.onProtocolRecord = records::add;
        options.onEvent = events::add;
        AgentChatSession session = new AgentChatSession(options);
        try {
            session.start();
            Map<String, Object> input = new java.util.LinkedHashMap<>();
            input.put("type", "user");
            input.put("text", "capture original");
            assertTrue(session.sendEvent(input));
            input.put("text", "later mutation");
            assertEquals("system", events.poll(10, TimeUnit.SECONDS).get("type"));
            session.end();
            Map<String, Object> attempted = records.poll(10, TimeUnit.SECONDS);
            Map<String, Object> output = records.poll(10, TimeUnit.SECONDS);
            Map<String, Object> exit = records.poll(10, TimeUnit.SECONDS);
            assertEquals("input", attempted.get("direction"));
            assertEquals("capture original", ((Map<?, ?>) attempted.get("event")).get("text"));
            assertEquals("output", output.get("direction"));
            assertEquals("exit", exit.get("direction"));
            assertEquals(attempted.get("generation"), exit.get("generation"));
            assertEquals(1L, attempted.get("sequence"));
            assertEquals(2L, output.get("sequence"));
            assertEquals(3L, exit.get("sequence"));
            assertEquals(true, ((Map<?, ?>) exit.get("event")).get("stdoutDrained"));
        } finally {
            session.stopAndWait().get(10, TimeUnit.SECONDS);
        }
    }

    /** Real pipe peer: keep user turns pending until the test releases them. */
    public static final class QueuedAgent {
        public static void main(String[] args) throws Exception {
            java.io.BufferedReader input = new java.io.BufferedReader(new java.io.InputStreamReader(System.in));
            for (String line; (line = input.readLine()) != null;) {
                if (line.contains("\"worklog_session_id\""))
                    System.out.println(line);
                else if (line.contains("\"type\":\"user\""))
                    System.out.println("{\"type\":\"system\",\"subtype\":\"queued\"}");
                else if (line.contains("\"type\":\"interrupt\""))
                    System.out.println("{\"type\":\"result\",\"subtype\":\"interrupted\"}");
                else if (line.contains("\"action\":\"approve\""))
                    System.out.println("{\"type\":\"plan_update\",\"note\":\"nothing to approve\"}");
                else if (line.contains("\"action\":\"revise\""))
                    System.out.println("{\"type\":\"plan_update\",\"state\":\"planning\"}");
                else System.out.println("{\"type\":\"slash_command_result\",\"ok\":true}");
                System.out.flush();
            }
        }
    }

    @Test
    void sendsHistoricalReferenceWithoutResumingOldSession() throws Exception {
        BlockingQueue<Map<String, Object>> events = new LinkedBlockingQueue<>();
        AgentChatSession.Options options = new AgentChatSession.Options();
        options.baseCommandOverride = List.of(
                java.nio.file.Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                "-cp", System.getProperty("java.class.path"), QueuedAgent.class.getName());
        options.onEvent = events::add;
        AgentChatSession session = new AgentChatSession(options);
        try {
            session.start();
            assertFalse(session.sendWithWorklog("Continue", null, "../outside"));
            assertFalse(session.hasPendingTurns());
            assertTrue(session.sendWithWorklog("Only diagnose", List.of("image.png"), "old-session"));
            Map<String, Object> event = events.poll(10, TimeUnit.SECONDS);
            assertEquals("user", event.get("type"));
            assertEquals("Only diagnose", event.get("text"));
            assertEquals("old-session", event.get("worklog_session_id"));
            assertEquals(List.of("image.png"), event.get("images"));
            assertFalse(event.containsKey("resume"));
            assertTrue(session.hasPendingTurns());
        } finally {
            session.stopAndWait().get(10, TimeUnit.SECONDS);
        }
    }

    @Test
    void allTabsSeeNewConfigurationButQueuedTurnsFinishBeforeReload() throws Exception {
        BlockingQueue<Map<String, Object>> events = new LinkedBlockingQueue<>();
        AgentChatSession.Options options = new AgentChatSession.Options();
        options.configurationRevision = 10;
        options.baseCommandOverride = List.of(
                java.nio.file.Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                "-cp", System.getProperty("java.class.path"),
                QueuedAgent.class.getName());
        options.onEvent = events::add;
        AgentChatSession first = new AgentChatSession(options);
        AgentChatSession second = new AgentChatSession(options);
        try {
            first.start();
            second.start();
            assertFalse(first.shouldReloadConfiguration(10));
            assertTrue(first.shouldReloadConfiguration(11));
            assertTrue(second.shouldReloadConfiguration(11));
            assertTrue(first.send("one"));
            assertTrue(first.send("two"));
            assertTrue(first.hasPendingTurns());
            assertFalse(first.shouldReloadConfiguration(11));
            assertEquals("system", events.poll(10, TimeUnit.SECONDS).get("type"));
            assertEquals("system", events.poll(10, TimeUnit.SECONDS).get("type"));
            assertTrue(first.sendEvent(Map.of("type", "slash_command")));
            assertEquals("slash_command_result", events.poll(10, TimeUnit.SECONDS).get("type"));
            assertFalse(first.shouldReloadConfiguration(11), "Control replies do not complete user turns");
            assertTrue(first.interrupt());
            assertEquals("result", events.poll(10, TimeUnit.SECONDS).get("type"));
            assertFalse(first.shouldReloadConfiguration(11), "The second submitted turn is still pending");
            assertTrue(second.shouldReloadConfiguration(11), "Another idle tab can use the saved config");
            assertTrue(first.interrupt());
            assertEquals("result", events.poll(10, TimeUnit.SECONDS).get("type"));
            assertFalse(first.hasPendingTurns());
            assertTrue(first.shouldReloadConfiguration(11));
            assertTrue(first.isRunning(), "Saving config must not itself stop active processes");
            assertTrue(first.sendEvent(Map.of("type", "plan", "action", "revise")));
            assertEquals("plan_update", events.poll(10, TimeUnit.SECONDS).get("type"));
            assertFalse(first.shouldReloadConfiguration(11), "Plan continuations also use the model");
            assertTrue(first.interrupt());
            assertEquals("result", events.poll(10, TimeUnit.SECONDS).get("type"));
            assertTrue(first.shouldReloadConfiguration(11));
            assertTrue(first.sendEvent(Map.of("type", "plan", "action", "approve")));
            assertEquals("plan_update", events.poll(10, TimeUnit.SECONDS).get("type"));
            assertTrue(first.shouldReloadConfiguration(11), "A rejected/no-op plan control does not leave a pending turn");
        } finally {
            first.stopAndWait().get(10, TimeUnit.SECONDS);
            second.stopAndWait().get(10, TimeUnit.SECONDS);
        }
    }

    @AfterEach
    void clearOverride() {
        // The override is a process-wide static — reset so tests don't leak into
        // each other (or into resolveBinary()'s real probing elsewhere).
        AgentChatSession.setConfiguredBinary(null);
    }

    @Test
    void configuredBinaryOverrideWinsInResolveBinary() {
        AgentChatSession.setConfiguredBinary("/opt/tools/cc");
        assertEquals("/opt/tools/cc", AgentChatSession.resolveBinary());
    }

    @Test
    void setConfiguredBinaryTrimsSurroundingWhitespace() {
        AgentChatSession.setConfiguredBinary("  C:\\bin\\cc.cmd  ");
        assertEquals("C:\\bin\\cc.cmd", AgentChatSession.configuredBinary());
    }

    @Test
    void blankOrNullClearsTheOverride() {
        AgentChatSession.setConfiguredBinary("cc");
        assertEquals("cc", AgentChatSession.configuredBinary());
        AgentChatSession.setConfiguredBinary("   ");
        assertNull(AgentChatSession.configuredBinary());
        AgentChatSession.setConfiguredBinary("cc");
        AgentChatSession.setConfiguredBinary(null);
        assertNull(AgentChatSession.configuredBinary());
    }

    @Test
    void looksLikeCcVersionAcceptsBareSemver() {
        assertTrue(AgentChatSession.looksLikeCcVersion("0.162.95"));
        assertTrue(AgentChatSession.looksLikeCcVersion("0.162.95\n"));
        assertTrue(AgentChatSession.looksLikeCcVersion("v1.2.3"));
    }

    @Test
    void looksLikeCcVersionRejectsCompilerAndShellBanners() {
        assertFalse(AgentChatSession.looksLikeCcVersion("cc (GCC) 12.2.0"));
        assertFalse(AgentChatSession.looksLikeCcVersion("Apple clang version 15.0.0"));
        assertFalse(AgentChatSession.looksLikeCcVersion("Microsoft Windows [Version 10.0.19045]"));
        assertFalse(AgentChatSession.looksLikeCcVersion("not a version"));
        assertFalse(AgentChatSession.looksLikeCcVersion(""));
        assertFalse(AgentChatSession.looksLikeCcVersion(null));
    }

    @Test
    void chooseBinaryPicksAHealthyCc() {
        assertEquals("cc", AgentChatSession.chooseBinary(c -> "0.162.150"));
    }

    @Test
    void chooseBinaryFallsThroughAShadowedCcToChainlesschain() {
        assertEquals(
                "chainlesschain",
                AgentChatSession.chooseBinary(
                        c ->
                                c.equals("cc")
                                        ? "cc (GCC) 12.2.0"
                                        : c.equals("chainlesschain") ? "0.162.150" : ""));
    }

    @Test
    void chooseBinaryYieldsNullWhenNoCandidateResolves() {
        assertNull(AgentChatSession.chooseBinary(c -> ""));
        assertNull(AgentChatSession.chooseBinary(c -> null));
    }

    @Test
    void windowsCapturePreservesJsonAsOneExactArgument() {
        List<String> command = AgentChatSession.buildCaptureCommand(
                "C:\\Program Files\\cc.cmd",
                Arrays.asList(
                        "checkpoint", "action", "--submission",
                        "{\"schema\":\"cc-action/v1\",\"value\":\"a b\"}"),
                true);
        assertEquals(Arrays.asList(
                "cmd.exe", "/d", "/s", "/v:off", "/c",
                "\"\"C:\\Program Files\\cc.cmd\" \"checkpoint\" \"action\" "
                        + "\"--submission\" "
                        + "\"{\"\"schema\"\":\"\"cc-action/v1\"\","
                        + "\"\"value\"\":\"\"a b\"\"}\"\""), command);
    }

    @Test
    void windowsCaptureFailsClosedOnCmdExpansionOrLineBreaks() {
        assertTrue(AgentChatSession.buildCaptureCommand(
                "cc", Arrays.asList("--submission", "%PATH%"), true).isEmpty());
        assertTrue(AgentChatSession.buildCaptureCommand(
                "cc", Arrays.asList("line1\nline2"), true).isEmpty());
    }

    @Test
    void posixCaptureKeepsTheShellLessArgumentVector() {
        assertEquals(Arrays.asList("cc", "--submission", "{\"value\":\"a b\"}"),
                AgentChatSession.buildCaptureCommand(
                        "cc", Arrays.asList("--submission", "{\"value\":\"a b\"}"),
                        false));
    }
}
