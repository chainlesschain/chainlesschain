package com.chainlesschain.ide.uitest;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.intellij.remoterobot.RemoteRobot;
import com.intellij.remoterobot.fixtures.ComponentFixture;
import com.intellij.remoterobot.search.locators.Locators;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@EnabledIfSystemProperty(named = "ui.diff.enabled", matches = "true")
final class BoundDiffNativeJourneyTest {
    private static final Gson JSON = new Gson();
    private static final Duration WAIT = Duration.ofSeconds(40);

    @Test
    void keepsTheUnsavedEditAndReturnsTheVerdictToItsRequest() throws Exception {
        RemoteRobot robot = new RemoteRobot(
                System.getProperty("ui.robot.url", "http://127.0.0.1:8082"));
        ComponentFixture frame = robot.find(ComponentFixture.class,
                Locators.byXpath("//div[@class='IdeFrameImpl']"), WAIT);
        Path workspace = Path.of(frame.<String>callJs("component.getProject().getBasePath();"));
        Path home = Path.of(frame.<String>callJs("java.lang.System.getProperty('user.home');"));
        Path original = workspace.resolve("hello.txt");
        Path sibling = workspace.resolve("sibling-review.txt");
        String baseline = Files.readString(original);
        String userEdit = baseline + "unsaved user edit";
        JsonObject lock = awaitBridge(home, workspace);
        HttpClient client = HttpClient.newHttpClient();

        CompletableFuture<JsonObject> stale = review(client, lock, original, baseline, "old proposal", "first");
        ComponentFixture accept = acceptButton(robot);
        editDocument(accept, original, userEdit);
        Files.writeString(sibling, "sibling task output");
        assertEquals(baseline, Files.readString(original));
        accept.runJs("component.doClick();", true);
        JsonObject rejection = stale.get(20, TimeUnit.SECONDS);
        assertEquals("rejected", rejection.get("outcome").getAsString());
        assertEquals("disk-drifted", rejection.get("reason").getAsString());
        assertBinding(rejection, "first");
        assertEquals(userEdit, frame.callJs(documentScript(original) + "document.getText();"));

        CompletableFuture<JsonObject> fresh = review(client, lock, sibling,
                "sibling task output", "accepted proposal", "second");
        acceptButton(robot).runJs("component.doClick();", true);
        JsonObject approval = fresh.get(20, TimeUnit.SECONDS);
        assertEquals("accepted", approval.get("outcome").getAsString(),
                () -> "Fresh review verdict: " + approval.get("reason"));
        assertBinding(approval, "second");
        String saved = Files.readString(sibling);
        assertEquals("accepted proposal", saved.stripTrailing());
        assertEquals(saved, approval.get("finalText").getAsString());
        assertEquals(userEdit, frame.callJs(documentScript(original) + "document.getText();"));
    }

    @Test
    void checksTheSavedEditAgainAfterTerminalConfirmation() throws Exception {
        RemoteRobot robot = new RemoteRobot(
                System.getProperty("ui.robot.url", "http://127.0.0.1:8082"));
        ComponentFixture frame = robot.find(ComponentFixture.class,
                Locators.byXpath("//div[@class='IdeFrameImpl']"), WAIT);
        Path workspace = Path.of(frame.<String>callJs("component.getProject().getBasePath();"));
        Path home = Path.of(frame.<String>callJs("java.lang.System.getProperty('user.home');"));
        Path original = workspace.resolve("terminal-review.txt");
        Path sibling = workspace.resolve("terminal-review-sibling.txt");
        String baseline = "terminal review baseline";
        String userEdit = "edit saved while terminal approval is pending";
        Files.writeString(original, baseline);
        JsonObject lock = awaitBridge(home, workspace);

        try (TerminalDiffDriver terminal = new TerminalDiffDriver(workspace, home, lock, original)) {
            terminal.awaitStage("preview-dispatched");
            ComponentFixture oldPreview = acceptButton(robot);
            editDocument(oldPreview, original, userEdit);
            Files.writeString(sibling, "independent task completed");
            assertEquals(baseline, Files.readString(original));

            terminal.send("disconnect");
            terminal.awaitStage("terminal-prompt");
            oldPreview.runJs(documentScript(original) + "manager.saveDocument(document);", true);
            String saved = Files.readString(original);
            assertEquals(userEdit, saved.stripTrailing());
            terminal.send("approve");
            assertTrue(terminal.awaitStage("stale-terminal-approval").get("savedEditPreserved").getAsBoolean());
            terminal.assertExited();
            oldPreview.runJs("component.doClick();", true);
            assertEquals(saved, Files.readString(original));
            assertEquals("independent task completed", Files.readString(sibling));

            CompletableFuture<JsonObject> fresh = review(HttpClient.newHttpClient(), lock,
                    original, saved, saved, "terminal-fresh");
            acceptButton(robot).runJs("component.doClick();", true);
            JsonObject verdict = fresh.get(20, TimeUnit.SECONDS);
            assertEquals("accepted", verdict.get("outcome").getAsString());
            assertBinding(verdict, "terminal-fresh");
            assertEquals(saved, verdict.get("finalText").getAsString());
            assertEquals(saved, Files.readString(original));
        }
    }

    private static final class TerminalDiffDriver implements AutoCloseable {
        private final Process child;
        private final Writer input;
        private final BufferedReader output;

        TerminalDiffDriver(Path workspace, Path home, JsonObject lock, Path file) throws IOException {
            Path script = Path.of("..", "..", "tests", "fixtures", "ide-roadmap", "native-diff-terminal.mjs")
                    .toAbsolutePath().normalize();
            child = new ProcessBuilder("node", script.toString(), workspace.toString(), home.toString(),
                    lock.get("port").getAsString(), file.getFileName().toString())
                    .redirectError(ProcessBuilder.Redirect.INHERIT).start();
            input = new OutputStreamWriter(child.getOutputStream(), StandardCharsets.UTF_8);
            output = new BufferedReader(new InputStreamReader(child.getInputStream(), StandardCharsets.UTF_8));
        }

