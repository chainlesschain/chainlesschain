package com.chainlesschain.ide;

import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/** Drives the plugin's session and UI event mapper against the source CLI. */
public final class FileContinuationSmokeMain {
    public static void main(String[] args) throws Exception {
        var events = new LinkedBlockingQueue<Map<String, Object>>();
        var exit = new LinkedBlockingQueue<Integer>();
        var options = new AgentChatSession.Options();
        options.cwd = new File(args[0]);
        options.command = args[1];
        options.extraArgs = new ArrayList<>(List.of(
                "--provider", args[5], "--model", "local-pages", "--base-url", args[3],
                "--sandbox-mode", "off", "--permission-mode", "acceptEdits",
                "--allowed-tools", "read_file,write_file,search_files",
                "--bare", "--no-mcp", "--context-window", "32768", "--max-turns", "34"));
        int minCompactions = Integer.parseInt(args[7]);
        options.extraArgs.addAll(Arrays.asList(args).subList(8, args.length));
        // Replace the installed npm shim with node + the checked-out source CLI.
        List<String> argv = new AgentChatSession(options).buildCommandLine();
        options.baseCommandOverride = new ArrayList<>(Arrays.asList(args[1], args[2]));
        options.baseCommandOverride.addAll(argv.subList(argv.indexOf("agent"), argv.size()));
        options.onEvent = events::add;
        // A deliberate end() suppresses onExit. The protocol log still records
        // exit and confirms that the stdout reader drained the final event.
        options.onProtocolRecord = record -> {
            if ("exit".equals(record.get("direction")) && record.get("event") instanceof Map<?, ?> data
                    && Boolean.TRUE.equals(data.get("stdoutDrained")) && data.get("code") instanceof Number code) {
                exit.add(code.intValue());
            }
        };
        options.onStderr = System.err::println;
        var session = new AgentChatSession(options);
        var state = new ChatEvents.TurnState();
        int compactions = 0;
        boolean sent = false;
        try {
            session.start();
            while (true) {
                var event = events.poll(45, TimeUnit.SECONDS);
                if (event == null) throw new AssertionError("Timed out waiting for a CLI event");
                var ui = ChatEvents.mapAgentEvent(event, state);
                if ("compaction".equals(event.get("type")) && event.get("stats") instanceof Map<?, ?> stats
                        && "canonical".equals(stats.get("strategy"))) compactions++;
                if (ui == null) continue;
                if (!sent && "init".equals(ui.get("kind"))) {
                    sent = session.send(args[4]);
                    if (!sent) throw new AssertionError("Prompt dispatch failed");
                }
                if ("turn_end".equals(ui.get("kind"))) {
                    if (!sent || compactions < minCompactions || !Boolean.FALSE.equals(ui.get("isError"))
                            || !args[6].equals(event.get("result"))) {
                        throw new AssertionError("Unexpected terminal event " + ui);
                    }
                    break;
                }
            }
            session.end();
            if (!Integer.valueOf(0).equals(exit.poll(20, TimeUnit.SECONDS))) {
                throw new AssertionError("CLI did not exit cleanly");
            }
            System.out.println("JetBrains turn_end OK, compactions=" + compactions);
        } finally {
            if (session.isRunning()) session.stopAndWait().get(10, TimeUnit.SECONDS);
        }
    }
}
