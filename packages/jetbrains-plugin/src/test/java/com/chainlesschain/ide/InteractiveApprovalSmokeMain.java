package com.chainlesschain.ide;

import java.io.File;
import java.util.List;
import java.util.Map;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/** Real session, event mapping and structured approval replies without an IDE or remote model. */
public final class InteractiveApprovalSmokeMain {
    public static void main(String[] args) throws Exception {
        var events = new LinkedBlockingQueue<Map<String, Object>>();
        String scenario = args[3];
        var options = "noninteractive".equals(scenario)
                ? new AgentChatSession.Options() : AgentChatSession.Options.forChatPanel();
        options.cwd = new File(args[0]);
        options.command = args[1];
        options.extraArgs = SessionArgs.build("ollama", "local-approval", args[2], null,
                SessionArgs.newPanelSessionId(), "default", null);
        options.extraArgs.addAll(List.of("--no-mcp", "--no-ide"));
        options.extraEnv.put("CC_INTERACTIVE_QUESTIONS", "1");
        options.onEvent = events::add;
        options.onStderr = System.err::println;
        String expectedVia = switch (scenario) {
            case "acceptOnce" -> "user-approve";
            case "decline" -> "user-deny";
            case "mismatch" -> "binding-mismatch";
            default -> null;
        };
        var session = new AgentChatSession(options);
        var state = new ChatEvents.TurnState();
        String pending = null;
        boolean resolved = false;
        try {
            session.start();
            while (true) {
                var event = events.poll(30, TimeUnit.SECONDS);
                if (event == null) throw new AssertionError("No CLI event for " + scenario);
                var ui = ChatEvents.mapAgentEvent(event, state);
                if (ui == null) continue;
                if ("init".equals(ui.get("kind"))) {
                    if (!session.send("Write the test marker")) throw new AssertionError("Send failed");
                } else if ("approval".equals(ui.get("kind"))) {
                    if (expectedVia == null || pending != null || !"write_file".equals(ui.get("tool"))
                            || !(ui.get("id") instanceof String id) || id.isBlank()
                            || !(ui.get("binding") instanceof String binding) || binding.isBlank()
                            || new File(options.cwd, scenario + ".txt").exists()) {
                        throw new AssertionError("Unexpected approval or premature write for " + scenario);
                    }
                    pending = id;
                    var response = ApprovalResponses.response(id, !"decline".equals(scenario),
                            "mismatch".equals(scenario) ? "stale-" + binding : binding);
                    if (!session.sendEvent(response)) throw new AssertionError("Approval send failed");
                } else if ("approval_done".equals(ui.get("kind"))) {
                    if (pending == null || resolved || !pending.equals(ui.get("id"))
                            || !Boolean.valueOf("acceptOnce".equals(scenario)).equals(ui.get("approved"))
                            || !expectedVia.equals(ui.get("via"))) {
                        throw new AssertionError("Unexpected resolution for " + scenario);
                    }
                    resolved = true;
                } else if ("turn_end".equals(ui.get("kind"))) {
                    if ((expectedVia != null) != resolved) {
                        throw new AssertionError(scenario + " missing approval round trip");
                    }
                    if (!"done".equals(event.get("result"))) throw new AssertionError("Turn failed for " + scenario);
                    break;
                }
            }
        } finally {
            session.stopAndWait().get(10, TimeUnit.SECONDS);
        }
    }
}