        void send(String command) throws IOException {
            input.write(command + "\n");
            input.flush();
        }

        JsonObject awaitStage(String expected) throws Exception {
            String line = CompletableFuture.supplyAsync(() -> {
                try {
                    return output.readLine();
                } catch (IOException error) {
                    throw new java.io.UncheckedIOException(error);
                }
            }).get(60, TimeUnit.SECONDS);
            assertTrue(line != null, "Terminal diff driver exited before " + expected);
            JsonObject event = JsonParser.parseString(line).getAsJsonObject();
            assertEquals(expected, event.get("stage").getAsString());
            return event;
        }

        void assertExited() throws InterruptedException {
            assertTrue(child.waitFor(10, TimeUnit.SECONDS));
            assertEquals(0, child.exitValue());
        }

        @Override
        public void close() throws Exception {
            input.close();
            if (!child.waitFor(5, TimeUnit.SECONDS)) child.destroyForcibly();
            output.close();
        }
    }

    private static ComponentFixture acceptButton(RemoteRobot robot) {
        return robot.find(ComponentFixture.class, Locators.byXpath(
                "//div[@title='ChainlessChain Review']//div[@text='Accept']"), WAIT);
    }

    private static String documentScript(Path file) {
        return "var vfs=Packages.com.intellij.openapi.vfs.LocalFileSystem.getInstance();"
                + "var file=vfs.findFileByPath(" + JSON.toJson(file.toString().replace('\\', '/')) + ");"
                + "var manager=Packages.com.intellij.openapi.fileEditor.FileDocumentManager.getInstance();"
                + "var document=manager.getDocument(file);";
    }

    private static void editDocument(ComponentFixture accept, Path file, String userEdit) {
        accept.runJs("""
                importClass(com.intellij.openapi.application.ApplicationManager);
                importClass(com.intellij.openapi.application.ModalityState);
                importClass(com.intellij.openapi.command.WriteCommandAction);
                importClass(com.intellij.openapi.project.ProjectManager);
                importClass(java.lang.Runnable);
                ApplicationManager.getApplication().invokeLater(new Runnable({run:function(){
                """ + documentScript(file) + """
                var project=ProjectManager.getInstance().getOpenProjects()[0];
                WriteCommandAction.runWriteCommandAction(project,new Runnable({run:function(){
                document.setText(
                """ + JSON.toJson(userEdit) + """
                );}}));}}), ModalityState.any());
                """, true);
        assertEquals(userEdit, accept.callJs(documentScript(file) + "document.getText();"));
        assertTrue(Boolean.TRUE.equals(
                accept.callJs(documentScript(file) + "manager.isDocumentUnsaved(document);")));
    }

    private static JsonObject awaitBridge(Path home, Path workspace) throws Exception {
        Path directory = home.resolve(".chainlesschain").resolve("ide");
        long deadline = System.nanoTime() + WAIT.toNanos();
        while (System.nanoTime() < deadline) {
            if (Files.isDirectory(directory)) {
                try (var paths = Files.list(directory)) {
                    for (Path path : paths.filter(file -> file.getFileName().toString().endsWith(".json")).toList()) {
                        JsonObject lock = JsonParser.parseString(Files.readString(path)).getAsJsonObject();
                        for (var entry : lock.getAsJsonArray("workspaceFolders")) {
                            if (Path.of(entry.getAsString()).toRealPath().equals(workspace.toRealPath())) {
                                return lock;
                            }
                        }
                    }
                }
            }
            Thread.sleep(100);
        }
        throw new AssertionError("No installed JetBrains bridge for the isolated workspace");
    }

    private static CompletableFuture<JsonObject> review(
            HttpClient client, JsonObject lock, Path file, String baseline, String proposal, String id) {
        Map<String, String> binding = Map.of(
                "sessionId", "fixture-session-" + id,
                "turnId", "fixture-turn-" + id,
                "toolUseId", "fixture-tool-" + id);
        var message = Map.of("jsonrpc", "2.0", "id", id, "method", "tools/call",
                "params", Map.of("name", "openDiff", "arguments", Map.of(
                        "path", file.toString(), "originalText", baseline, "modifiedText", proposal,
                        "reviewContext", binding)));
        HttpRequest request = HttpRequest.newBuilder(
                        URI.create("http://127.0.0.1:" + lock.get("port").getAsInt() + "/mcp"))
                .timeout(Duration.ofSeconds(75))
                .header("Authorization", "Bearer " + lock.get("token").getAsString())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(JSON.toJson(message))).build();
        return client.sendAsync(request, HttpResponse.BodyHandlers.ofString()).thenApply(response -> {
            assertEquals(200, response.statusCode());
            JsonObject envelope = JsonParser.parseString(response.body()).getAsJsonObject();
            assertEquals(id, envelope.get("id").getAsString());
            String text = envelope.getAsJsonObject("result").getAsJsonArray("content")
                    .get(0).getAsJsonObject().get("text").getAsString();
            return JsonParser.parseString(text).getAsJsonObject();
        });
    }

    private static void assertBinding(JsonObject verdict, String id) {
        JsonObject audit = verdict.getAsJsonObject("audit");
        assertEquals("fixture-session-" + id, audit.get("sessionId").getAsString());
        assertEquals("fixture-turn-" + id, audit.get("turnId").getAsString());
        assertEquals("fixture-tool-" + id, audit.get("toolUseId").getAsString());
    }
}
