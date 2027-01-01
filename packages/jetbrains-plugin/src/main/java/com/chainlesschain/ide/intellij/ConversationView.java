package com.chainlesschain.ide.intellij;

import com.chainlesschain.agent.protocol.generated.AgentStreamEventType;
import com.chainlesschain.ide.AgentChatSession;
import com.chainlesschain.ide.InputDispatch;
import com.chainlesschain.ide.ApprovalGrants;
import com.chainlesschain.ide.ApprovalSettlementRegistry;
import com.chainlesschain.ide.UiEventDiagnostics;
import com.chainlesschain.ide.UiEventDiagnostics.Stage;
import com.chainlesschain.ide.ChatEvents;
import com.chainlesschain.ide.ContextMemoryProjection;
import com.chainlesschain.ide.ContextStatus;
import com.chainlesschain.ide.CliLauncher;
import com.chainlesschain.ide.CliVersionCheck;
import com.chainlesschain.ide.ConversationManager;
import com.chainlesschain.ide.QuestionDraftRegistry;
import com.chainlesschain.ide.IntrospectArgs;
import com.chainlesschain.ide.IdeSessionIndex;
import com.chainlesschain.ide.LlmConfig;
import com.chainlesschain.ide.MiniJson;
import com.chainlesschain.ide.PlanReview;
import com.chainlesschain.ide.RemoteHandoff;
import com.chainlesschain.ide.RewindCommands;
import com.chainlesschain.ide.PopupFocusHandoff;
import com.chainlesschain.ide.SessionArgs;
import com.chainlesschain.ide.SessionModel;
import com.chainlesschain.ide.SessionList;
import com.chainlesschain.ide.SlashCommands;
import com.intellij.ide.util.PropertiesComponent;
import com.intellij.ide.BrowserUtil;
import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.command.WriteCommandAction;
import com.intellij.openapi.editor.Document;
import com.intellij.openapi.fileEditor.FileDocumentManager;
import com.intellij.openapi.fileEditor.FileEditorManager;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.popup.JBPopupFactory;
import com.intellij.openapi.ui.popup.IPopupChooserBuilder;
import com.intellij.openapi.ui.popup.JBPopup;
import com.intellij.openapi.ui.popup.JBPopupListener;
import com.intellij.openapi.ui.popup.LightweightWindowEvent;
import com.intellij.openapi.util.Computable;
import com.intellij.openapi.vfs.LocalFileSystem;
import com.intellij.openapi.vfs.VirtualFile;

import javax.swing.BorderFactory;
import javax.swing.BoxLayout;
import javax.swing.JButton;
import javax.swing.JComponent;
import javax.swing.JLabel;
import javax.swing.JPanel;
import javax.swing.JScrollPane;
import javax.swing.JTextArea;
import javax.swing.SwingUtilities;
import java.awt.BorderLayout;
import java.awt.Color;
import java.awt.FlowLayout;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * One conversation tab's view + live agent session — the per-tab unit behind the
 * tabbed chat tool window (Claude-Code conversation-tabs parity). Extracted from
 * the former single-session ChatPanel so {@link ChatToolWindowFactory} can hold N
 * of these in a {@code JBTabbedPane}, one per {@link ConversationManager.Conversation}.
 *
 * Protocol logic stays in the pure core (AgentChatSession/ChatEvents/SessionArgs);
 * this is Swing + project glue. The child inherits the window's bridge port/token,
 * and is spawned with the conversation's approval mode + thinking level (§6) so a
 * mode change just restarts the child with the new flag.
 */
final class ConversationView {

    private static final String PLAN_REVIEW_STATES_KEY =
            "chainlesschain.chat.planReviewStates.v1";

    interface SessionIdSink {
        /** Persist a (possibly null) resume id for this conversation. */
        void onSessionId(String convId, String sessionId);
    }

    /** Container hooks a slash command may invoke (e.g. {@code /new} opens a tab). */
    interface ContainerActions {
        void newConversation();
    }

    private static final class ApprovalCard {
        final JComponent component;
        final List<JButton> controls;

        ApprovalCard(JComponent component, JButton... controls) {
            this.component = component;
            this.controls = java.util.Arrays.asList(controls);
        }

        void setEnabled(boolean enabled) {
            for (JButton control : controls) control.setEnabled(enabled);
        }
    }

    private static final class ApprovalGrantCommand {
        final String action;

        ApprovalGrantCommand(String action) {
            this.action = action;
        }
    }

    private final Project project;
    private final ConversationManager.Conversation conv;
    private final SessionIdSink sessionIdSink;
    private ContainerActions containerActions;
    private volatile boolean worklogSupported;
    private volatile String worklogSource;
    private volatile boolean worklogSourceSent;
    private String worklogRequestId;
    private java.util.function.Consumer<String> worklogTarget;
    private javax.swing.Timer worklogTimer;
    private javax.swing.Timer modeAcknowledgementTimer;

    private final JPanel root = new JPanel(new BorderLayout(4, 4));
    // Transcript rendering (styles + markdown snap + memory cap) — see ChatTranscript.
    private final ChatTranscript transcript = new ChatTranscript();
    private final ChatHistoryView history;
    private final JTextArea input = new JTextArea(3, 0); // multi-line composer
    // Attached images (paste + drag-drop + 📷 indicator) — see ChatComposerImages.
    private final ChatComposerImages images = new ChatComposerImages(input);
    private final ChatComposerDrafts drafts;
    private final QuestionDraftRegistry questions;
    private final Map<QuestionDraftRegistry.Entry, QuestionFormView> questionCards = new LinkedHashMap<>();
    private volatile java.util.concurrent.CompletableFuture<Boolean> receiptSupport;
    private volatile boolean userDeliverySupported;
    // `/` and `@` completion popups — see ChatMentionPopups (needs `project`; ctor-assigned).
    private final ChatMentionPopups popups;
    private final JButton sendBtn = new JButton("Send");
    private final JButton steerBtn = new JButton(CcBundle.message("chat.btn.steer"));
    private final JButton stopBtn = new JButton(CcBundle.message("chat.btn.stop"));
    private final JLabel mcpStatus = new JLabel();
    private final javax.swing.JButton draftCheck = new javax.swing.JButton();
    private String draftReport;

    private void expireDraftCheck() {
        if (draftReport != null && !draftCheck.getText().endsWith("prior draft"))
            draftCheck.setText(draftCheck.getText() + " · prior draft");
    }
    private final Map<Long, Long> mcpProgress = new java.util.LinkedHashMap<>();
    private final JLabel contextLabel = new JLabel(" "); // §6 context-window indicator
    private final JLabel modeLabel = new JLabel(" ");
    private final JPanel cardsPanel = new JPanel();       // §5 interactive approval/plan cards
    private final Map<String, ApprovalCard> approvalCards = new LinkedHashMap<>();
    private final ApprovalSettlementRegistry approvalSettlements =
            new ApprovalSettlementRegistry();
    private final ContextMemoryProjection contextMemoryProjection =
            new ContextMemoryProjection();
    private JComponent planCard;
    private Map<String, Object> currentPlanUi;
    private File planReviewFile;
    private VirtualFile planReviewVirtualFile;
    private Document planReviewEditorDocument;
    private boolean planReviewOpening;
    private String planReviewLastText;
    private Map<String, Object> planReviewLastPlan;
    private Map<String, Object> planReviewRevisionBase;
    private boolean planReviewHasReviewerEdits;
    private volatile int planReviewTurn;
    private boolean restoringPlanReview;
    // Serial per-tab worker for spawn + send: ensureSession() reads config files,
    // probes the cc binary (worst case seconds on a cold machine) and starts a
    // process — never on the EDT. Bound 1 keeps this tab's sends ordered.
    private final java.util.concurrent.ExecutorService sendExecutor =
            com.intellij.util.concurrency.AppExecutorUtil.createBoundedApplicationPoolExecutor(
                    "ChainlessChain chat send", 1);
    // True while a send is being spawned/delivered off-EDT; further Enter presses
    // are ignored instead of double-sending the same composer text.
    private volatile boolean sendInFlight = false;
    private volatile InputDispatch pendingInputDispatch;
    // True from a successfully submitted user turn through turn_end. Timeline
    // restores are disabled while the live child may still mutate files/state.
    private volatile boolean turnActive = false;
    // Set by dispose(): sendExecutor.shutdown() lets ALREADY-QUEUED tasks run,
    // and ensureSession() would happily spawn a fresh cc child for the dead
    // view — checked at the top of ensureSession and every queued task body.
    private volatile boolean disposed = false;
    private volatile Object sessionGeneration;
    private final java.util.Map<String, Instant> statusSync = new java.util.HashMap<>();
    private String statusSession;
    private JButton budgetContinuation;
    // One shared worker funnels ALL session-index writes off the EDT:
    // indexConversation used to read+parse+rewrite the 200-record index file
    // synchronously on the EDT several times per turn. Application-level (not
    // per-view) so a disposing view's final "stopped" upsert still flushes.
    private static final java.util.concurrent.ExecutorService INDEX_EXECUTOR =
            com.intellij.util.concurrency.AppExecutorUtil.createBoundedApplicationPoolExecutor(
                    "ChainlessChain session index", 1);
    // Latest-wins coalescing per conversation: several status flips inside one
    // turn collapse into the newest record still pending when the worker runs.
    private final java.util.concurrent.atomic.AtomicReference<Map<String, Object>>
            pendingIndexRecord = new java.util.concurrent.atomic.AtomicReference<>();
    // §6 local context indicator (VS Code parity): the LAST LLM call's usage
    // (token_usage events) + the model's window size learned from ONE
    // `cc context --json` probe → per-turn indicator with no CLI spawn.
    // usage is EDT-only; the window cache is cleared on LLM reconfigure.
    private Map<String, Object> lastCallUsage;
    private String lastCallWindowSource;
    private volatile long cachedContextWindow;
    private volatile String appliedModelOverride = "";
    private volatile String[] sessionLlm = {"", "", "", ""};
    // Live per-turn token tally (token_usage events); reset at turn end. EDT-only.
    private ChatEvents.TokenTally turnTokens;
    // Stop escalation: the session interrupt was already sent to — a second Stop
    // click on the SAME still-running child hard-kills it (interrupt can't reach
    // a hung child). EDT-only.
    private AgentChatSession interruptRequested;
    // The live CLI advertises the session-scoped slash commands it supports in
    // system/init. Null means init has not arrived yet; an empty set means an
    // older CLI advertised none. Commands submitted during startup are tracked
    // so init can surface a precise upgrade message instead of silently hanging.
    private volatile java.util.Set<String> sessionSlashCommands;
    private final java.util.Set<String> pendingSessionSlashCommands =
            java.util.concurrent.ConcurrentHashMap.newKeySet();
    private final java.util.concurrent.ConcurrentMap<String, ApprovalGrantCommand>
            pendingApprovalGrantCommands = new java.util.concurrent.ConcurrentHashMap<>();
    // This tab's last successfully-sent user prompt, for /retry (regenerate).
    // Per-view (= per-conversation), so a retry never replays another tab's
    // prompt (mirrors the VS Code panel's lastSentByTab). EDT-only.
    private String lastSentPrompt;
    private volatile ScheduledFuture<?> loopTask;
    // Self-created temp images, one batch PER SENT MESSAGE (FIFO). The CLI
    // resolves a turn's images when that turn STARTS, and queued sends run in
    // order, so each turn_end deletes the OLDEST batch — not all of them. (The
    // old single flat list deleted every pending temp at the first turn_end,
    // destroying a second message's image before its turn had started.) EDT-only.
    private final java.util.Deque<java.util.List<String>> sentImageBatches =
            new java.util.ArrayDeque<>();

    ConversationView(Project project, ConversationManager.Conversation conv, com.chainlesschain.ide.ChatDraftStore draftStore,
                     SessionIdSink sessionIdSink) {
        this.project = project;
        this.conv = conv;
        this.sessionIdSink = sessionIdSink;
        boolean savedConversation = conv.sessionId != null && !conv.sessionId.isEmpty();
        if (conv.sessionId == null || conv.sessionId.isEmpty()) conv.sessionId = SessionArgs.newPanelSessionId();
        this.history = new ChatHistoryView(transcript, () -> conv.sessionId,
                this::historyBusy, savedConversation,
                new ChatHistoryView.Loader() {
                    public com.chainlesschain.ide.SessionTranscriptPage read(String sid, String cursor, java.util.function.BooleanSupplier cancelled) throws Exception {
                        return com.chainlesschain.ide.SessionHistoryReader.read(sid, cursor,
                                project.getBasePath() == null ? null : new File(project.getBasePath()), cancelled);
                    }
                    public com.chainlesschain.ide.SessionTranscriptChanges changes(String sid, String cursor, java.util.function.BooleanSupplier cancelled) throws Exception {
                        return com.chainlesschain.ide.SessionHistoryReader.readChanges(sid, cursor,
                                project.getBasePath() == null ? null : new File(project.getBasePath()), cancelled);
                    }
                });
        this.history.ownerSource(() -> sessionGeneration);
        this.drafts = new ChatComposerDrafts(project, conv, draftStore, input, images,
                () -> sendInFlight, this::liveSession, this::append);
        drafts.onError(text -> transcript.announce("Draft error", text, "draft:" + drafts.revision() + ":" + text));
        images.onError(text -> transcript.announce("Attachment error", text, "attachment:" + transcript.currentTurnNumber() + ":" + text));
        this.questions = new QuestionDraftRegistry(draftStore, conv.draftKey);
        questions.onChange(() -> SwingUtilities.invokeLater(this::refreshQuestions));
        this.popups = new ChatMentionPopups(project, input);
        if (conv.turnState == null) conv.turnState = new ChatEvents.TurnState();

        root.getAccessibleContext().setAccessibleName("ChainlessChain conversation");
        input.getAccessibleContext().setAccessibleName("Message the agent");
        input.getAccessibleContext().setAccessibleDescription(
                "Enter sends the message; Shift+Enter inserts a new line");
        sendBtn.getAccessibleContext().setAccessibleName("Send message");
        sendBtn.getAccessibleContext().setAccessibleDescription(
                "Send the current message to the ChainlessChain agent");
        stopBtn.getAccessibleContext().setAccessibleName("Stop agent turn");
        stopBtn.getAccessibleContext().setAccessibleDescription(
                "Interrupt the current turn; activate again to force-stop a hung agent");
        contextLabel.getAccessibleContext().setAccessibleName("Context window status");
        cardsPanel.getAccessibleContext().setAccessibleName(
                "Agent approvals and questions");

        root.add(history.component(), BorderLayout.CENTER);

        // Multi-line composer: Enter sends, Shift+Enter inserts a newline.
        input.setLineWrap(true);
        input.setWrapStyleWord(true);

        // Input gets its own full-width line; Send/Stop sit on a row below it
        // (the old side-by-side layout left the field too narrow).
        JPanel buttons = new JPanel(new FlowLayout(FlowLayout.RIGHT, 4, 0));
        JButton llmBtn = new JButton("⚙ LLM");
        llmBtn.getAccessibleContext().setAccessibleName("Configure language model");
        llmBtn.setToolTipText(CcBundle.message("chat.btn.llm.tooltip"));
        llmBtn.addActionListener(ev -> {
            javax.swing.JPopupMenu menu = new javax.swing.JPopupMenu();
            javax.swing.JMenuItem full =
                    new javax.swing.JMenuItem(CcBundle.message("chat.menu.configureLlm"));
            full.addActionListener(a -> {
                ConfigureLlmAction.runWizard(project);
            });
            javax.swing.JMenuItem vision =
                    new javax.swing.JMenuItem(CcBundle.message("chat.menu.visionModel"));
            vision.addActionListener(a -> {
                ConfigureLlmAction.configureVisionModel(project);
            });
            javax.swing.JMenuItem checkUpdate =
                    new javax.swing.JMenuItem(CcBundle.message("chat.menu.checkUpdate"));
            checkUpdate.addActionListener(a -> checkCliUpdateManually());
            menu.add(full);
            menu.add(vision);
            menu.addSeparator();
            menu.add(checkUpdate);
            menu.show(llmBtn, 0, llmBtn.getHeight());
        });
        buttons.add(llmBtn);
        JButton grantsBtn = new JButton("Grants");
        grantsBtn.getAccessibleContext().setAccessibleName(
                "Review reusable approval grants");
        grantsBtn.setToolTipText(
                "Review and revoke exact permissions retained for this turn or session");
        grantsBtn.addActionListener(ev -> requestApprovalGrants());
        buttons.add(grantsBtn);
        JButton savedBtn = new JButton("Saved inputs");
        savedBtn.addActionListener(event -> drafts.review()); buttons.add(savedBtn);
        JButton clearImagesBtn = new JButton("Clear attachments");
        clearImagesBtn.addActionListener(event -> drafts.discardAttachments()); buttons.add(clearImagesBtn);
        buttons.add(sendBtn);
        steerBtn.setVisible(false);
        buttons.add(steerBtn);
        buttons.add(stopBtn);
        JPanel buttonRow = new JPanel(new BorderLayout());
        buttonRow.add(images.indicatorLabel(), BorderLayout.WEST); // 📷 attached-image indicator
        buttonRow.add(buttons, BorderLayout.EAST);
        JPanel south = new JPanel(new BorderLayout(0, 2));
        south.add(new JScrollPane(input), BorderLayout.NORTH);
        south.add(buttonRow, BorderLayout.SOUTH);

        contextLabel.setFont(contextLabel.getFont().deriveFont(
                contextLabel.getFont().getSize2D() - 1f));
        contextLabel.setEnabled(false); // dimmed status line
        cardsPanel.setLayout(new BoxLayout(cardsPanel, BoxLayout.Y_AXIS));

        JPanel inputArea = new JPanel(new BorderLayout(0, 2));
        JPanel inputStatus = new JPanel(new java.awt.GridLayout(0, 1));
        inputStatus.add(modeLabel);
        inputStatus.add(drafts.label());
        inputStatus.add(mcpStatus);
        draftCheck.setName("cc.draft.check");
        draftCheck.setVisible(false);
        draftCheck.addActionListener(e -> {
            if (draftReport == null || project.isDisposed()) return;
            var report = new javax.swing.JTextArea(draftReport);
            report.setName("cc.draft.details");
            report.setEditable(false);
            report.setLineWrap(true);
            report.setWrapStyleWord(true);
            report.setCaretPosition(0);
            var pane = new JScrollPane(report);
            pane.setPreferredSize(new java.awt.Dimension(640, 300));
            var dialog = new com.intellij.openapi.ui.DialogBuilder(project);
            dialog.setCenterPanel(pane);
            dialog.setTitle(draftCheck.getText());
            dialog.addOkAction().setText("Close");
            dialog.show();
        });
        inputStatus.add(draftCheck);
        inputStatus.add(contextLabel);
        modeLabel.getAccessibleContext().setAccessibleName("Approval mode status");
        inputArea.add(inputStatus, BorderLayout.NORTH);
        refreshModeStatus();
        inputArea.add(south, BorderLayout.CENTER);

        JPanel southWrap = new JPanel(new BorderLayout(0, 2));
        JScrollPane cardsScroll = new JScrollPane(cardsPanel) {
            @Override public java.awt.Dimension getPreferredSize() {
                java.awt.Dimension size = super.getPreferredSize();
                size.height = Math.min(320, size.height); return size;
            }
        };
        cardsScroll.setBorder(BorderFactory.createEmptyBorder());
        cardsScroll.setHorizontalScrollBarPolicy(JScrollPane.HORIZONTAL_SCROLLBAR_NEVER);
        southWrap.add(cardsScroll, BorderLayout.NORTH); // Keep the composer reachable with several deferred questions.
        southWrap.add(inputArea, BorderLayout.CENTER);
        root.add(southWrap, BorderLayout.SOUTH);

        sendBtn.addActionListener(e -> sendCurrentInput());
        steerBtn.setToolTipText(CcBundle.message("chat.btn.steer.tooltip"));
        steerBtn.addActionListener(e -> sendCurrentInput("steer"));
        stopBtn.setToolTipText(CcBundle.message("chat.btn.stop.tooltip"));
        stopBtn.addActionListener(e -> stopCurrentInput());
        // §5 @-mention completion: typing '@' (at start or after space) pops a chooser.
        // Slash-command completion: typing '/' at the line start pops a chooser too.
        input.addKeyListener(new java.awt.event.KeyAdapter() {
            @Override
            public void keyTyped(java.awt.event.KeyEvent e) {
                if (e.getKeyChar() == '/') SwingUtilities.invokeLater(popups::maybeOpenSlash);
            }

            @Override
            public void keyPressed(java.awt.event.KeyEvent e) {
                if (popups.handleMentionKey(e)) return;
                // Enter sends; Shift+Enter falls through to insert a newline
                // (the multi-line composer). IME confirms candidates before this
                // fires, so CJK composition is unaffected.
                if (e.getKeyCode() == java.awt.event.KeyEvent.VK_ENTER && !e.isShiftDown()) {
                    e.consume();
                    sendCurrentInput();
                    return;
                }
                // Ctrl/Cmd+V with an image on the clipboard → attach it (vision);
                // otherwise fall through to normal text paste.
                if (e.getKeyCode() == java.awt.event.KeyEvent.VK_V
                        && (e.isControlDown() || e.isMetaDown())
                        && images.tryPaste()) {
                    e.consume();
                }
            }
        });
        input.getDocument().addDocumentListener(new javax.swing.event.DocumentListener() {
            private void changed() {
                SwingUtilities.invokeLater(popups::onInputChanged);
            }

            @Override
            public void insertUpdate(javax.swing.event.DocumentEvent event) { changed(); }

            @Override
            public void removeUpdate(javax.swing.event.DocumentEvent event) { changed(); }

            @Override
            public void changedUpdate(javax.swing.event.DocumentEvent event) { changed(); }
        });

        // Drag-drop images onto the composer or transcript (VS Code 0.37.0
        // parity). A DropTarget — not a TransferHandler swap — so the text
        // area's default paste and text handling stay intact.
        images.installDropTarget(input);
        images.installDropTarget(transcript.pane());

        // Restored background tabs do not issue CLI queries until selected.
        // Otherwise old/missing histories can fill the shared reader queue and
        // every tab races the first version probe during IDE startup.
        restorePlanReviewState();
    }

    private boolean initialProbesStarted;

    /** One-time first-run nudge: when `cc config get llm.provider` is empty,
     *  guide the user to the ⚙ LLM button. The CLI probe runs off the EDT so
     *  it never blocks the panel; failures are swallowed (best-effort). */
    // Fresh command-bound probes also cover repairs at the same path and
    // Settings changes while an asynchronous probe is still running.
    private static String identityFailure(AgentChatSession.CliIdentity identity) {
        return identity.configuredPath == null ? CcBundle.message("cli.missing")
                : CcBundle.message("cli.configuredInvalid", identity.configuredPath);
    }

    private void maybeShowOnboarding() {
        final File cwd = project.getBasePath() != null ? new File(project.getBasePath()) : null;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            // The whole panel needs `cc` on PATH. If it's missing, say so first —
            // otherwise the provider probe below fails and shows the misleading
            // "未配置 LLM" hint when the real problem is "cc not installed".
            AgentChatSession.CliIdentity identity = AgentChatSession.probeCliIdentity(cwd, 12000);
            if (!identity.isCurrent()) return;
            if (identity.version == null) {
                SwingUtilities.invokeLater(() -> {
                    if (identity.isCurrent()) appendThinking(
                            CcBundle.message("chat.needsCli") + " " + identityFailure(identity) + "\n");
                });
                return;
            }
            final long configurationRevision = LlmConfig.configurationRevision();
            LlmConfig.ConfigurationState state;
            try {
                state = LlmConfig.getConfigurationState();
            } catch (Throwable t) {
                state = null;
            }
            final LlmConfig.ConfigurationState result = state;
            SwingUtilities.invokeLater(() -> {
                if (disposed || project.isDisposed() || !identity.isCurrent()
                        || configurationRevision != LlmConfig.configurationRevision()) return;
                if (result != null && result.status == LlmConfig.ConfigurationStatus.UNCONFIGURED)
                    appendThinking(CcBundle.message("chat.noLlm") + "\n");
                else if (result == null || result.status == LlmConfig.ConfigurationStatus.UNAVAILABLE)
                    appendThinking(CcBundle.message("chat.llmReadUnavailable") + "\n");
            });
        });
    }

    /** One-time-per-version nudge: if a newer `cc` is published on npm than the
     *  one installed, dim-hint the upgrade command. The `cc --version` probe and
     *  the npm fetch run off the EDT (never block the panel); the hint is shown
     *  at most once per latest version via {@link PropertiesComponent}; every
     *  failure is swallowed (best-effort). */
    private void maybeShowCliUpdateNudge() {
        final File cwd = project.getBasePath() != null ? new File(project.getBasePath()) : null;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            try {
                AgentChatSession.CliIdentity identity = AgentChatSession.probeCliIdentity(cwd, 12000);
                if (!identity.isCurrent() || identity.version == null) return;
                String installed = identity.output;
                String latestJson = fetchNpmLatest();
                String latest = CliVersionCheck.preferredUpgradeTarget(
                        CliVersionCheck.parseNpmLatest(latestJson));
                String notice = CliVersionCheck.updateNotice(installed, latest);
                if (notice == null) return;
                String key = "cc.cliUpdateNudge." + CliVersionCheck.parseVersion(latest);
                PropertiesComponent props = PropertiesComponent.getInstance(project);
                if (props.getBoolean(key, false)) return; // already nudged for this version
                props.setValue(key, true);
                SwingUtilities.invokeLater(() -> {
                    if (identity.isCurrent()) appendThinking("ℹ " + notice + "\n");
                });
            } catch (Throwable t) {
                // best-effort — never disturb the panel on a version probe
            }
        });
    }

    /** The npm registry body for `chainlesschain@latest`, or null (5s timeout). */
    private static String fetchNpmLatest() {
        java.net.HttpURLConnection c = null;
        try {
            // URI.toURL() instead of the deprecated new URL(String) constructor.
            c = (java.net.HttpURLConnection) java.net.URI.create(
                    "https://registry.npmjs.org/chainlesschain/latest").toURL().openConnection();
            c.setConnectTimeout(5000);
            c.setReadTimeout(5000);
            c.setRequestProperty("Accept", "application/json");
            if (c.getResponseCode() != 200) return null;
            StringBuilder sb = new StringBuilder();
            try (java.io.BufferedReader r = new java.io.BufferedReader(
                    new java.io.InputStreamReader(c.getInputStream(),
                            java.nio.charset.StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null) sb.append(line);
            }
            return sb.toString();
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Manual "检查 cc 更新" (⚙ LLM menu): always reports — including up-to-date —
     *  and ignores the once-per-version throttle. Probe + npm fetch run off the
     *  EDT; the result dialog is shown back on the EDT. */
    private void checkCliUpdateManually() {
        final File cwd = project.getBasePath() != null ? new File(project.getBasePath()) : null;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            // Manual check: the user may have JUST upgraded — bypass and refresh
            // the process-level probe cache.
            AgentChatSession.CliIdentity identity = AgentChatSession.probeCliIdentity(cwd, 12000);
            if (!identity.isCurrent()) return;
            String installed = identity.version;
            String latest = installed == null ? null : CliVersionCheck.parseNpmLatest(fetchNpmLatest());
            SwingUtilities.invokeLater(() -> {
                if (!identity.isCurrent()) return;
                if (installed == null) {
                    com.intellij.openapi.ui.Messages.showWarningDialog(project,
                            identity.configuredPath == null ? CcBundle.message("chat.update.noVersion")
                                    : identityFailure(identity),
                            "ChainlessChain");
                    return;
                }
                if (latest == null) {
                    com.intellij.openapi.ui.Messages.showWarningDialog(project,
                            CcBundle.message("chat.update.noNpm", installed), "ChainlessChain");
                    return;
                }
                if (CliVersionCheck.compare(installed, latest) >= 0) {
                    com.intellij.openapi.ui.Messages.showInfoMessage(project,
                            CcBundle.message("chat.update.latest", installed, latest), "ChainlessChain");
                    return;
                }
                int r = com.intellij.openapi.ui.Messages.showYesNoDialog(project,
                        CcBundle.message("chat.update.available", latest, installed,
                                CliVersionCheck.UPGRADE_COMMAND),
                        "ChainlessChain", CcBundle.message("chat.update.copyBtn"),
                        CcBundle.message("chat.update.laterBtn"), null);
                if (r == com.intellij.openapi.ui.Messages.YES) {
                    java.awt.Toolkit.getDefaultToolkit().getSystemClipboard().setContents(
                            new java.awt.datatransfer.StringSelection(CliVersionCheck.UPGRADE_COMMAND), null);
                    appendThinking(CcBundle.message("chat.update.copied", CliVersionCheck.UPGRADE_COMMAND) + "\n");
                }
            });
        });
    }

    JPanel getComponent() {
        return root;
    }

    void setContainerActions(ContainerActions actions) {
        this.containerActions = actions;
    }

    void focusInput() {
        activateView(true);
    }

    void onSelected() {
        activateView(false);
    }

    private void activateView(boolean focus) {
        SwingUtilities.invokeLater(() -> {
            if (disposed) return;
            if (!initialProbesStarted) {
                initialProbesStarted = true;
                maybeShowOnboarding();
                maybeShowCliUpdateNudge();
            }
            history.onSelected();
            if (focus) input.requestFocusInWindow();
        });
    }

    private boolean historyBusy() {
        AgentChatSession session = liveSession();
        return sendInFlight || turnActive || (session != null && session.hasPendingTurns());
    }

    /** §5: seed the input box (e.g. Explain/Refactor or an @file reference) without sending. */
    void seedInput(String text) {
        SwingUtilities.invokeLater(() -> {
            String cur = input.getText();
            input.setText((cur == null || cur.isEmpty()) ? text : cur + " " + text);
            input.requestFocusInWindow();
            input.setCaretPosition(input.getText().length());
        });
    }

    /**
     * Deep-link entry: apply a pre-vetted safe approval mode (default /
     * acceptEdits / plan — the parser already rejects bypassPermissions from an
     * untrusted link) to this conversation. Same restart-on-next-message
     * semantics as the /auto · /normal slash commands.
     */
    void applyDeepLinkMode(String mode) {
        if (!com.chainlesschain.ide.DeepLink.SAFE_MODES.contains(mode)) return;
        // "plan" isn't a spawn-time approval flag here; map it to default so a
        // deep link never silently arms auto-approval.
        conv.mode = "acceptEdits".equals(mode) ? "acceptEdits" : "default";
        conv.explicitMode = true;
        restartForModeChange();
        BridgeStatusBarWidgetFactory.refresh(project);
        append("ℹ approval mode → " + conv.mode + " (deep link) — next message applies\n");
    }

    private ChatEvents.TurnState turnState() {
        // Defensive: a conversation minted without the TurnState factory holds a
        // HashMap — casting it would CCE on the reader thread and kill all replies.
        if (!(conv.turnState instanceof ChatEvents.TurnState)) {
            conv.turnState = new ChatEvents.TurnState();
        }
        return (ChatEvents.TurnState) conv.turnState;
    }

    private AgentChatSession liveSession() {
        return conv.session instanceof AgentChatSession ? (AgentChatSession) conv.session : null;
    }

    com.chainlesschain.ide.RuntimeCompatibility.AgentRuntime runtimeDiagnostics() {
        AgentChatSession session = liveSession();
        boolean running = !disposed && session != null && session.isRunning();
        java.util.concurrent.CompletableFuture<Boolean> capability = receiptSupport;
        Boolean receipts = running && capability != null && capability.isDone()
                && !capability.isCompletedExceptionally() ? capability.getNow(null) : null;
        boolean failed = running && capability != null && capability.isCompletedExceptionally();
        com.chainlesschain.ide.PermissionModeState.Snapshot mode = conv.modeState.snapshot();
        return new com.chainlesschain.ide.RuntimeCompatibility.AgentRuntime(
                !running ? "not-started" : failed ? "failed" : receipts == null ? "initializing" : "running",
                receipts, mode.requested(), mode.effective(), mode.status());
    }

    void seedWorklog(String sourceSessionId) {
        worklogSource = sourceSessionId;
        // Allocate the new identity now so pending history survives IDE restart.
        if (conv.sessionId == null) conv.sessionId = "jb-" + java.util.UUID.randomUUID();
        PropertiesComponent.getInstance(project).setValue("chainlesschain.worklog." + conv.sessionId, sourceSessionId);
        if (sessionIdSink != null) sessionIdSink.onSessionId(conv.id, conv.sessionId);
        seedInput("Read the historical task worklog, verify the current files, and continue the unfinished task from its next step.");
    }

    void handoffToNewConversation(java.util.function.Consumer<String> target) {
        AgentChatSession session = liveSession();
        if (worklogRequestId != null) return;
        if (session == null || !worklogSupported) {
            append("⚠ Task notes require a running conversation with an updated CLI. Send a message first.\n");
            return;
        }
        String requestId = "worklog-" + java.util.UUID.randomUUID();
        worklogRequestId = requestId;
        worklogTarget = target;
        worklogTimer = new javax.swing.Timer(60000, e -> {
            cancelWorklogHandoff();
            append("⚠ Still waiting for the current tool/approval and saved task notes. Resolve it, then retry.\n");
        });
        worklogTimer.setRepeats(false);
        worklogTimer.start();
        Map<String, Object> request = MiniJson.obj();
        request.put("type", "worklog");
        request.put("request_id", requestId);
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            if (!session.sendEvent(request)) SwingUtilities.invokeLater(() -> {
                if (requestId.equals(worklogRequestId)) {
                    cancelWorklogHandoff();
                    append("⚠ Could not request task notes; the original conversation is retained.\n");
                }
            });
        });
    }

    private void cancelWorklogHandoff() {
        if (worklogTimer != null) worklogTimer.stop();
        worklogTimer = null;
        worklogRequestId = null;
        worklogTarget = null;
    }

    private void acceptWorklogHandoff(Map<String, Object> event, Object generation) {
        if (disposed || sessionGeneration != generation || worklogRequestId == null
                || !worklogRequestId.equals(event.get("request_id"))) return;
        java.util.function.Consumer<String> target = worklogTarget;
        cancelWorklogHandoff();
        if (!Boolean.TRUE.equals(event.get("ok")) || !conv.sessionId.equals(event.get("session_id"))) {
            append("⚠ Task notes were not saved: " + event.get("error") + "\n");
            return;
        }
        if (loopTask != null) loopTask.cancel(false);
        loopTask = null;
        turnActive = false;
        final String sourceId = conv.sessionId;
        restartForModeChange();
        final long revision = conv.modeState.snapshot().revision();
        sendExecutor.execute(() -> {
            if (disposed || !conv.modeState.current(revision) || liveSession() != null) return;
            SwingUtilities.invokeLater(() -> {
                if (disposed || !conv.modeState.current(revision)) return;
                append("ℹ Task notes saved. Continued in a fresh conversation.\n");
                if (target != null) target.accept(sourceId);
            });
        });
    }

    private void stopCurrentInput() {
        InputDispatch pending = pendingInputDispatch;
        boolean cancelled = pending != null && pending.cancel();
        AgentChatSession s = liveSession();
        if (s == null) {
            append(cancelled ? "⏹ Input preparation stopped; draft kept for editing\n" : "ℹ no running agent\n");
            return;
        }
        // No terminal result follows an interrupt of an idle child. Arming
        // escalation here would force-stop the first Stop of the next turn.
        // A reserved stdin write must still be followed by an interrupt even
        // before its pending-turn counter becomes visible.
        boolean preparationOnly = pending != null && !pending.dispatched();
        boolean idle = pending == null && !sendInFlight;
        if ((preparationOnly || idle) && !turnActive && !s.hasPendingTurns()) {
            interruptRequested = null;
            append(preparationOnly ? "⏹ Input preparation stopped; draft kept for editing\n" : "ℹ no active turn\n");
            return;
        }
        // Cancellation is atomic and does not wait for stdin. A reserved write
        // holds the session monitor, so the pooled interrupt follows it; a
        // cancelled preparation can never write after that interrupt.
        if (s == interruptRequested) {
            interruptRequested = null;
            turnActive = false;
            pendingApprovalGrantCommands.clear();
            restartForModeChange();
            append("⏹ Stopping the agent; replacement waits for confirmed exit\n");
            return;
        }
        List<String> reservedApprovals = approvalSettlements.beginInterrupt();
        questions.cancelAll("Stop requested; saved answers require review");
        for (String id : reservedApprovals) setApprovalCardEnabled(id, false);
        interruptRequested = s;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            boolean outcome;
            try { outcome = s.interrupt(); }
            catch (RuntimeException ignored) { outcome = false; }
            final boolean sent = outcome;
            SwingUtilities.invokeLater(() -> finishInterrupt(s, reservedApprovals, sent));
        });
    }

    private void sendCurrentInput() {
        sendCurrentInput("queue");
    }

    private void refreshUserDeliveryControls() {
        boolean active = userDeliverySupported && turnActive;
        sendBtn.setText(active ? CcBundle.message("chat.btn.queue") : CcBundle.message("chat.btn.send"));
        steerBtn.setVisible(active);
    }

    private void sendCurrentInput(String delivery) {
        if (sendInFlight) return;
        if (!drafts.ready()) { append("ℹ Resolve the saved input status before sending.\n"); return; }
        if (images.isPreparing()) {
            append("ℹ Wait for the images to finish preparing before sending.\n");
            return;
        }
        final String text = input.getText().trim();
        if (text.isEmpty() && images.isEmpty()) return;
        history.showLive();
        // §5 panel slash + §6 mode/thinking commands are handled locally, never
        // sent (only when it's a pure text command, no attached images).
        if (images.isEmpty() && text.startsWith("/")) {
            input.setText("");
            handleSlash(text);
            return;
        }
        final java.util.List<String> imgs = images.snapshot();
        final long modeRevision = conv.modeState.snapshot().revision();
        final long draftRevision = drafts.revision();
        final InputDispatch dispatch = new InputDispatch();
        pendingInputDispatch = dispatch;
        sendInFlight = true;
        history.liveChanged();
        final java.util.concurrent.CompletableFuture<?> savedComposer = drafts.beginSend();
        sendExecutor.execute(() -> {
            if (disposed) return; // queued before a tab close — don't respawn cc
            boolean sent = false;
            String spawnError = null;
            Object dispatchOwner = null;
            com.chainlesschain.ide.ChatDraftStore.Prepared prepared = null;
            try {
                savedComposer.get(10, TimeUnit.SECONDS);
                dispatch.check();
                if (disposed) return;
                if (!conv.modeState.current(modeRevision)) throw new IOException("Approval mode changed; input was not dispatched");
                ensureSession();
                dispatch.check();
                AgentChatSession s = liveSession();
                String history = worklogSourceSent ? null : worklogSource;
                Object owner = sessionGeneration;
                dispatchOwner = owner;
                java.util.concurrent.CompletableFuture<Boolean> capability = receiptSupport;
                if (s == null || capability == null) throw new IOException("Agent startup was not confirmed");
                boolean supported = dispatch.awaitReady(capability, InputDispatch.INITIALIZATION_TIMEOUT_SECONDS, TimeUnit.SECONDS);
                if (disposed || owner != sessionGeneration || !conv.modeState.current(modeRevision))
                    throw new IOException("Agent changed before input preparation");
                prepared = drafts.prepare(text, imgs, history, !turnActive && !s.hasPendingTurns()).get(10, TimeUnit.SECONDS);
                dispatch.check();
                drafts.markUnknown(prepared.submission().id()).get(10, TimeUnit.SECONDS);
                dispatch.check();
                if (disposed || owner != sessionGeneration || !conv.modeState.current(modeRevision))
                    throw new IOException("Input saved; agent changed before delivery");
                Map<String, Object> event = AgentChatSession.userEvent(text, prepared.paths());
                if (supported) event.put("client_message_id", prepared.submission().id());
                if (userDeliverySupported) event.put("delivery", delivery);
                if (history != null) event.put("worklog_session_id", history);
                final String clientId = prepared.submission().id();
                final String sid = conv.sessionId;
                // Reserve the visible input before stdin can produce a fast ACK
                // or result. The blocking pipe write stays on the send worker.
                SwingUtilities.invokeAndWait(() -> {
                    if (disposed || owner != sessionGeneration || !conv.modeState.current(modeRevision)) return;
                    try { dispatch.check(); } catch (IOException cancelled) { return; }
                    String tag = imgs.isEmpty() ? "" : (text.isEmpty() ? "" : " ") + "[📷 " + imgs.size() + "]";
                    transcript.appendUser(text, tag, clientId, owner, sid);
                    this.history.liveChanged();
                });
                if (disposed || owner != sessionGeneration || !conv.modeState.current(modeRevision))
                    throw new IOException("Input saved; agent changed before delivery");
                sent = s.sendEvent(event, dispatch);
                dispatch.check();
                if (sent && history != null) worklogSourceSent = true;
            } catch (Exception ex) {
                if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
                Throwable cause = ex instanceof java.util.concurrent.ExecutionException && ex.getCause() != null
                        ? ex.getCause() : ex;
                spawnError = cause instanceof java.util.concurrent.TimeoutException
                        ? "Saving input did not finish in time; draft kept for editing"
                        : cause.getMessage() != null ? cause.getMessage() : cause.getClass().getSimpleName();
            } finally {
                if (prepared != null && !dispatch.dispatched()) {
                    try { drafts.rejectUndispatched(prepared.submission().id()).get(10, TimeUnit.SECONDS); }
                    catch (Exception error) {
                        if (error instanceof InterruptedException) Thread.currentThread().interrupt();
                        spawnError = "Input was not dispatched; saved status update failed: " + error.getMessage();
                    }
                }
                final boolean ok = sent;
                final String err = spawnError;
                final Object sentOwner = dispatchOwner;
                final com.chainlesschain.ide.ChatDraftStore.Prepared saved = prepared;
                SwingUtilities.invokeLater(() -> {
                    if (pendingInputDispatch == dispatch) pendingInputDispatch = null;
                    sendInFlight = false;
                    if (disposed) return;
                    if (saved != null && !dispatch.dispatched())
                        transcript.inputNotDispatched(saved.submission().id(), sentOwner);
                    drafts.finishSend(dispatch.dispatched() ? saved : null, draftRevision);
                    if (!conv.modeState.current(modeRevision)) {
                        append("⚠ Approval mode changed during delivery. Check Saved inputs and the conversation before resending.\n");
                    } else if (err != null) {
                        append("⚠ could not send message: " + err + "\n");
                    } else if (sentOwner != null && sentOwner != sessionGeneration) {
                        append("⚠ Agent session changed during delivery. Check Saved inputs and the conversation before resending.\n");
                    } else if (ok) {
                        AgentChatSession session = liveSession();
                        turnActive = session != null && session.hasPendingTurns();
                        refreshUserDeliveryControls();
                        if (!text.isEmpty()) lastSentPrompt = text; // for /retry
                        // Preserve the legacy turn FIFO; store snapshots remain
                        // owned by saved submissions until confirmed idle/discard.
                        sentImageBatches.addLast(new java.util.ArrayList<>());
                    } else if (dispatch.dispatched()) {
                        append("⚠ Input delivery is unconfirmed. Check Saved inputs and the conversation before resending.\n");
                    } else {
                        append("⚠ agent session is not running — press New to restart\n");
                    }
                    history.idle();
                });
            }
        });
    }

    /**
     * Panel slash commands (§5) + approval-mode / extended-thinking toggles (§6).
     * Mode/thinking are spawn-time flags, so changing one stops the live child;
     * the next message respawns with the new flag (resume id preserved).
     */
    private void handleSlash(String raw) {
        String[] parts = raw.trim().split("\\s+", 2);
        String submitted = parts[0].toLowerCase(java.util.Locale.ROOT);
        if ("/".equals(submitted)) {
            append("type / followed by a command, or choose one from the suggestions\n");
            return;
        }
        SlashCommands.Definition definition = SlashCommands.find(submitted);
        if (definition == null) {
            append("ℹ unknown command " + submitted + " — try /help\n");
            return;
        }
        String cmd = definition.name;
        String rawArgs = parts.length > 1 ? parts[1] : "";
        if (definition.route == SlashCommands.Route.SESSION) {
            runSessionSlashCommand(definition, rawArgs);
            return;
        }
        if (definition.route == SlashCommands.Route.CLI) {
            runCliCommand(definition, rawArgs);
            return;
        }
        if (definition.route == SlashCommands.Route.HELP) {
            append(SlashCommands.formatHelp() + "\n");
            return;
        }
        switch (cmd) {
            case "/new":
            case "/clear":
                if (containerActions != null) containerActions.newConversation();
                else append("ℹ /new unavailable\n");
                return;
            case "/goal":
                setGoal(parts.length > 1 ? parts[1] : "");
                return;
            case "/model":
                setSessionModel(rawArgs);
                return;
            case "/loop":
                setLoop(parts.length > 1 ? parts[1] : "");
                return;
            case "/stop": {
                stopCurrentInput();
                return;
            }
            case "/compact": {
                // Manual compaction (Claude-Code IDE parity): trim the live
                // history in the CLI child between turns. The CLI answers with
                // a `compaction` event rendered as "compacted: saved … tokens".
                // Same blocking-stdin-write hazard as /stop → pooled thread.
                AgentChatSession s = liveSession();
                if (s != null) {
                    ApplicationManager.getApplication().executeOnPooledThread(s::compact);
                    append("ℹ compacting…\n");
                } else append("ℹ no running agent to compact\n");
                return;
            }
            case "/auto":
                conv.mode = "acceptEdits";
                conv.explicitMode = true;
                restartForModeChange();
                BridgeStatusBarWidgetFactory.refresh(project);
                append("ℹ approval mode → auto (accept edits) — next message applies\n");
                return;
            case "/bypass":
                conv.mode = "bypassPermissions";
                conv.explicitMode = true;
                restartForModeChange();
                BridgeStatusBarWidgetFactory.refresh(project);
                append("ℹ approval mode → bypass (skip all approvals) — next message applies\n");
                return;
            case "/normal":
                conv.mode = "default";
                conv.explicitMode = true;
                restartForModeChange();
                BridgeStatusBarWidgetFactory.refresh(project);
                append("ℹ approval mode → normal — next message applies\n");
                return;
            case "/think":
                conv.thinking = "on";
                restartForModeChange();
                append("ℹ extended thinking → on (Anthropic) — next message applies\n");
                return;
            case "/ultrathink":
                conv.thinking = "ultra";
                restartForModeChange();
                append("ℹ extended thinking → max — next message applies\n");
                return;
            case "/think-off":
                conv.thinking = "off";
                restartForModeChange();
                append("ℹ extended thinking → off — next message applies\n");
                return;
            case "/mcp-tasks":
                runIntrospect("mcp-tasks");
                return;
            case "/agent-center":
                String centerPage = rawArgs.isBlank() ? "1" : rawArgs.trim();
                if (!centerPage.matches("[1-9][0-9]{0,5}")) append("Use /agent-center 1 to 999999.\n");
                else runIntrospect("agent-center", centerPage);
                return;
            case "/task-history":
                String historyPage = rawArgs.isBlank() ? "1" : rawArgs.trim();
                if (!historyPage.matches("[1-9][0-9]{0,5}")) append("Use /task-history 1 to 999999.\n");
                else runIntrospect("task-history", historyPage);
                return;
            case "/requests":
                String page = rawArgs.isBlank() ? "1" : rawArgs.trim();
                if (!page.matches("[1-9][0-9]{0,5}")) append("Use /requests 1 to 999999.\n");
                else runIntrospect("requests", page);
                return;
            case "/context":
                append("ℹ refreshing context…\n");
                refreshContextIndicator();
                return;
            case "/cost":
                runIntrospect("cost");
                return;
            case "/rewind":
                runRewind();
                return;
            case "/sessions":
                runSessions();
                return;
            case "/handoff":
                runHandoff();
                return;
            case "/review":
                append("ℹ Prompt-based working tree review. For a checked scope, use Tools → Review Git Snapshot.\n");
                input.setText(SlashCommands.reviewPrompt(rawArgs));
                sendCurrentInput();
                return;
            case "/retry":
                // Regenerate: re-send THIS tab's last successfully-sent prompt as
                // a fresh turn (mirrors the VS Code panel's /retry). Local sugar
                // — re-enter sendCurrentInput() with the remembered text.
                if (lastSentPrompt == null || lastSentPrompt.isEmpty()) {
                    append("ℹ nothing to retry yet — send a message first\n");
                    return;
                }
                input.setText(lastSentPrompt);
                sendCurrentInput();
                return;
            case "/expand":
                if (!transcript.toggleAllReasoning()) {
                    append("ℹ no reasoning blocks to expand yet\n");
                }
                return;
            case "/plan":
                sendPlanAction("enter");
                append("ℹ plan mode — write tools blocked until you approve\n");
                return;
            case "/approve":
                respondPlan("approve");
                return;
            case "/reject":
                respondPlan("reject");
                return;
            default:
                append("ℹ unknown command " + cmd + " — try /help\n");
        }
    }

    private void setSessionModel(String spec) {
        final String model;
        try { model = SessionModel.parse(spec); }
        catch (IllegalArgumentException error) { append(error.getMessage() + "\n"); return; }
        if (model == null) {
            append("Conversation model: " + (conv.modelOverride.isEmpty() ? "connection default" : conv.modelOverride)
                    + ". Use /model <model-id> or /model --default. Global provider, endpoint and credentials are retained.\n");
            return;
        }
        conv.modelOverride = model;
        if (sessionIdSink != null) sessionIdSink.onSessionId(conv.id, conv.sessionId);
        append("Conversation model → " + (model.isEmpty() ? "connection default" : model)
                + "; applies to the next idle input. Running work continues with its current model. Other conversations are unaffected.\n");
    }

    private void setGoal(String spec) {
        String value = spec == null ? "" : spec.trim();
        if (value.isEmpty()) {
            append("goal: " + (conv.goalCondition.isEmpty() ? "not set" : conv.goalCondition) + "\n");
            return;
        }
        if ("clear".equalsIgnoreCase(value) || "off".equalsIgnoreCase(value)
                || "none".equalsIgnoreCase(value)) {
            conv.goalCondition = "";
            restartForModeChange();
            append("goal cleared\n");
            return;
        }
        conv.goalCondition = value;
        restartForModeChange();
        append("goal set: " + value + " (applies on next message)\n");
    }

    private void setLoop(String spec) {
        String value = spec == null ? "" : spec.trim();
        if (value.isEmpty() || "stop".equalsIgnoreCase(value)
                || "clear".equalsIgnoreCase(value) || "off".equalsIgnoreCase(value)) {
            if (loopTask != null) loopTask.cancel(false);
            loopTask = null;
            append("loop stopped\n");
            return;
        }
        long intervalMs = 300_000L;
        String prompt = value;
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("^(\\d+(?:\\.\\d+)?)(s|m|h)\\s+(.+)$", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(value);
        if (m.matches()) {
            double n = Double.parseDouble(m.group(1));
            long unit = "h".equalsIgnoreCase(m.group(2)) ? 3_600_000L
                    : ("m".equalsIgnoreCase(m.group(2)) ? 60_000L : 1_000L);
            intervalMs = Math.max(1_000L, Math.min(86_400_000L, (long) (n * unit)));
            prompt = m.group(3).trim();
        }
        if (loopTask != null) loopTask.cancel(false);
        final String loopPrompt = prompt;
        final long delay = intervalMs;
        loopTask = com.intellij.util.concurrency.AppExecutorUtil
                .getAppScheduledExecutorService().scheduleWithFixedDelay(() ->
                        SwingUtilities.invokeLater(() -> {
                            if (!disposed) {
                                input.setText(loopPrompt);
                                sendCurrentInput();
                            }
                        }), 0, delay, TimeUnit.MILLISECONDS);
        append("loop started: every " + delay + "ms\n");
    }

    /**
     * Send a diagnostic command to the active agent process. Unlike a top-level
     * {@code cc status}, these eight routes report this exact tab's model,
     * permissions, tools, MCP servers, hooks, tasks and loaded memory.
     */
    private void runSessionSlashCommand(
            SlashCommands.Definition definition, String rawArgs) {
        final long modeRevision = conv.modeState.snapshot().revision();
        final String args = rawArgs == null ? "" : rawArgs.trim();
        if ("permissions".equals(definition.target)
                && ("grants".equalsIgnoreCase(args)
                    || "grants list".equalsIgnoreCase(args))) {
            requestApprovalGrants();
            return;
        }
        if (args.length() > 4096) {
            append(definition.name + ": arguments are too long\n");
            return;
        }
        try {
            sendExecutor.execute(() -> {
                if (disposed || !conv.modeState.current(modeRevision)) return;
                try {
                    ensureSession();
                    AgentChatSession session = liveSession();
                    java.util.Set<String> advertised = sessionSlashCommands;
                    if (advertised != null
                            && !advertised.contains(definition.target)) {
                        SwingUtilities.invokeLater(() -> append(
                                definition.name
                                + " is not supported by the installed cc CLI. "
                                + "Upgrade the CLI and retry.\n"));
                        return;
                    }
                    if (advertised == null) {
                        pendingSessionSlashCommands.add(definition.target);
                    }
                    Map<String, Object> event = SlashCommands.sessionEvent(
                            definition, args,
                            "slash-" + java.util.UUID.randomUUID());
                    boolean sent = session != null && session.sendEvent(event);
                    if (!sent) {
                        pendingSessionSlashCommands.remove(definition.target);
                        SwingUtilities.invokeLater(() -> append(
                                definition.name
                                + ": could not reach the agent session\n"));
                    }
                } catch (IOException error) {
                    final String message = error.getMessage();
                    SwingUtilities.invokeLater(() -> append(
                            definition.name
                            + ": could not start the agent session: "
                            + message + "\n"));
                }
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            append(definition.name + ": agent session is closed\n");
        }
    }

    private void requestApprovalGrants() {
        sendApprovalGrantCommand("list", "grants");
    }

    private void revokeApprovalGrant(String grantId) {
        sendApprovalGrantCommand("revoke", "revoke " + grantId);
    }

    /** Send a correlated control request to the live CLI-owned grant ledger. */
    private void sendApprovalGrantCommand(String action, String args) {
        final long modeRevision = conv.modeState.snapshot().revision();
        SlashCommands.Definition definition = SlashCommands.find("/permissions");
        if (definition == null) return;
        try {
            sendExecutor.execute(() -> {
                if (disposed || !conv.modeState.current(modeRevision)) return;
                String requestId = "grant-" + java.util.UUID.randomUUID();
                try {
                    ensureSession();
                    AgentChatSession session = liveSession();
                    java.util.Set<String> advertised = sessionSlashCommands;
                    if (advertised != null && !advertised.contains("permissions")) {
                        SwingUtilities.invokeLater(() -> append(
                                "Grant management requires a newer cc CLI. "
                                + "Upgrade the CLI and retry.\n"));
                        return;
                    }
                    if (advertised == null) pendingSessionSlashCommands.add("permissions");
                    pendingApprovalGrantCommands.put(
                            requestId, new ApprovalGrantCommand(action));
                    Map<String, Object> event = SlashCommands.sessionEvent(
                            definition, args, requestId);
                    boolean sent = session != null && session.sendEvent(event);
                    if (!sent) {
                        pendingApprovalGrantCommands.remove(requestId);
                        pendingSessionSlashCommands.remove("permissions");
                        SwingUtilities.invokeLater(() -> append(
                                "Grants: could not reach the agent session\n"));
                    }
                } catch (IOException error) {
                    pendingApprovalGrantCommands.remove(requestId);
                    final String message = error.getMessage();
                    SwingUtilities.invokeLater(() -> append(
                            "Grants: could not start the agent session: "
                            + message + "\n"));
                }
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            append("Grants: agent session is closed\n");
        }
    }

    private boolean handleApprovalGrantCommandEvent(Map<String, Object> event) {
        if (event == null
                || !AgentStreamEventType.SLASH_COMMAND_RESULT.getWireValue()
                        .equals(event.get("type"))) return false;
        Object rawId = event.get("request_id");
        if (!(rawId instanceof String)) return false;
        ApprovalGrantCommand command = pendingApprovalGrantCommands.remove(rawId);
        if (command == null) return false;
        SwingUtilities.invokeLater(() -> handleApprovalGrantCommandResult(command, event));
        return true;
    }

    private void handleApprovalGrantCommandResult(
            ApprovalGrantCommand command, Map<String, Object> event) {
        if (!Boolean.TRUE.equals(event.get("ok"))) {
            String message = "Approval grant command failed";
            Object error = event.get("error");
            if (error instanceof Map && ((Map<?, ?>) error).get("message") != null) {
                message = String.valueOf(((Map<?, ?>) error).get("message"));
            }
            if ("UNSUPPORTED_ARGUMENTS".equals(errorCode(error))) {
                message = "Grant review requires a newer cc CLI. Upgrade the CLI and retry.";
            }
            append("⚠ " + message + "\n");
            com.intellij.openapi.ui.Messages.showWarningDialog(
                    project, message, "Approval Grants");
            return;
        }
        try {
            ApprovalGrants.Projection projection = ApprovalGrants.parse(
                    String.valueOf(event.get("text")));
            if (!command.action.equals(projection.action)) {
                throw new IllegalArgumentException("grant action correlation mismatch");
            }
            if (projection.revoked != null) {
                append("ℹ revoked " + projection.revoked.lifetime
                        + " grant for " + projection.revoked.capability + "\n");
            }
            showApprovalGrantManager(projection.grants);
        } catch (RuntimeException error) {
            append("⚠ the CLI returned an invalid approval grant projection\n");
            com.intellij.openapi.ui.Messages.showErrorDialog(
                    project,
                    "The live CLI returned an invalid approval grant projection. "
                            + "No local grant state was changed.",
                    "Approval Grants");
        }
    }

    private static String errorCode(Object error) {
        if (!(error instanceof Map) || ((Map<?, ?>) error).get("code") == null) return "";
        return String.valueOf(((Map<?, ?>) error).get("code"));
    }

    private void showApprovalGrantManager(List<ApprovalGrants.Grant> grants) {
        if (grants.isEmpty()) {
            com.intellij.openapi.ui.Messages.showInfoMessage(
                    project,
                    "No reusable approval grants are active in this agent session.",
                    "Approval Grants");
            return;
        }

        javax.swing.JList<ApprovalGrants.Grant> list = new javax.swing.JList<>(
                grants.toArray(new ApprovalGrants.Grant[0]));
        list.setSelectionMode(javax.swing.ListSelectionModel.SINGLE_SELECTION);
        list.setSelectedIndex(0);
        JTextArea details = new JTextArea();
        details.setEditable(false);
        details.setLineWrap(true);
        details.setWrapStyleWord(true);
        details.setRows(8);
        Runnable refreshDetails = () -> {
            ApprovalGrants.Grant grant = list.getSelectedValue();
            details.setText(grant == null ? "" : approvalGrantDetails(grant));
            details.setCaretPosition(0);
        };
        list.addListSelectionListener(event -> refreshDetails.run());
        refreshDetails.run();

        JPanel panel = new JPanel(new BorderLayout(4, 4));
        panel.add(new JLabel(
                "Select an exact turn/session permission to inspect and revoke."),
                BorderLayout.NORTH);
        JScrollPane listScroll = new JScrollPane(list);
        listScroll.setPreferredSize(new java.awt.Dimension(680, 150));
        panel.add(listScroll, BorderLayout.CENTER);
        panel.add(new JScrollPane(details), BorderLayout.SOUTH);

        com.intellij.openapi.ui.DialogBuilder builder =
                new com.intellij.openapi.ui.DialogBuilder(project);
        builder.setTitle("Approval Grants");
        builder.setCenterPanel(panel);
        builder.addOkAction().setText("Revoke Selected");
        builder.addCancelAction().setText("Close");
        if (builder.show() != com.intellij.openapi.ui.DialogWrapper.OK_EXIT_CODE) return;
        ApprovalGrants.Grant selected = list.getSelectedValue();
        if (selected == null) return;
        int confirmed = com.intellij.openapi.ui.Messages.showYesNoDialog(
                project,
                "Revoke this exact " + selected.lifetime + " grant?\n\n"
                        + approvalGrantDetails(selected),
                "Revoke Approval Grant", null);
        if (confirmed == com.intellij.openapi.ui.Messages.YES) {
            revokeApprovalGrant(selected.grantId);
        }
    }

    private static String approvalGrantDetails(ApprovalGrants.Grant grant) {
        StringBuilder text = new StringBuilder();
        text.append("Lifetime: ").append(grant.lifetimeLabel())
                .append("\nCapability: ").append(grant.capability)
                .append("\nExact scope: ").append(grant.scope)
                .append("\nGranted: ").append(grant.grantedAt);
        if (grant.expiresAt != null) text.append("\nExpires: ").append(grant.expiresAt);
        if (grant.turnId != null) text.append("\nTurn: ").append(grant.turnId);
        return text.toString();
    }

    /** Run one of the three VS Code-parity top-level CLI routes off the EDT. */
    private void runCliCommand(
            SlashCommands.Definition definition, String rawArgs) {
        if (rawArgs != null && rawArgs.length() > 8192) {
            append(definition.name + ": arguments are too long\n");
            return;
        }
        final List<String> parsed;
        try {
            parsed = SlashCommands.splitArguments(rawArgs);
        } catch (IllegalArgumentException error) {
            append(definition.name + ": " + error.getMessage() + "\n");
            return;
        }
        if (parsed.size() > 64) {
            append(definition.name + ": too many arguments\n");
            return;
        }
        String validationError =
                SlashCommands.validateCliArguments(definition.target, parsed);
        if (validationError != null) {
            append(validationError + "\n");
            return;
        }
        final List<String> argv = new ArrayList<>();
        argv.add(definition.target);
        argv.addAll(parsed);
        final File cwd = project.getBasePath() != null ? new File(project.getBasePath()) : null;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            String out = AgentChatSession.runCapture(argv, cwd, 30000);
            SwingUtilities.invokeLater(() -> append(
                    out == null || out.trim().isEmpty()
                            ? definition.name + ": (no output)\n"
                            : out.trim() + "\n"));
        });
    }

    /** Best-effort {@code cc <kind> <id> --json} → append a short line off the EDT. */
    private void runIntrospect(String kind) {
        runIntrospect(kind, null);
    }

    private void runIntrospect(String kind, String page) {
        final String sid = conv.sessionId;
        if (sid == null || sid.isEmpty()) {
            append("ℹ /" + kind + " needs an active session (send a message first)\n");
            return;
        }
        final File cwd = project.getBasePath() != null ? new File(project.getBasePath()) : null;
        final Object generation = sessionGeneration;
        final String[] llm = sessionLlm;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            List<String> args = kind.equals("mcp-tasks") ? List.of("mcp", "tasks", "list", "--session", sid, "--summary")
                    : page == null ? IntrospectArgs.build(kind, sid, llm[1], llm[0], true)
                    : List.of("context", sid, kind.equals("agent-center") ? "--agent-center" : kind.equals("task-history") ? "--task-page" : "--request-page", page);
            String out = AgentChatSession.runCapture(args, cwd, 8000);
            SwingUtilities.invokeLater(() -> {
                if (disposed || sessionGeneration != generation || !sid.equals(conv.sessionId)) return;
                if (!sid.equals(statusSession)) {
                    statusSync.clear();
                    statusSession = sid;
                }
                boolean status = kind.equals("agent-center") || kind.equals("task-history") || kind.equals("mcp-tasks");
                if (out == null || out.trim().isEmpty()) {
                    Instant last = statusSync.get(kind);
                    append("ℹ /" + kind + " unavailable" + (status
                            ? " · last successful local read " + (last == null ? "unknown" : last) : "") + "\n");
                    return;
                }
                if (status) statusSync.put(kind, Instant.now());
                append("ℹ " + kind + ": " + (!status && page == null ? out.trim().replace('\n', ' ') : out.trim()) + "\n");
            });
        });
    }

    /**
     * {@code /rewind} — list this session's auto-checkpoints (the agent snapshots
     * the work tree before each mutating tool, cc >= 0.162.70), let the user pick
     * one, and {@code cc checkpoint restore} it (current state is auto-snapshotted
     * first). Scoped to this conversation's session id, mirroring the VS Code
     * panel's _rewind. CLI captures run off the EDT; choosers/appends on it.
     */
    private void runRewind() {
        final String sid = conv.sessionId;
        if (sid == null || sid.isEmpty()) {
            append("ℹ /rewind: send a message first — no session yet.\n");
            return;
        }
        if (sendInFlight || turnActive) {
            append("ℹ /rewind: stop the active turn before opening the checkpoint timeline.\n");
            return;
        }
        final File cwd = project.getBasePath() != null ? new File(project.getBasePath()) : null;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            String projected = AgentChatSession.runCapture(
                    RewindCommands.buildTimelineArgs(sid), cwd, 30000);
            final RewindCommands.TimelineProjection timeline =
                    RewindCommands.parseTimelineProjection(projected);
            if (timeline != null) {
                SwingUtilities.invokeLater(() -> showCheckpointTimeline(sid, timeline, cwd));
                return;
            }
            // Compatibility fallback for older installed CLIs.
            String out = AgentChatSession.runCapture(RewindCommands.buildListArgs(sid), cwd, 30000);
            final List<RewindCommands.Checkpoint> list = RewindCommands.parseCheckpointList(out);
            SwingUtilities.invokeLater(() -> {
                if (list.isEmpty()) {
                    append("ℹ /rewind: no checkpoints for this session yet — they're "
                            + "created automatically before file edits (needs cc >= 0.162.70).\n");
                    return;
                }
                java.util.List<String> labels = new java.util.ArrayList<>();
                for (RewindCommands.Checkpoint c : list) labels.add(RewindCommands.itemLabel(c));
                JBPopupFactory.getInstance()
                        .createPopupChooserBuilder(labels)
                        .setTitle("Rewind to which checkpoint? (a diff preview opens before you confirm)")
                        .setItemChosenCallback(label -> {
                            int idx = labels.indexOf(label);
                            if (idx < 0) return;
                            final RewindCommands.Checkpoint chosen = list.get(idx);
                            previewThenRestore(sid, chosen, cwd);
                        })
                        .createPopup()
                        .showCenteredInCurrentWindow(project);
            });
        });
    }

    /** Two-stage native chooser: canonical turn projection, then CLI-enabled action. */
    private void showCheckpointTimeline(String sid,
            RewindCommands.TimelineProjection timeline, File cwd) {
        if (!isRewindCurrent(sid)) return;
        if (timeline.entries.isEmpty()) {
            append("ℹ /rewind: this session has no persisted timeline entries yet.\n");
            return;
        }
        java.util.List<String> labels = new java.util.ArrayList<>();
        for (RewindCommands.TimelineEntry entry : timeline.entries) {
            labels.add(RewindCommands.timelineEntryLabel(entry));
        }
        Object trace = new Object();
        showRewindChooser(JBPopupFactory.getInstance()
                .createPopupChooserBuilder(labels)
                .setTitle("Checkpoint timeline — choose a turn")
                .setItemChosenCallback(label -> {
                    int index = labels.indexOf(label);
                    recordRewindPopup(Stage.POPUP_CHOSEN, trace, "timeline", sid,
                            index, labels.size(), null, null);
                    UiEventDiagnostics.observeFailure(Stage.POPUP_CALLBACK_FAILED,
                            Map.of("type", "checkpoint-timeline", "kind", "timeline"), trace, sid,
                            () -> {
                                if (index < 0) return;
                                // The platform may run this callback while disposing the
                                // first popup, even through doWhenFocusSettlesDown.
                                // Create the next native window after that dispatch ends.
                                SwingUtilities.invokeLater(() -> UiEventDiagnostics.observeFailure(
                                        Stage.POPUP_CALLBACK_FAILED,
                                        Map.of("type", "checkpoint-timeline", "kind", "timeline"), trace, sid,
                                        () -> {
                                            recordRewindPopup(Stage.POPUP_HANDOFF_ENTERED, trace,
                                                    "timeline", sid, index, labels.size(), null, null);
                                            if (!isRewindCurrent(sid)) {
                                                recordRewindPopup(Stage.POPUP_STALE, trace,
                                                        "timeline", sid, index, labels.size(), null, null);
                                                return;
                                            }
                                            showTimelineActions(sid, timeline.entries.get(index), cwd);
                                        }));
                                recordRewindPopup(Stage.POPUP_HANDOFF_SCHEDULED, trace,
                                        "timeline", sid, index, labels.size(), null, null);
                            });
                }), trace, "timeline", sid, labels);
    }

    private void showTimelineActions(String sid,
            RewindCommands.TimelineEntry entry, File cwd) {
        if (!isRewindCurrent(sid)) return;
        java.util.List<String> labels = new java.util.ArrayList<>();
        java.util.List<String> actions = new java.util.ArrayList<>();
        for (String action : entry.enabledActions) {
            if (entry.actionSubmission(action) == null) continue;
            actions.add(action);
            labels.add(RewindCommands.timelineActionLabel(action));
        }
        if (labels.isEmpty()) {
            append("ℹ /rewind: no CLI-enabled actions for " + entry.turnId + ".\n");
            return;
        }
        Object trace = new Object();
        showRewindChooser(JBPopupFactory.getInstance()
                .createPopupChooserBuilder(labels)
                .setTitle("Action at " + entry.turnId)
                .setItemChosenCallback(label -> {
                    int index = labels.indexOf(label);
                    recordRewindPopup(Stage.POPUP_CHOSEN, trace, "actions", sid,
                            index, labels.size(), null, null);
                    UiEventDiagnostics.observeFailure(Stage.POPUP_CALLBACK_FAILED,
                            Map.of("type", "checkpoint-timeline", "kind", "actions"), trace, sid,
                            () -> {
                                if (index < 0) return;
                                if (!isRewindCurrent(sid)) {
                                    recordRewindPopup(Stage.POPUP_STALE, trace, "actions", sid,
                                            index, labels.size(), null, null);
                                    return;
                                }
                                String action = actions.get(index);
                                Map<String, Object> submission = entry.actionSubmission(action);
                                previewTimelineAction(sid, entry, action, submission, cwd);
                            });
                }), trace, "actions", sid, labels);
    }

    private boolean isRewindCurrent(String sid) {
        return !disposed && !project.isDisposed() && sid.equals(conv.sessionId)
                && !sendInFlight && !turnActive;
    }

    /** Anchor to the visible conversation; lifecycle observations remain opt-in. */
    private void showRewindChooser(IPopupChooserBuilder<String> builder, Object trace,
            String kind, String sid, List<String> labels) {
        PopupFocusHandoff.schedule(SwingUtilities::invokeLater,
                continuation -> com.intellij.openapi.wm.IdeFocusManager.getInstance(project)
                        .doWhenFocusSettlesDown(continuation),
                () -> isRewindCurrent(sid) && root.isShowing(),
                () -> UiEventDiagnostics.observeFailure(Stage.POPUP_CALLBACK_FAILED,
                        Map.of("type", "checkpoint-timeline", "kind", kind), trace, sid,
                        () -> showFocusedRewindChooser(builder, trace, kind, sid, labels)),
                () -> recordRewindPopup(Stage.POPUP_STALE, trace, kind, sid,
                        -1, labels.size(), null, null));
    }

    private void showFocusedRewindChooser(IPopupChooserBuilder<String> builder, Object trace,
            String kind, String sid, List<String> labels) {
        if (!isRewindCurrent(sid) || !root.isShowing()) {
            recordRewindPopup(Stage.POPUP_STALE, trace, kind, sid,
                    -1, labels.size(), null, null);
            return;
        }
        boolean observing = !System.getProperty(UiEventDiagnostics.PROPERTY, "").isBlank();
        int[] selectedIndex = {-1};
        if (observing) builder.setItemSelectedCallback(label -> {
            selectedIndex[0] = labels.indexOf(label);
            recordRewindPopup(Stage.POPUP_SELECTED, trace, kind, sid,
                    selectedIndex[0], labels.size(), null, null);
        });
        JBPopup popup = builder.createPopup();
        if (observing) popup.addListener(new JBPopupListener() {
            @Override public void beforeShown(LightweightWindowEvent event) {
                recordRewindPopup(Stage.POPUP_BEFORE_SHOWN, trace, kind, sid,
                        selectedIndex[0], labels.size(), popup, null);
            }
            @Override public void onClosed(LightweightWindowEvent event) {
                recordRewindPopup(Stage.POPUP_CLOSED, trace, kind, sid,
                        selectedIndex[0], labels.size(), popup, event.isOk());
            }
        });
        recordRewindPopup(Stage.POPUP_CREATED, trace, kind, sid,
                selectedIndex[0], labels.size(), popup, null);
        popup.showInCenterOf(root);
        recordRewindPopup(Stage.POPUP_SHOW_RETURNED, trace, kind, sid,
                selectedIndex[0], labels.size(), popup, null);
    }

    private void recordRewindPopup(Stage stage, Object trace, String kind, String sid,
            int selectedIndex, int itemCount, JBPopup popup, Boolean closedOk) {
        if (System.getProperty(UiEventDiagnostics.PROPERTY, "").isBlank()) return;
        try {
            Map<String, Object> event = new LinkedHashMap<>();
            event.put("type", "checkpoint-timeline");
            event.put("kind", kind);
            event.put("selectedIndex", selectedIndex);
            event.put("itemCount", itemCount);
            event.put("anchorShowing", root.isShowing());
            if (popup != null) {
                event.put("popupVisible", popup.isVisible());
                event.put("popupDisposed", popup.isDisposed());
            }
            if (closedOk != null) event.put("closedOk", closedOk);
            java.awt.KeyboardFocusManager focus = java.awt.KeyboardFocusManager.getCurrentKeyboardFocusManager();
            if (focus.getFocusOwner() != null)
                event.put("focusClass", focus.getFocusOwner().getClass().getName().replace('$', '.'));
            if (focus.getFocusedWindow() != null) {
                event.put("focusWindowClass", focus.getFocusedWindow().getClass().getName().replace('$', '.'));
                event.put("focusWindowShowing", focus.getFocusedWindow().isShowing());
            }
            UiEventDiagnostics.record(stage, event, trace, sid, null);
        } catch (RuntimeException failureToObserve) {
            System.err.println(UiEventDiagnostics.FAILURE_MARKER + " stage=" + stage.name()
                    + " failureClass=" + failureToObserve.getClass().getName());
        }
    }

    private void previewTimelineAction(String sid,
            RewindCommands.TimelineEntry entry, String action,
            Map<String, Object> submission, File cwd) {
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            String raw = AgentChatSession.runCapture(
                    RewindCommands.buildTimelineActionArgs(
                            submission, true, false), cwd, 30000);
            final Map<String, Object> preview =
                    RewindCommands.parseTimelineActionResult(raw);
            SwingUtilities.invokeLater(() -> {
                if (preview == null || preview.get("ok") != Boolean.TRUE) {
                    append("⚠ /rewind preview failed: "
                            + timelineFailure(preview, raw) + "\n");
                    return;
                }
                String body = RewindCommands.formatTimelinePreview(preview);
                if (!confirmTimelineAction(
                        RewindCommands.timelineActionLabel(action), body)) {
                    append("ℹ /rewind: cancelled — no changes made\n");
                    return;
                }
                if (!sid.equals(conv.sessionId) || sendInFlight || turnActive) {
                    append("⚠ /rewind: timeline became stale in the panel; reopen it.\n");
                    return;
                }
                Object confirmationObject = preview.get("confirmationSubmission");
                if (!(confirmationObject instanceof Map)) {
                    append("⚠ /rewind preview failed: missing confirmation envelope\n");
                    return;
                }
                @SuppressWarnings("unchecked")
                final Map<String, Object> confirmation =
                        (Map<String, Object>) confirmationObject;
                restartForModeChange();
                final long modeRevision = conv.modeState.snapshot().revision();
                interruptRequested = null;
                sendExecutor.execute(() -> {
                    if (disposed || !conv.modeState.current(modeRevision) || liveSession() != null) {
                        SwingUtilities.invokeLater(() -> { if (!disposed) append("⚠ /rewind blocked: the prior agent exit is unconfirmed or the request changed\n"); });
                        return;
                    }
                    String executedRaw = AgentChatSession.runCapture(
                            RewindCommands.buildTimelineActionArgs(
                                    confirmation, false, true), cwd, 60000);
                    final Map<String, Object> executed =
                            RewindCommands.parseTimelineActionResult(executedRaw);
                    SwingUtilities.invokeLater(() -> {
                        if (!disposed && conv.modeState.current(modeRevision) && sid.equals(conv.sessionId))
                            finishTimelineAction(sid, entry, action, executed, executedRaw);
                    });
                });
            });
        });
    }

    @SuppressWarnings("unchecked")
    private void finishTimelineAction(String sid, RewindCommands.TimelineEntry entry,
            String action, Map<String, Object> executed, String raw) {
        if (executed == null || executed.get("ok") != Boolean.TRUE) {
            append("⚠ /rewind failed: " + timelineFailure(executed, raw) + "\n");
            return;
        }
        String branchId = null;
        Object resultObject = executed.get("result");
        if (resultObject instanceof Map) {
            Object branchObject = ((Map<String, Object>) resultObject).get("branch");
            if (branchObject instanceof Map) {
                Object value = ((Map<String, Object>) branchObject).get("branchSessionId");
                if (value instanceof String && !((String) value).isEmpty()) {
                    branchId = (String) value;
                }
            }
        }
        boolean changesConversation = "restore-conversation".equals(action)
                || "restore-both".equals(action)
                || "summary-from".equals(action)
                || "summary-to".equals(action);
        if (branchId != null) {
            conv.sessionId = branchId;
            if (sessionIdSink != null) sessionIdSink.onSessionId(conv.id, branchId);
            history.reset(true);
            indexConversation("stopped");
        } else if (changesConversation) {
            conv.sessionId = sid;
            history.reset(true);
            indexConversation("stopped");
        }
        append("✓ " + RewindCommands.timelineActionLabel(action)
                + " completed at " + entry.turnId
                + (branchId != null ? " — branch " + branchId + " is ready" : "")
                + "\n");
        if (branchId != null || changesConversation) history.onSelected();
    }

    private String timelineFailure(Map<String, Object> result, String raw) {
        if (result != null && result.get("code") != null) {
            return String.valueOf(result.get("code"));
        }
        String value = raw == null ? "" : raw.trim();
        return value.isEmpty() ? "unsupported response" : value;
    }

    /** Read-only preview with an explicit confirmation button. */
    private boolean confirmTimelineAction(String actionLabel, String preview) {
        JPanel panel = new JPanel(new BorderLayout(0, 6));
        panel.add(new JLabel("<html><b>" + escapeHtml(actionLabel)
                + "</b><br>The CLI will re-check the projection revision before writing.</html>"),
                BorderLayout.NORTH);
        JTextArea area = new JTextArea(preview == null || preview.isEmpty()
                ? "(no preview details available)" : preview);
        area.setEditable(false);
        area.setFont(new java.awt.Font(java.awt.Font.MONOSPACED, java.awt.Font.PLAIN,
                area.getFont().getSize()));
        area.setCaretPosition(0);
        JScrollPane scroll = new JScrollPane(area);
        scroll.setPreferredSize(new java.awt.Dimension(680, 420));
        panel.add(scroll, BorderLayout.CENTER);
        com.intellij.openapi.ui.DialogBuilder builder =
                new com.intellij.openapi.ui.DialogBuilder(project);
        builder.setTitle("Checkpoint timeline preview");
        builder.setCenterPanel(panel);
        builder.addOkAction().setText("Confirm action");
        builder.addCancelAction();
        return builder.show() == com.intellij.openapi.ui.DialogWrapper.OK_EXIT_CODE;
    }

    /**
     * Preview a checkpoint's diff, then confirm before restoring (VS Code
     * _rewind parity — the old flow restored on pick with no way to see what
     * would change). {@code cc checkpoint show --diff} runs off the EDT; the
     * preview + confirm dialog is shown on it. Cancel = no write. If the diff
     * is unavailable (copy engine / error), the confirm still gates the write.
     */
    private void previewThenRestore(String sid, RewindCommands.Checkpoint chosen, File cwd) {
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            String shown = AgentChatSession.runCapture(
                    RewindCommands.buildShowDiffArgs(sid, chosen.id), cwd, 30000);
            final String preview = RewindCommands.formatDiffPreview(shown);
            SwingUtilities.invokeLater(() -> {
                boolean confirmed = confirmRestore(chosen.id, preview);
                if (!confirmed) {
                    append("ℹ /rewind: cancelled — nothing restored\n");
                    return;
                }
                ApplicationManager.getApplication().executeOnPooledThread(() -> {
                    String restored = AgentChatSession.runCapture(
                            RewindCommands.buildRestoreArgs(sid, chosen.id), cwd, 60000);
                    final boolean ok = RewindCommands.restoreOk(restored);
                    final Integer n = RewindCommands.restoredCount(restored);
                    final String raw = restored == null ? "" : restored.trim();
                    SwingUtilities.invokeLater(() -> append(ok
                            ? "↩ rewound to " + chosen.id
                              + (n != null ? " — " + n + " file(s) restored" : "") + "\n"
                            : "✗ /rewind failed: "
                              + (raw.isEmpty() ? "no output" : raw) + "\n"));
                });
            });
        });
    }

    /** Modal preview + confirm dialog. Returns true only when the user clicks
     *  Restore. A non-empty diff is shown read-only (monospace); an empty diff
     *  states "no textual diff" but still lets the user confirm. */
    private boolean confirmRestore(String checkpointId, String preview) {
        JPanel panel = new JPanel(new BorderLayout(0, 6));
        panel.add(new JLabel("<html>Restore the work tree to <b>" + escapeHtml(checkpointId)
                + "</b>?<br>Your current state is snapshotted first, so this is undoable.</html>"),
                BorderLayout.NORTH);
        JTextArea area = new JTextArea(preview == null || preview.isEmpty()
                ? "(no textual diff available for this checkpoint)" : preview);
        area.setEditable(false);
        area.setFont(new java.awt.Font(java.awt.Font.MONOSPACED, java.awt.Font.PLAIN,
                area.getFont().getSize()));
        area.setCaretPosition(0);
        JScrollPane scroll = new JScrollPane(area);
        scroll.setPreferredSize(new java.awt.Dimension(680, 420));
        panel.add(scroll, BorderLayout.CENTER);

        com.intellij.openapi.ui.DialogBuilder b = new com.intellij.openapi.ui.DialogBuilder(project);
        b.setTitle("Restore preview — " + checkpointId);
        b.setCenterPanel(panel);
        b.addOkAction().setText("Restore"); // default OK action closes with OK_EXIT_CODE
        b.addCancelAction();
        return b.show() == com.intellij.openapi.ui.DialogWrapper.OK_EXIT_CODE;
    }

    /**
     * {@code /sessions} — pick a saved session ({@code cc session list --json}
     * merged with the shared IDE index), then choose resume / rename / delete
     * (mirrors the VS Code panel's two-step _pickSession). Resume stops the
     * live child; the next message respawns with {@code --resume <picked>}.
     */
    private void runSessions() {
        final File cwd = project.getBasePath() != null ? new File(project.getBasePath()) : null;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            String out = AgentChatSession.runCapture(SessionList.buildListArgs(30), cwd, 30000);
            final List<SessionList.SessionItem> list = SessionList.mergeSessionItems(
                    SessionList.parseSessionList(out),
                    IdeSessionIndex.sessionItems(IdeSessionIndex.defaultFile()));
            SwingUtilities.invokeLater(() -> {
                if (list.isEmpty()) {
                    append("ℹ no saved sessions found\n");
                    return;
                }
                java.util.List<String> labels = new java.util.ArrayList<>();
                for (SessionList.SessionItem s : list) labels.add(SessionList.itemLabel(s));
                JBPopupFactory.getInstance()
                        .createPopupChooserBuilder(labels)
                        .setTitle("Pick a session to resume, rename or delete")
                        .setItemChosenCallback(label -> {
                            int idx = labels.indexOf(label);
                            if (idx < 0) return;
                            showSessionActions(list.get(idx), cwd);
                        })
                        .createPopup()
                        .showCenteredInCurrentWindow(project);
            });
        });
    }

    /** Second step of {@code /sessions}: act on the chosen session. */
    private void showSessionActions(SessionList.SessionItem chosen, File cwd) {
        final String RESUME = "Resume in this tab";
        final String RENAME = "Rename…";
        final String DELETE = "Delete…";
        JBPopupFactory.getInstance()
                .createPopupChooserBuilder(java.util.Arrays.asList(RESUME, RENAME, DELETE))
                .setTitle(chosen.id)
                .setItemChosenCallback(action -> {
                    if (RESUME.equals(action)) {
                        restartForModeChange(); // stop the live child; next message respawns
                        conv.sessionId = chosen.id;
                        history.reset(true);
                        if (sessionIdSink != null) sessionIdSink.onSessionId(conv.id, chosen.id);
                        indexConversation("stopped");
                        append("ℹ will resume " + chosen.id
                                + " — send a message to continue it\n");
                        history.onSelected();
                    } else if (RENAME.equals(action)) {
                        renameSession(chosen);
                    } else if (DELETE.equals(action)) {
                        deleteSession(chosen, cwd);
                    }
                })
                .createPopup()
                .showCenteredInCurrentWindow(project);
    }

    /**
     * Rename a picked session. The title lives in the shared IDE index as an
     * overlay — the picker merge prefers it, so this also "renames" sessions
     * that only exist in the CLI store (which has no rename command).
     */
    private void renameSession(SessionList.SessionItem chosen) {
        String raw = com.intellij.openapi.ui.Messages.showInputDialog(
                project, "New title for " + chosen.id, "Rename Session", null,
                chosen.title, null);
        final String title = raw == null ? "" : raw.trim();
        if (title.isEmpty()) return;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            final boolean ok = IdeSessionIndex.renameDefault(chosen.id, title);
            SwingUtilities.invokeLater(() -> append(ok
                    ? "ℹ renamed " + chosen.id + " → \"" + title + "\"\n"
                    : "⚠ rename failed for " + chosen.id + "\n"));
        });
    }

    /**
     * Delete a picked session: {@code cc session delete --force} removes the
     * CLI transcript, and the shared IDE index entry is pruned so the other
     * IDE's picker stops offering it. A tab pointing at the id loses its
     * resume id (otherwise the next message would --resume a deleted session).
     */
    private void deleteSession(SessionList.SessionItem chosen, File cwd) {
        int r = com.intellij.openapi.ui.Messages.showYesNoDialog(project,
                "Delete session " + chosen.id
                        + "? Its saved transcript is removed. This cannot be undone.",
                "Delete Session", null);
        if (r != com.intellij.openapi.ui.Messages.YES) return;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            String out = AgentChatSession.runCapture(
                    SessionList.buildDeleteArgs(chosen.id), cwd, 30000);
            final boolean cliDeleted = out != null && !out.isEmpty();
            final boolean indexDeleted = IdeSessionIndex.removeDefault(chosen.id);
            SwingUtilities.invokeLater(() -> {
                if (chosen.id.equals(conv.sessionId)) {
                    conv.sessionId = null;
                    history.reset(false);
                    if (sessionIdSink != null) sessionIdSink.onSessionId(conv.id, null);
                }
                append(cliDeleted || indexDeleted
                        ? "ℹ deleted session " + chosen.id + "\n"
                        : "⚠ could not delete " + chosen.id
                                + " (not found in CLI store or IDE index)\n");
            });
        });
    }

    /**
     * {@code /handoff} — hand this tab's conversation off to a DETACHED
     * background agent ({@code cc agent --bg --resume <id>}), so it keeps
     * running without the IDE and can be continued from the web panel's
     * Background Agents view (browser/phone), {@code cc attach <id>}, or the
     * Background Agents dialog. The live panel child is stopped first — the
     * background worker becomes the session's single writer.
     */
    private void runHandoff() {
        if (conv.sessionId == null || conv.sessionId.isEmpty()) {
            append("ℹ nothing to hand off yet — send a message first\n");
            return;
        }
        String raw = com.intellij.openapi.ui.Messages.showInputDialog(
                project, "Task for the background agent to continue with",
                "Hand Off Session", null, "Continue the current task.", null);
        final String prompt = raw == null ? "" : raw.trim();
        if (prompt.isEmpty()) return;
        restartForModeChange(); // queues the live child's stop on sendExecutor
        final long modeRevision = conv.modeState.snapshot().revision();
        final String sid = conv.sessionId;
        final File cwd = project.getBasePath() != null
                ? new File(project.getBasePath()) : null;
        append("ℹ handing off to a background agent…\n");
        // Queue the bg spawn on the SAME single-threaded sendExecutor, AFTER the
        // stop restartForModeChange just enqueued — otherwise the general pool
        // could launch `cc agent --bg --resume <sid>` while the panel child is
        // still alive, giving one session two writers.
        try {
            sendExecutor.execute(() -> {
                if (disposed || !conv.modeState.current(modeRevision) || liveSession() != null || "failed".equals(conv.modeState.snapshot().status())) {
                    SwingUtilities.invokeLater(() -> { if (!disposed) append("⚠ Handoff blocked: previous agent exit is unconfirmed\n"); });
                    return;
                }
                String out = AgentChatSession.runCapture(
                        RemoteHandoff.buildHandoffArgs(sid, prompt), cwd, 60000);
                final Map<String, Object> state = RemoteHandoff.parseBackgroundState(out);
                SwingUtilities.invokeLater(() -> {
                    if (state == null) {
                        append("⚠ handoff failed — the background launcher returned no state"
                                + " (is `cc` current?)\n");
                        return;
                    }
                    indexConversation("running"); // the session runs on — detached
                    append("ℹ " + RemoteHandoff.formatHandoffNote(state) + "\n");
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            // executor already shut down (dispose in progress) — nothing to hand off
        }
    }

    /**
     * Restart the child so the next message respawns with the current
     * mode/thinking (§6). The teardown runs on the single-threaded
     * {@link #sendExecutor}, NOT inline on the EDT: that serializes it with
     * ensureSession, so a mode change fired while a send is spawning can't be
     * lost (the spawn completes, then this stops it → the next message respawns
     * with the new mode). The caller has already updated conv.mode/thinking on
     * the EDT before invoking this, so the next spawn reads the new values.
     */
    void restartForModeChange() {
        InputDispatch pending = pendingInputDispatch;
        if (pending != null) pending.cancel();
        history.liveChanged();
        java.util.concurrent.CompletableFuture<Boolean> pendingCapabilities = receiptSupport;
        if (pendingCapabilities != null) pendingCapabilities.completeExceptionally(new IOException("Agent mode changed"));
        if (modeAcknowledgementTimer != null) modeAcknowledgementTimer.stop();
        final long revision = conv.modeState.request(conv.mode);
        sessionGeneration = null;
        questions.detach("Agent settings changed; saved answers require review");
        // Initiate termination outside the send queue: a blocked stdin writer
        // must not prevent the independent stop worker from killing the child.
        AgentChatSession prior = liveSession();
        if (prior != null) prior.stopAndWait();
        refreshModeStatus();
        invalidateApprovalCards();
        conv.turnState = new ChatEvents.TurnState();
        sessionSlashCommands = null;
        pendingSessionSlashCommands.clear();
        pendingApprovalGrantCommands.clear();
        indexConversation("stopped");
        try {
            sendExecutor.execute(() -> {
                if (!conv.modeState.current(revision)) return;
                try { stopCurrentSession(revision); }
                catch (IOException error) {
                    SwingUtilities.invokeLater(() -> { if (!disposed) append("⚠ " + error.getMessage() + "\n"); });
                }
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            // executor already shut down (dispose in progress) — nothing to stop
        }
    }

    private void refreshModeStatus() {
        SwingUtilities.invokeLater(() -> {
            if (disposed) return;
            com.chainlesschain.ide.PermissionModeState.Snapshot state = conv.modeState.snapshot();
            modeLabel.setText(" " + com.chainlesschain.ide.StatusBarText.modeStateLine(state));
            modeLabel.setToolTipText(state.reason());
            BridgeStatusBarWidgetFactory.refresh(project);
        });
    }

    /** Worker-only replacement barrier. On failure retain the handle and its last effective state. */
    private void stopCurrentSession(long revision) throws IOException {
        AgentChatSession session = liveSession();
        sessionGeneration = null;
        questions.detach("Agent stopped; saved answers require review");
        try {
            if (session != null) session.stopAndWait().get(8, java.util.concurrent.TimeUnit.SECONDS);
            if (conv.session == session) conv.session = null;
            conv.modeState.stopped(revision);
            SwingUtilities.invokeLater(() -> {
                if (!disposed && conv.modeState.current(revision) && liveSession() == null) {
                    turnActive = false;
                    refreshUserDeliveryControls();
                    history.idle();
                }
            });
        } catch (Exception error) {
            if (error instanceof InterruptedException) Thread.currentThread().interrupt();
            String message = "The previous agent exit is unconfirmed; a replacement cannot start";
            conv.modeState.failed(revision, message);
            throw new IOException(message, error);
        } finally { refreshModeStatus(); }
    }

    /**
     * Record this conversation's lifecycle status in the shared IDE index.
     * The write is a full read+parse+rewrite of the 200-record index file —
     * done synchronously it stalled the EDT several times per turn. The record
     * is snapshotted here (cheap, callers may be on the EDT or the stdout
     * pump) and flushed by the shared single-thread worker; latest-wins per
     * view, so a burst of status flips collapses into one file write. The
     * worker is application-level, so dispose()'s final "stopped" upsert still
     * flushes after the view is gone.
     */
    private void indexConversation(String status) {
        if (conv.sessionId == null || conv.sessionId.isEmpty()) return;
        String workspace = project.getBasePath() != null ? project.getBasePath() : "";
        List<String> folders = new ArrayList<String>();
        if (!workspace.isEmpty()) folders.add(workspace);
        Map<String, Object> record = IdeSessionIndex.record(
                conv.sessionId,
                conv.title,
                "jetbrains",
                conv.id,
                workspace,
                folders,
                status,
                conv.mode,
                Instant.now());
        // Slot already full → an unconsumed worker task will pick THIS newer
        // record up (invariant: non-null slot ⟹ one queued task not yet run).
        if (pendingIndexRecord.getAndSet(record) != null) return;
        try {
            INDEX_EXECUTOR.execute(() -> {
                Map<String, Object> r = pendingIndexRecord.getAndSet(null);
                if (r != null) IdeSessionIndex.upsertDefault(r);
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            // application shutdown — losing a display-status upsert is fine
        }
    }

    /** Lazy spawn: first message starts the child; mode/thinking changes restart it.
     *  Blocking (config reads + binary probe + process start) — call it from the
     *  {@link #sendExecutor} worker, never the EDT. */
    private void ensureSession() throws IOException {
        if (disposed) return; // never spawn a fresh child for a closed view
        final long modeRevision = conv.modeState.snapshot().revision();
        try {
            ensureSessionForRevision(modeRevision);
        } catch (IOException | RuntimeException error) {
            conv.modeState.failed(modeRevision, error.getMessage());
            refreshModeStatus();
            if (error instanceof IOException) throw (IOException) error;
            throw new IOException("Agent launch failed", error);
        }
    }

    private void ensureSessionForRevision(long modeRevision) throws IOException {
        AgentChatSession existing = liveSession();
        long configurationRevision = com.chainlesschain.ide.LlmConfig.configurationRevision();
        boolean failedInitialization = receiptSupport != null && receiptSupport.isCompletedExceptionally();
        final String modelOverride = conv.modelOverride;
        boolean reload = existing != null && existing.isRunning()
                && !turnActive && existing.shouldReloadConfiguration(configurationRevision);
        reload = reload || SessionModel.needsRestart(modelOverride, appliedModelOverride,
                existing != null && existing.isRunning(), turnActive || (existing != null && existing.hasPendingTurns()));
        if (existing != null && existing.isRunning() && !reload && !failedInitialization) return;

        if (existing != null) stopCurrentSession(modeRevision);
        if (disposed || !conv.modeState.current(modeRevision)) throw new IOException("Approval mode changed before agent launch");
        final Object generation = new Object();
        sessionGeneration = generation;
        final java.util.concurrent.CompletableFuture<Boolean> capabilities = new java.util.concurrent.CompletableFuture<>();
        receiptSupport = capabilities;
        userDeliverySupported = false;
        worklogSupported = false;
        worklogSourceSent = false;
        if (reload || !java.util.Objects.equals(modelOverride, appliedModelOverride)) {
            cachedContextWindow = 0;
            conv.turnState = new ChatEvents.TurnState();
            SwingUtilities.invokeLater(() -> {
                if (disposed || sessionGeneration != generation) return;
                invalidateApprovalCards();
                lastCallUsage = null;
                lastCallWindowSource = null;
                append(CcBundle.message("chat.llmUpdated") + "\n");
            });
        }

        sessionSlashCommands = null;
        pendingSessionSlashCommands.clear();
        pendingApprovalGrantCommands.clear();
        AgentChatSession.Options o = AgentChatSession.Options.forChatPanel();
        o.taskId = conv.id;
        o.onProtocolRecord = com.chainlesschain.ide.Verify01ProtocolCapture.configured(project.getBasePath());
        o.configurationRevision = configurationRevision;
        String basePath = project.getBasePath();
        if (basePath != null) o.cwd = new File(basePath);
        // Pin the user's configured provider/model from the same redacted CLI
        // snapshot as the settings form so the panel deterministically uses the
        // SAME LLM as the terminal `cc` — never drifts to a stale ambient default
        // (the cause of spurious "Anthropic error: 401" when another provider is
        // actually configured). Pass only provider/model/endpoint; the CLI
        // resolves the matching provider's key from its secure config store.
        final String[] llm;
        try { llm = SessionModel.apply(com.chainlesschain.ide.LlmConfig.readConfiguredLlmBlock(), modelOverride); }
        catch (RuntimeException error) {
            throw new IOException(CcBundle.message("llm.form.readFailed") + " " + error.getMessage(), error);
        }
        // Declare the session id UP FRONT (VS Code twin fix): anonymous
        // stream sessions are persistence-free by CLI design, so a first
        // conversation spawned without an id was never written — an IDE
        // restart's --resume of the id captured from system/init then
        // silently started EMPTY, losing all pre-restart context. --resume
        // with a fresh id makes the CLI create + persist it.
        if (conv.sessionId == null || conv.sessionId.isEmpty()) {
            conv.sessionId = com.chainlesschain.ide.SessionArgs.newPanelSessionId();
            indexConversation("running");
            if (sessionIdSink != null) {
                final String cid = conv.id;
                final String sessId = conv.sessionId;
                SwingUtilities.invokeLater(() -> sessionIdSink.onSessionId(cid, sessId));
            }
        }
        final String requestedMode = conv.modeState.snapshot().requested();
        final String modeRequestId = conv.modeState.starting(modeRevision, requestedMode, conv.sessionId, generation);
        if (modeRequestId == null) throw new IOException("Approval mode changed before agent launch");
        o.canDispatch = () -> !disposed && sessionGeneration == generation && conv.modeState.current(modeRevision);
        o.extraEnv.put("CC_IDE_MODE_REQUEST_ID", modeRequestId);
        o.extraEnv.put("CC_IDE_REQUESTED_MODE", requestedMode);
        o.extraEnv.put("CC_IDE_DEFAULT_PERMISSION_MODE", conv.explicitMode ? "" : "1");
        refreshModeStatus();
        SwingUtilities.invokeLater(() -> {
            if (disposed || sessionGeneration != generation) return;
            if (modeAcknowledgementTimer != null) modeAcknowledgementTimer.stop();
            modeAcknowledgementTimer = new javax.swing.Timer(15000, e -> {
                conv.modeState.acknowledgementTimedOut(generation);
                refreshModeStatus();
            });
            modeAcknowledgementTimer.setRepeats(false);
            modeAcknowledgementTimer.start();
        });
        o.extraArgs = SessionArgs.build(
                llm[0], llm[1], llm[2], llm[3], conv.sessionId, requestedMode, conv.thinking,
                conv.goalCondition);
        sessionLlm = llm;
        appliedModelOverride = modelOverride;

        IdeBridgeService bridge = IdeBridgeService.getInstance(project);
        if (bridge != null && bridge.getPort() > 0) {
            o.extraEnv.put("CHAINLESSCHAIN_IDE_PORT", String.valueOf(bridge.getPort()));
            if (bridge.getToken() != null) {
                o.extraEnv.put("CHAINLESSCHAIN_IDE_TOKEN", bridge.getToken());
            }
        }
        // IDEA's OWN built-in MCP server (IDEA 2025.2+), separate from our bridge
        // above. If the locator already found IntelliJ's MCP endpoint, inject it
        // so the spawned cc connects it as server `idea` (mcp__idea__*) and can
        // use the IDE's indexed operations (find usages / file-by-path / search)
        // instead of reading + grepping files — fewer tokens, faster. Best-effort
        // + cached; nothing found (IDE < 2025.2 or MCP disabled) → inject nothing
        // → cc does not connect. Also nudge a refresh for the next spawn.
        String jbMcpUrl = com.chainlesschain.ide.JetbrainsMcpLocator.cachedUrl();
        if (jbMcpUrl != null && !jbMcpUrl.isEmpty()) {
            o.extraEnv.put("CHAINLESSCHAIN_JETBRAINS_MCP_URL", jbMcpUrl);
        }
        com.chainlesschain.ide.JetbrainsMcpLocator.refreshAsync();
        // Opt into the ask_user_question round-trip: questions render as inline
        // forms here (an old CLI ignores the env var and keeps its fallback).
        o.extraEnv.put("CC_INTERACTIVE_QUESTIONS", "1");
        o.extraEnv.put("CC_TASK_WORKLOG", "1");
        o.extraEnv.put("CC_IDE_MCP_PROGRESS", "1");
        o.extraEnv.put("CC_IDE_THINKING_STATUS", "1");
        worklogSource = PropertiesComponent.getInstance(project).getValue("chainlesschain.worklog." + conv.sessionId);
        o.extraEnv.put("CC_TOOL_ADMISSION",
                com.chainlesschain.ide.IdeToolAdmission.environmentJson());
        // Lean chat context (Settings → ChainlessChain IDE, default on): inject
        // CC_PROJECT_MEMORY=lean so the agent's system prompt keeps only the entry
        // instruction file (cc.md/CLAUDE.md) and sheds CLAUDE.local.md / .claude/
        // rules / rules.md — a doc-heavy repo re-sends that block (~8k+ tokens)
        // EVERY turn. Env var, not a CLI flag, so an older `cc` degrades to full
        // memory instead of erroring on an unknown flag. Needs cc >= 0.162.165 to
        // actually shed. Terminal `cc` is untouched (scoped to this child).
        // JetBrains is a projection-only host. Every child maps the validated
        // IDE rollout stage to the canonical CLI authority.
        o.extraEnv.putAll(com.chainlesschain.ide.ContextMemoryAuthority.cliEnvironment(
                System.getenv()));
        String leanEnv = com.chainlesschain.ide.ProjectMemory.leanContextEnvValue(
                CcSettings.getInstance().isLeanContextEnabled());
        if (leanEnv != null) o.extraEnv.put("CC_PROJECT_MEMORY", leanEnv);
        o.onEvent = event -> UiEventDiagnostics.observeFailure(
                Stage.CALLBACK_FAILED, event, generation, conv.sessionId, () -> {
            UiEventDiagnostics.record(Stage.RECEIVED, event, generation, conv.sessionId, null);
            if (disposed || sessionGeneration != generation) {
                UiEventDiagnostics.record(Stage.STALE_RECEIVE, event, generation, conv.sessionId, null);
                return;
            }
            if (event != null && "result".equals(event.get("type")) && event.get("session_id") != null
                    && !java.util.Objects.equals(conv.sessionId, event.get("session_id"))) return;
            if (!capabilities.isDone()) {
                String initializationFailure = com.chainlesschain.ide.AgentInitFailure.fromEarlyEvent(event);
                if (initializationFailure != null)
                    capabilities.completeExceptionally(new IOException(initializationFailure));
            }
            if (event != null && "worklog_saved".equals(event.get("type"))) {
                SwingUtilities.invokeLater(() -> acceptWorklogHandoff(event, generation));
                return;
            }
            if (event != null && "worklog_loaded".equals(event.get("type"))) {
                worklogSource = null;
                worklogSourceSent = false;
                PropertiesComponent.getInstance(project).unsetValue("chainlesschain.worklog." + conv.sessionId);
            }
            if (event != null && "error_worklog".equals(event.get("subtype"))) worklogSourceSent = false;
            contextMemoryProjection.accept(event);
            if (event != null
                    && AgentStreamEventType.SYSTEM.getWireValue().equals(event.get("type"))
                    && "init".equals(event.get("subtype"))) {
                if (event.get("session_id") != null
                        && !java.util.Objects.equals(conv.sessionId, event.get("session_id"))) return;
                Object rawReceipts = event.get("input_receipts");
                Object rawDelivery = event.get("user_delivery");
                userDeliverySupported = rawDelivery instanceof Map<?, ?> delivery
                        && delivery.get("version") instanceof Number version && version.doubleValue() == 1;
                capabilities.complete(rawReceipts instanceof Map<?, ?> receipts
                        && receipts.get("version") instanceof Number version && version.doubleValue() == 1
                        && java.util.Objects.equals(conv.sessionId, event.get("session_id")));
                SwingUtilities.invokeLater(() -> {
                    if (!disposed && sessionGeneration == generation) refreshUserDeliveryControls();
                });
                conv.modeState.acknowledge(generation, event);
                refreshModeStatus();
                Object worklog = event.get("task_worklog");
                Object worklogVersion = worklog instanceof Map ? ((Map<?, ?>) worklog).get("version") : null;
                worklogSupported = worklogVersion instanceof Number && ((Number) worklogVersion).intValue() == 1;
                java.util.Set<String> advertised = new java.util.LinkedHashSet<>();
                Object rawCommands = event.get("slash_commands");
                if (rawCommands instanceof List) {
                    for (Object name : (List<?>) rawCommands) {
                        if (name != null && !String.valueOf(name).trim().isEmpty()) {
                            advertised.add(String.valueOf(name).trim());
                        }
                    }
                }
                sessionSlashCommands =
                        java.util.Collections.unmodifiableSet(advertised);
                java.util.List<String> unsupported = new java.util.ArrayList<>();
                for (String pending : pendingSessionSlashCommands) {
                    if (!advertised.contains(pending)) unsupported.add(pending);
                }
                pendingSessionSlashCommands.clear();
                if (!unsupported.isEmpty()) {
                    SwingUtilities.invokeLater(() -> {
                        java.util.List<String> names = new java.util.ArrayList<>();
                        for (String name : unsupported) names.add("/" + name);
                        append(String.join(", ", names)
                                + " requires a newer cc CLI. Upgrade the CLI, "
                                + "then retry.\n");
                    });
                }
                Object sid = event.get("session_id");
                if (sid != null && !String.valueOf(sid).isEmpty()) {
                    conv.sessionId = String.valueOf(sid);
                    indexConversation("running");
                    if (sessionIdSink != null) {
                        // This callback runs on the stdout pump thread; the sink
                        // (persistSessionIds) walks Swing-owned tab state — hop to
                        // the EDT or a concurrent tab close CMEs and the resume id
                        // is silently dropped.
                        final String cid = conv.id;
                        final String sessId = conv.sessionId;
                        SwingUtilities.invokeLater(() -> sessionIdSink.onSessionId(cid, sessId));
                    }
                }
                Object resumed = event.get("resumed_messages");
                Object state = event.get("session_state");
                if (state instanceof Map<?, ?> sessionState
                        && sessionState.get("version") instanceof Number version && version.intValue() == 1
                        && "verified-transcript".equals(sessionState.get("source"))
                        && sessionState.get("summary") instanceof String summary && !summary.isEmpty() && summary.length() <= 500) {
                    SwingUtilities.invokeLater(() -> append("ℹ " + summary + "\n"));
                } else if (resumed instanceof Number && ((Number) resumed).intValue() > 0) {
                    final String note = "ℹ resumed previous conversation ("
                            + ((Number) resumed).intValue() + " messages)\n";
                    SwingUtilities.invokeLater(() -> append(note));
                }
            }
            if (event != null
                    && AgentStreamEventType.RESULT.getWireValue().equals(event.get("type"))
                    && event.get("turn") instanceof Number) {
                planReviewTurn = Math.max(
                        planReviewTurn, ((Number) event.get("turn")).intValue());
            }
            if (handleApprovalGrantCommandEvent(event)) return;
            if (event != null && ("question_resolved".equals(event.get("type")) || "question_response_rejected".equals(event.get("type")))) {
                final AgentChatSession questionOwner = liveSession();
                ApplicationManager.getApplication().invokeLater(() -> {
                    if (disposed || sessionGeneration != generation) return;
                    questions.event(questionOwner, generation, String.valueOf(event.get("session_id")),
                            String.valueOf(event.get("id")), "question_resolved".equals(event.get("type")),
                            String.valueOf(event.get("reason")));
                });
            }
            if (event != null && "system".equals(event.get("type")) && "input_accepted".equals(event.get("subtype"))
                    && java.util.Objects.equals(conv.sessionId, event.get("session_id"))
                    && event.get("client_message_id") instanceof String clientId && event.get("receipt") instanceof Map<?, ?> receipt) {
                @SuppressWarnings("unchecked") Map<String, Object> typed = (Map<String, Object>) receipt;
                drafts.accept(clientId, typed);
                SwingUtilities.invokeLater(() -> {
                    if (disposed || sessionGeneration != generation) return;
                    transcript.inputReceipt(event, conv.sessionId, generation);
                    history.liveChanged();
                });
                return;
            }
            final Map<String, Object> ui;
            try {
                var mapped = ChatEvents.mapAgentEvent(event, turnState());
                if (mapped != null && "info".equals(mapped.get("kind")) &&
                        ("saved_test_check".equals(event.get("type")) || "native_delivery_recovery".equals(event.get("type")))) {
                    ui = new java.util.LinkedHashMap<>(mapped);
                    ui.put("draftCheck", true);
                } else ui = mapped;
            } catch (RuntimeException | Error failure) {
                UiEventDiagnostics.record(Stage.MAP_FAILED, event, generation, conv.sessionId, failure);
                throw failure;
            }
            UiEventDiagnostics.record(Stage.MAPPED, ui, generation, conv.sessionId, null);
            if (ui == null) return;
            // Rendering plan events may update an open review document.
            // Use the IDE write-safe event context, not a plain AWT callback.
            UiEventDiagnostics.observeFailure(Stage.SCHEDULE_FAILED, ui, generation, conv.sessionId, () ->
            ApplicationManager.getApplication().invokeLater(() -> UiEventDiagnostics.observeFailure(
                    Stage.RENDER_FAILED, ui, generation, conv.sessionId, () -> {
                UiEventDiagnostics.record(Stage.EDT_ENTERED, ui, generation, conv.sessionId, null);
                if (disposed || sessionGeneration != generation) {
                    UiEventDiagnostics.record(Stage.STALE_EDT, ui, generation, conv.sessionId, null);
                    return;
                }
                transcript.owned(generation, conv.sessionId);
                com.chainlesschain.ide.TranscriptReferences refs = com.chainlesschain.ide.TranscriptReferences.result(event, conv.sessionId);
                if (refs != null && event.get("result") instanceof String finalText) {
                    ui.put("transcriptReferences", refs); ui.put("finalText", finalText); ui.put("transcriptOwner", generation);
                    if (Boolean.TRUE.equals(ui.get("interrupted"))) {
                        ui.putIfAbsent("terminalDiagnostic", "⏹ interrupted");
                    } else if (Boolean.TRUE.equals(ui.get("isError"))) {
                        ui.putIfAbsent("terminalDiagnostic", "⚠ " + (event.get("error") == null ? "turn failed" : event.get("error")));
                    }
                }
                render(ui);
                UiEventDiagnostics.record(Stage.RENDER_RETURNED, ui, generation, conv.sessionId, null);
            })));
            UiEventDiagnostics.record(Stage.SCHEDULED, ui, generation, conv.sessionId, null);
        });
        o.onExit = code -> {
            capabilities.completeExceptionally(new IOException(
                    com.chainlesschain.ide.AgentInitFailure.earlyExit()));
            // Use the same IDE event queue/modality as terminal rendering so
            // the stopped banner cannot finalize its assistant span first.
            ApplicationManager.getApplication().invokeLater(() -> {
                if (disposed || sessionGeneration != generation) return;
                mcpProgress.clear();
                mcpStatus.setText("");
                expireDraftCheck();
                questions.detach("Agent exited; saved answers require review");
                conv.modeState.exited(generation, code);
                refreshModeStatus();
                try {
                    sendExecutor.execute(() -> {
                        if (disposed || sessionGeneration != generation || !conv.modeState.current(modeRevision)) return;
                        try {
                            stopCurrentSession(modeRevision);
                            if (code != 0) conv.modeState.failed(modeRevision, "Agent exited (" + code + ")");
                        } catch (IOException ignored) { /* barrier already records the failure */ }
                        refreshModeStatus();
                    });
                } catch (java.util.concurrent.RejectedExecutionException ignored) { /* disposing */ }
                pendingApprovalGrantCommands.clear();
                invalidateApprovalCards();
                indexConversation("stopped");
                append("\n── agent exited (" + code + ") — next message restarts ──\n");
                transcript.announce("Status", "stopped", "status:stopped:" + code);
                turnActive = false;
                refreshUserDeliveryControls();
                history.stopped();
            });
        };

        AgentChatSession session = new AgentChatSession(o);
        conv.session = session;
        questions.bind(session, generation, conv.sessionId);
        try {
            session.start();
        } catch (IOException error) {
            if (!o.canDispatch.getAsBoolean())
                throw new IOException("Approval mode changed during agent launch; input was not dispatched", error);
            throw new IOException(com.chainlesschain.ide.AgentInitFailure.processStart(), error);
        }
        if (!o.canDispatch.getAsBoolean()) {
            session.stopAndWait();
            throw new IOException("Approval mode changed during agent launch; input was not dispatched");
        }
        indexConversation("running");
    }

    @SuppressWarnings("unchecked")
    private void render(Map<String, Object> ui) {
        String kind = String.valueOf(ui.get("kind"));
        if ("mcp_progress".equals(kind)) {
            long call = ((Number) ui.get("call")).longValue();
            if (Boolean.TRUE.equals(ui.get("done"))) mcpProgress.remove(call);
            else mcpProgress.put(call, ((Number) ui.get("percent")).longValue());
            mcpStatus.setText(mcpProgress.entrySet().stream().limit(3)
                    .map(e -> "MCP #" + e.getKey() + " " + e.getValue() + "%")
                    .collect(java.util.stream.Collectors.joining(" · ")));
            return;
        }
        if ("turn_end".equals(kind) || "init".equals(kind)) {
            // Keep the last report accessible after a normal turn completes.
            if ("init".equals(kind)) expireDraftCheck();
            mcpProgress.clear();
            mcpStatus.setText("");
        }
        if ("init".equals(kind)) {
            append("── " + ui.get("model") + " · " + ui.get("provider") + " ──\n");
            if (ui.get("savedTasks") instanceof String tasks) append(tasks + "\n");
            if (ui.get("runtimeStatus") instanceof String runtimeStatus) append(runtimeStatus + "\n");
            if (ui.get("thinkingPlan") instanceof String plan) append(plan + "\n");
            transcript.announce("Status", "connected", "status:connected");
        } else if ("pre".equals(kind)) {
            String text = String.valueOf(ui.get("text"));
            append(text + (text.endsWith("\n") ? "" : "\n"));
        } else if ("delta".equals(kind)) {
            appendAssistantDelta(String.valueOf(ui.get("text")));
        } else if ("thinking".equals(kind)) {
            appendReasoning(String.valueOf(ui.get("text")));
        } else if ("tool".equals(kind)) {
            String summary = String.valueOf(ui.get("summary"));
            append("\n→ " + ui.get("tool") + (summary.isEmpty() ? "" : " " + summary) + "\n");
        } else if ("tool_done".equals(kind)) {
            boolean toolError = Boolean.TRUE.equals(ui.get("isError"));
            String toolLabel = String.valueOf(ui.get("tool"));
            boolean unknown = Boolean.TRUE.equals(ui.get("outcomeUnknown"));
            if (ui.get("eventId") instanceof String eid) appendThinking("#" + ui.get("sequence") + " · " + eid + "\n");
            if (!toolError && !unknown && java.util.Set.of("write_file","edit_file","edit_file_hashed","apply_patch").contains(toolLabel))
                expireDraftCheck();
            if (toolError) {
                String code = (String) ui.getOrDefault("errorCode", "");
                String error = (String) ui.getOrDefault("error", "");
                String detail = toolLabel + " failed" + (code.isEmpty() ? "" : " [" + code + "]")
                        + (error.isEmpty() ? "" : ": " + error);
                append("✗ " + detail + "\n");
                for (String field : new String[]{"commandOutput", "hint"}) {
                    if (ui.get(field) instanceof String) appendThinking(ui.get(field) + "\n");
                }
                transcript.announce("Tool error", detail,
                        "tool-error:" + transcript.currentTurnNumber() + ":" + toolLabel);
            } else if (unknown) {
                append(toolLabel + " · outcome unknown. Check the original session before retrying.\n");
            } else if (!ui.containsKey("note")) {
                append("✓ " + toolLabel + "\n");
            }
            Object note = ui.get("note");
            if (note instanceof String && !((String) note).isEmpty()) {
                appendThinking("ℹ " + ui.get("tool") + ":" + note + "\n");
            }
            Map<String, Object> decision =
                    asMapOrNull(ui.get("permissionDecision"));
            if (decision != null
                    && !"allow".equals(String.valueOf(decision.get("decision")))) {
                String outcome = String.valueOf(decision.get("decision"));
                String via = String.valueOf(decision.get("via"));
                String reason = String.valueOf(decision.get("reason"));
                String rule = String.valueOf(decision.get("rule"));
                String detail = !reason.isEmpty() ? reason : rule;
                appendThinking("Permission "
                        + (outcome.isEmpty() ? "decision" : outcome)
                        + (via.isEmpty() ? "" : " via " + via)
                        + (detail.isEmpty() ? "" : ": " + detail) + "\n");
            }
        } else if ("usage".equals(kind)) {
            // Live per-turn token tally (VS Code 0.37.2 parity): token_usage
            // fires once per LLM call; accumulate onto the status line. The
            // turn_end below overwrites with the authoritative total.
            if (turnTokens == null) turnTokens = new ChatEvents.TokenTally();
            Map<String, Object> callUsage = asMapOrNull(ui.get("usage"));
            turnTokens.add(callUsage);
            // The LAST call's usage is the live context size — feeds the local
            // (spawn-free) context indicator after the turn (VS Code parity).
            if (callUsage != null && ui.get("attribution") == null
                    && (ui.get("source") == null || "model".equals(ui.get("source")))) {
                lastCallUsage = callUsage;
                lastCallWindowSource = ui.get("windowSource") instanceof String source ? source : null;
                if (ui.get("contextWindow") instanceof Number window
                        && window.longValue() >= 1024 && window.longValue() <= 16777216)
                    cachedContextWindow = window.longValue();
            }
            contextLabel.setText(" " + turnTokens.statusLine());
            contextLabel.setForeground(com.intellij.ui.JBColor.GRAY);
        } else if ("turn_end".equals(kind)) {
            AgentChatSession session = liveSession();
            turnActive = session != null && session.hasPendingTurns();
            refreshUserDeliveryControls();
            questions.turnEnded();
            invalidateApprovalCards();
            indexConversation(Boolean.TRUE.equals(ui.get("isError")) ? "errored" : "completed");
            Object text = ui.get("text");
            // The final result text only arrives here when nothing streamed; run
            // it through the same markdown path. (When deltas streamed, text is
            // null and we just finalize the streamed run.)
            boolean referenced = ui.get("transcriptReferences") instanceof com.chainlesschain.ide.TranscriptReferences;
            if (referenced) {
                com.chainlesschain.ide.TranscriptReferences refs = (com.chainlesschain.ide.TranscriptReferences) ui.get("transcriptReferences");
                transcript.referencedAssistant((String) ui.get("finalText"), refs, ui.get("transcriptOwner"), refs.sessionId());
                history.liveChanged();
            } else {
                if (text != null) appendAssistantDelta(String.valueOf(text));
                transcript.finalizeAssistantRun();
            }
            transcript.collapseCompletedReasoning();
            transcript.announce("Assistant response", transcript.lastAssistantText(),
                    "turn-end:" + transcript.currentTurnNumber());
            String status = (String) ui.getOrDefault("budgetStatus", ui.getOrDefault("deliveryStatus", "ready"));
            transcript.announce("Status", status, "status:" + status + ":" + transcript.currentTurnNumber());
            append("\n");
            if (ui.get("terminalDiagnostic") instanceof String diagnostic) append(diagnostic + "\n");
            if (ui.get("failureNotice") instanceof String notice) {
                append(notice + "\n");
                transcript.announce("Request error", notice, "request-error:" + transcript.currentTurnNumber());
            }
            showBudgetContinuation(ui);
            // Authoritative turn total replaces the live tally until the async
            // context probe repaints the ⊟ indicator.
            turnTokens = null;
            interruptRequested = null; // turn is over — next Stop starts fresh
            Map<String, Object> usage = asMapOrNull(ui.get("usage"));
            if (usage != null) {
                String detail = ChatEvents.readyLine(usage).replaceFirst("^ready", status);
                contextLabel.setText(" " + detail);
                contextLabel.setForeground(com.intellij.ui.JBColor.GRAY);
            } else if (ui.containsKey("deliveryStatus")) {
                contextLabel.setText(" " + status);
            }
            deleteOldestSentImageBatch(); // THIS turn's images — CLI consumed them at its start
            refreshContextIndicator(); // §6: after each turn
            if (!referenced && (Boolean.TRUE.equals(ui.get("isError")) || Boolean.TRUE.equals(ui.get("interrupted")))) history.stopped();
            else history.settled();
        } else if ("plan".equals(kind)) {
            AgentChatSession session = liveSession();
            turnActive = session != null && session.hasPendingTurns();
            showPlanCard(ui); // §5 interactive plan card (items + Approve/Reject)
        } else if ("approval".equals(kind)) {
            indexConversation("waiting_approval");
            showApprovalCard(ui); // §5 interactive approval card (Approve/Deny)
        } else if ("approval_done".equals(kind)) {
            indexConversation("running");
            resolveApprovalCard(ui);
            transcript.announce("Permission request",
                    Boolean.TRUE.equals(ui.get("approved")) ? "approved" : "denied",
                    "permission-done:" + ui.get("id"));
        } else if ("question".equals(kind)) {
            indexConversation("waiting_approval");
            showQuestion(ui);
        } else if ("info".equals(kind) || "error".equals(kind)) {
            if ("error".equals(kind)) indexConversation("errored");
            Object text = ui.get("text");
            String body = String.valueOf(text != null ? text : kind);
            if (Boolean.TRUE.equals(ui.get("draftCheck"))) {
                draftReport = body;
                draftCheck.setText("Draft check · " + body.lines().count() + " messages");
                draftCheck.setVisible(true);
            }
            append(("error".equals(kind) ? "⚠ " : "ℹ ") + body + "\n");
            if ("error".equals(kind)) {
                transcript.announce("Tool error", body,
                        "error:" + transcript.currentTurnNumber() + ":" + body);
                transcript.announce("Status", "error",
                        "status:error:" + transcript.currentTurnNumber());
            }
            // Nudge toward the LLM wizard when the failure looks like a
            // missing/expired key or wrong provider (401/403/api key…).
            if ("error".equals(kind) && LlmConfig.looksLikeLlmConfigError(body)) {
                appendThinking(CcBundle.message("chat.hint.llmError") + "\n");
            }
        }
    }

    // ---- §5 interactive cards ------------------------------------------

    private void showBudgetContinuation(Map<String, Object> ui) {
        if (budgetContinuation != null) {
            cardsPanel.remove(budgetContinuation);
            budgetContinuation = null;
            ChatCardsLayout.refresh(cardsPanel);
        }
        if (!(ui.get("savedDeliverables") instanceof List<?> files)) return;
        String notice = files.isEmpty() ? "Review the workspace for work saved before the stop."
                : "Saved deliverables: " + String.join(", ", files.stream().map(String::valueOf).toList());
        append(notice + "\n");
        transcript.announce("Stopped task", notice, "budget-stop:" + transcript.currentTurnNumber());
        if (!Boolean.TRUE.equals(ui.get("canPrepareContinuation"))) return;
        Object owner = sessionGeneration;
        int turn = transcript.currentTurnNumber();
        JButton button = new JButton("Prepare continuation");
        button.addActionListener(event -> {
            if (disposed || owner != sessionGeneration || turn != transcript.currentTurnNumber()) return;
            if (turnActive || sendInFlight || !drafts.ready() || !input.getText().isEmpty() || !images.isEmpty() || images.isPreparing()) {
                append("Finish or clear the current draft before preparing a continuation.\n");
                return;
            }
            input.setText("Review the current workspace and continue the unfinished task.");
            input.requestFocusInWindow();
            button.setEnabled(false);
        });
        budgetContinuation = button;
        cardsPanel.add(button);
        ChatCardsLayout.refresh(cardsPanel);
    }

    // Theme-aware amber: darker for light UIs, brighter for Darcula.
    private static final Color WARN = new com.intellij.ui.JBColor(
            new Color(0xCC, 0x88, 0x00), new Color(0xE0, 0xA5, 0x2E));

    private void showQuestion(Map<String, Object> ui) {
        try {
            QuestionDraftRegistry.Entry entry = questions.open(ui);
            if (questionCards.containsKey(entry) || !questions.editable(entry)) return;
            if (questionCards.size() >= 256) throw new IOException("Review and dismiss saved question cards before opening more");
            QuestionFormView form = new QuestionFormView(questions, entry,
                    event -> sendQuestion(entry, event), () -> openQuestionUrl(entry), drafts::copyQuestionText,
                    () -> {
                        QuestionFormView dismissed = questionCards.remove(entry);
                        if (dismissed != null) { dismissed.dispose(); cardsPanel.remove(dismissed.component()); ChatCardsLayout.refresh(cardsPanel); }
                    }, text -> transcript.announce("Question draft error", text, "question-draft:" + ui.get("id") + ":" + text));
            questionCards.put(entry, form); cardsPanel.add(form.component());
            ChatCardsLayout.refresh(cardsPanel);
            transcript.announce("Agent question", String.valueOf(ui.get("question")), "question:" + ui.get("id"));
        } catch (IOException error) { append("⚠ Cannot display question: " + error.getMessage() + "\n"); }
    }

    private void refreshQuestions() {
        if (disposed) return;
        questionCards.entrySet().removeIf(item -> {
            var state = questions.view(item.getKey()).state();
            if ((state == QuestionDraftRegistry.State.ARCHIVED || state == QuestionDraftRegistry.State.RESOLVED)
                    && item.getValue().safelyStored()) {
                item.getValue().dispose(); cardsPanel.remove(item.getValue().component()); return true;
            }
            item.getValue().refresh(); return false;
        });
        ChatCardsLayout.refresh(cardsPanel);
    }

    private void sendQuestion(QuestionDraftRegistry.Entry entry, Map<String, Object> event) {
        try {
            sendExecutor.execute(() -> {
                if (disposed || liveSession() != entry.owner() || sessionGeneration != entry.generation()
                        || !questions.claim(entry)) { questions.deliveryFailed(entry); return; }
                try {
                    if (!((AgentChatSession) entry.owner()).sendEvent(event)) questions.deliveryFailed(entry);
                } catch (RuntimeException error) { questions.deliveryFailed(entry); }
            });
        } catch (java.util.concurrent.RejectedExecutionException error) { questions.deliveryFailed(entry); }
    }

    private boolean openQuestionUrl(QuestionDraftRegistry.Entry entry) {
        if (!questions.editable(entry)) return false;
        try {
            URI target = URI.create(String.valueOf(entry.request().get("url")));
            if (!"https".equalsIgnoreCase(target.getScheme()) || target.getHost() == null || target.getUserInfo() != null)
                throw new IllegalArgumentException("unsafe URL");
            int choice = com.intellij.openapi.ui.Messages.showYesNoDialog(project,
                    "Server: " + String.valueOf(entry.request().get("server")) + "\nHost: " + target.getAuthority() + "\nURL: " + target,
                    "MCP External Action", "Open Secure Page", "Cancel", null);
            if (choice != com.intellij.openapi.ui.Messages.YES || !questions.editable(entry)
                    || liveSession() != entry.owner() || sessionGeneration != entry.generation()) return false;
            BrowserUtil.browse(target.toString());
            return questions.editable(entry);
        } catch (IllegalArgumentException error) {
            com.intellij.openapi.ui.Messages.showErrorDialog(project, "The MCP server supplied an unsafe URL.", "Invalid MCP Elicitation URL");
            return false;
        }
    }

    /**
     * Deliver one protocol event to the live child on the send worker, never
     * the EDT — sendEvent does a blocking pipe write+flush under the session
     * monitor, and a wedged child that stopped reading stdin would freeze the
     * whole IDE. The send worker (bound 1) keeps replies ordered with sends,
     * so an approval/answer can never overtake the turn it belongs to.
     */
    private void queueSessionEvent(Map<String, Object> ev) {
        queueSessionEvent(ev, null);
    }

    private void queueSessionEvent(
            Map<String, Object> ev, java.util.function.Consumer<Boolean> completion) {
        final AgentChatSession owner = liveSession();
        final Object generation = sessionGeneration;
        try {
            sendExecutor.execute(() -> {
                boolean sent = false;
                if (!disposed && liveSession() == owner && sessionGeneration == generation) {
                    AgentChatSession s = owner;
                    try {
                        sent = s != null && s.sendEvent(ev);
                    } catch (RuntimeException ignored) {
                        sent = false;
                    }
                }
                if (completion != null) {
                    final boolean accepted = sent;
                    SwingUtilities.invokeLater(() -> completion.accept(accepted));
                }
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            // executor already shut down (dispose in progress) — child is gone too
            if (completion != null) SwingUtilities.invokeLater(() -> completion.accept(false));
        }
    }

    /** Tool-permission approval card → sends a canonical structured decision. */
    @SuppressWarnings("unchecked")
    private void showApprovalCard(Map<String, Object> ui) {
        UiEventDiagnostics.record(Stage.CARD_ENTERED, ui, sessionGeneration, conv.sessionId, null);
        final String id = ui.get("id") == null ? "" : String.valueOf(ui.get("id")).trim();
        if (id.isEmpty() || approvalCards.containsKey(id)
                || !approvalSettlements.open(id)) {
            UiEventDiagnostics.record(Stage.CARD_SKIPPED, ui, sessionGeneration, conv.sessionId, null);
            return;
        }

        StringBuilder q = new StringBuilder("Allow ");
        q.append(ui.get("tool") != null ? ui.get("tool") : "tool");
        if (ui.get("command") != null) q.append(": ").append(ui.get("command"));
        q.append("?");
        if (ui.get("risk") != null) q.append("  [risk: ").append(ui.get("risk")).append("]");
        if (ui.get("reason") != null) q.append("\n").append(ui.get("reason"));
        transcript.announce("Permission request", q.toString(), "permission:" + id);

        List<Map<String, Object>> permissions = new ArrayList<>();
        if (ui.get("permissions") instanceof List) {
            for (Object value : (List<?>) ui.get("permissions")) {
                if (value instanceof Map) {
                    permissions.add((Map<String, Object>) value);
                }
            }
        }
        StringBuilder display = new StringBuilder(escapeHtml(q.toString()));
        for (Map<String, Object> permission : permissions) {
            display.append("\n\nCapability: ")
                    .append(escapeHtml(String.valueOf(permission.get("capability"))))
                    .append("\nExact scope: ")
                    .append(escapeHtml(String.valueOf(permission.get("scope"))));
            if (permission.get("expiresAt") != null) {
                display.append("\nExpires: ")
                        .append(escapeHtml(String.valueOf(permission.get("expiresAt"))));
            }
        }

        JPanel card = new JPanel(new BorderLayout(4, 4));
        card.setBorder(BorderFactory.createLineBorder(WARN));
        card.add(htmlLabel(display.toString()), BorderLayout.CENTER);
        JPanel btns = new JPanel(new FlowLayout(FlowLayout.RIGHT, 4, 2));
        JButton approve = new JButton("Approve Once");
        JButton grant = new JButton("Grant…");
        JButton deny = new JButton("Deny");
        JButton cancel = new JButton("Cancel Request");
        String binding = ui.get("binding") instanceof String
                ? String.valueOf(ui.get("binding")) : null;
        approve.addActionListener(e -> respondApproval(
                id, "acceptOnce", permissions, binding));
        grant.addActionListener(e -> showGrantDecision(id, permissions, binding));
        deny.addActionListener(e -> respondApproval(
                id, "decline", permissions, binding));
        cancel.addActionListener(e -> respondApproval(
                id, "cancel", permissions, binding));
        btns.add(approve);
        if (!permissions.isEmpty()) btns.add(grant);
        btns.add(deny);
        btns.add(cancel);
        card.add(btns, BorderLayout.SOUTH);

        approvalCards.put(id, permissions.isEmpty()
                ? new ApprovalCard(card, approve, deny, cancel)
                : new ApprovalCard(card, approve, grant, deny, cancel));
        cardsPanel.add(card);
        UiEventDiagnostics.record(Stage.CARD_ADDED, ui, sessionGeneration, conv.sessionId, null);
        ChatCardsLayout.refresh(cardsPanel);
    }

    private void showGrantDecision(
            String id, List<Map<String, Object>> permissions, String binding) {
        if (permissions.isEmpty()) return;
        StringBuilder exact = new StringBuilder(
                "Reusable access is limited to the exact CLI-requested scope:\n\n");
        for (Map<String, Object> permission : permissions) {
            exact.append(String.valueOf(permission.get("capability")))
                    .append("\n")
                    .append(String.valueOf(permission.get("scope")))
                    .append("\n\n");
        }
        exact.append("A session grant remains active until this agent session ends "
                + "or you revoke it from Grants.");
        int choice = com.intellij.openapi.ui.Messages.showDialog(
                project, exact.toString(), "Grant Exact Permission",
                new String[] {
                        "Grant for Current Turn",
                        "Grant for Current Session",
                        "Back"
                }, 0, null);
        if (choice == 0) {
            respondApproval(id, "acceptForTurn", permissions, binding);
        } else if (choice == 1) {
            respondApproval(id, "acceptForSession", permissions, binding);
        }
    }

    private void respondApproval(
            String id, String decisionKind,
            List<Map<String, Object>> permissions, String binding) {
        if (!approvalSettlements.beginDecision(id)) {
            append("⚠ approval request is no longer pending (" + id + ")\n");
            return;
        }
        setApprovalCardEnabled(id, false);
        final Map<String, Object> ev;
        try {
            ev = com.chainlesschain.ide.ApprovalResponses.response(
                    id, decisionKind, permissions, binding);
        } catch (RuntimeException error) {
            finishApprovalDecision(id, decisionKind, false);
            return;
        }
        queueSessionEvent(ev, sent -> finishApprovalDecision(id, decisionKind, sent));
    }

    private void finishApprovalDecision(
            String id, String decisionKind, boolean sent) {
        if (!approvalSettlements.complete(
                id, ApprovalSettlementRegistry.Status.RESPONDING, sent)) return;
        if (!sent) {
            setApprovalCardEnabled(id, true);
            indexConversation("waiting_approval");
            append("⚠ approval response was not sent; review and retry (" + id + ")\n");
            transcript.announce("Permission request", "response failed; retry available",
                    "permission-retry:" + id);
            return;
        }
        indexConversation("running");
        append("ℹ " + approvalDecisionLabel(decisionKind)
                + " response sent (" + id + ")\n");
        transcript.announce("Permission request", "response sent",
                "permission-sent:" + id);
    }

    private static String approvalDecisionLabel(String decisionKind) {
        if ("acceptForTurn".equals(decisionKind)) return "turn grant";
        if ("acceptForSession".equals(decisionKind)) return "session grant";
        if ("acceptOnce".equals(decisionKind)) return "one-time approval";
        if ("cancel".equals(decisionKind)) return "cancellation";
        return "denial";
    }

    private void finishInterrupt(
            AgentChatSession session, List<String> reservedApprovals, boolean sent) {
        for (String id : reservedApprovals) {
            boolean current = approvalSettlements.complete(
                    id, ApprovalSettlementRegistry.Status.INTERRUPTING, sent);
            if (!current) continue;
            if (sent) removeApprovalCard(id);
            else setApprovalCardEnabled(id, true);
        }
        if (!sent && interruptRequested == session) {
            interruptRequested = null;
            append("⚠ stop request was not sent; retry or force-stop the session\n");
        }
    }

    private void resolveApprovalCard(Map<String, Object> ui) {
        Object id = ui.get("id");
        if (id != null) {
            String requestId = String.valueOf(id);
            approvalSettlements.resolve(requestId);
            removeApprovalCard(requestId);
        }
    }

    private void removeApprovalCard(String id) {
        ApprovalCard card = approvalCards.remove(id);
        if (card != null) {
            cardsPanel.remove(card.component);
            ChatCardsLayout.refresh(cardsPanel);
        }
    }

    private void setApprovalCardEnabled(String id, boolean enabled) {
        ApprovalCard card = approvalCards.get(id);
        if (card != null) card.setEnabled(enabled);
    }

    private void invalidateApprovalCards() {
        approvalSettlements.invalidateAll();
        if (approvalCards.isEmpty()) return;
        for (ApprovalCard card : approvalCards.values()) {
            cardsPanel.remove(card.component);
        }
        approvalCards.clear();
        ChatCardsLayout.refresh(cardsPanel);
    }

    /** Plan card with the step list + Approve/Reject → sends {type:plan,action}. */
    @SuppressWarnings("unchecked")
    private void showPlanCard(Map<String, Object> ui) {
        String state = String.valueOf(ui.get("state"));
        boolean active = Boolean.TRUE.equals(ui.get("active"));
        currentPlanUi = ui;
        planReviewLastPlan = ui;
        boolean terminalState = "rejected".equals(state)
                || "completed".equals(state) || "failed".equals(state);
        // Terminal states clear the card and leave a transcript note.
        if (!active || terminalState) {
            if (!restoringPlanReview) {
                String merged = PlanReview.mergeProgress(readPlanReviewText(), ui);
                replacePlanReviewText(merged);
                Map<String, Object> previous = PlanReview.findPersistedState(
                        readPersistedPlanReviewStates(), conv.sessionId, conv.id);
                String terminalStatus = terminalState ? state
                        : previous != null
                                && "reject".equals(String.valueOf(previous.get("action")))
                                ? "rejected" : "ended";
                persistPlanReviewState(merged, ui, terminalStatus,
                        previous == null ? state : String.valueOf(previous.get("action")));
            }
            removePlanCard();
            append("📋 plan " + (state == null ? "ended" : state) + "\n");
            return;
        }
        syncPlanReviewEditor(ui);
        if (!restoringPlanReview) {
            persistPlanReviewState(readPlanReviewText(), ui,
                    "approved".equals(state) || "executing".equals(state)
                            ? "executing" : "draft",
                    "");
        }
        removePlanCard();
        List<Object> items = ui.get("items") instanceof List
                ? (List<Object>) ui.get("items") : java.util.Collections.emptyList();

        StringBuilder sb = new StringBuilder("<b>Plan</b>");
        if (ui.get("risk") != null) sb.append("  [risk: ").append(ui.get("risk")).append("]");
        sb.append("<br>");
        int n = 1;
        for (Object it : items) {
            if (it instanceof Map) {
                Map<String, Object> item = (Map<String, Object>) it;
                String title = item.get("title") == null
                        ? String.valueOf(it) : String.valueOf(item.get("title"));
                String tool = item.get("tool") == null ? "" : String.valueOf(item.get("tool"));
                String itemState = item.get("status") == null
                        ? "pending" : String.valueOf(item.get("status"));
                sb.append(n++).append(". ");
                if (!tool.isEmpty()) sb.append(escapeHtml(tool)).append(": ");
                sb.append(escapeHtml(title)).append(" [")
                        .append(escapeHtml(itemState)).append("]<br>");
            } else {
                sb.append(n++).append(". ").append(escapeHtml(String.valueOf(it))).append("<br>");
            }
        }

        JPanel card = new JPanel(new BorderLayout(4, 4));
        card.setBorder(BorderFactory.createLineBorder(WARN));
        card.add(htmlLabel(sb.toString()), BorderLayout.CENTER);
        JPanel btns = new JPanel(new FlowLayout(FlowLayout.RIGHT, 4, 2));
        JButton changes = new JButton("Request changes");
        JButton regen = new JButton("Regenerate");
        JButton ok = new JButton("Approve");
        JButton no = new JButton("Reject");
        changes.addActionListener(e -> requestPlanRevision("requestChanges"));
        regen.addActionListener(e -> requestPlanRevision("regenerate"));
        ok.addActionListener(e -> respondPlan("approve"));
        no.addActionListener(e -> respondPlan("reject"));
        btns.add(changes);
        btns.add(regen);
        btns.add(ok);
        btns.add(no);
        card.add(btns, BorderLayout.SOUTH);

        planCard = card;
        cardsPanel.add(card);
        ChatCardsLayout.refresh(cardsPanel);
    }

    private void respondPlan(String action) {
        Map<String, Object> persisted = persistPlanReviewState(
                readPlanReviewText(), currentPlanUi,
                "decision_submitted", action);
        Map<String, Object> review = PlanReview.reviewRecord(
                action,
                readPlanReviewText(),
                conv.id,
                conv.title,
                conv.sessionId,
                currentPlanUi,
                planReviewTurn,
                conv.mode,
                Instant.now());
        if (persisted != null) review.put("revision", persisted.get("revision"));
        sendPlanAction(action, review);
        indexConversation("reject".equals(action) ? "stopped" : "running");
        removePlanCard();
        String label = "reject".equals(action) ? "rejected" : action + "d";
        append("📋 plan " + label + "\n");
    }

    private void requestPlanRevision(String action) {
        Map<String, Object> persisted = persistPlanReviewState(
                readPlanReviewText(), currentPlanUi,
                "changes_requested", action);
        Map<String, Object> review = PlanReview.reviewRecord(
                action,
                readPlanReviewText(),
                conv.id,
                conv.title,
                conv.sessionId,
                currentPlanUi,
                planReviewTurn,
                conv.mode,
                Instant.now());
        if (persisted != null) review.put("revision", persisted.get("revision"));
        planReviewRevisionBase = PlanReview.sanitizePlanSnapshot(currentPlanUi);
        sendPlanAction("requestChanges".equals(action) ? "revise" : "regenerate", review);
        append("regenerate".equals(action)
                ? "requested a regenerated plan\n" : "plan review comments sent\n");
    }

    /** Send a plan control ({type:plan,action}); entering plan may need to spawn
     *  the child, so the whole thing runs on the send worker, never the EDT. */
    private void sendPlanAction(String action) {
        sendPlanAction(action, null);
    }

    private void sendPlanAction(String action, Map<String, Object> review) {
        final long modeRevision = conv.modeState.snapshot().revision();
        sendExecutor.execute(() -> {
            if (disposed || !conv.modeState.current(modeRevision)) return;
            AgentChatSession s = liveSession();
            if (s == null || !s.isRunning()) {
                try {
                    ensureSession();
                } catch (IOException ex) {
                    final String msg = ex.getMessage();
                    SwingUtilities.invokeLater(() ->
                            append("⚠ could not start agent for plan control: " + msg + "\n"));
                    return;
                }
                s = liveSession();
            }
            if (s != null) {
                // These controls start a model turn without a user message.
                // Keep the final result queued on the EDT visible before reload.
                if (java.util.Arrays.asList("approve", "revise", "regenerate").contains(action))
                    turnActive = true;
                s.sendEvent(PlanReview.planEvent(action, review));
            }
        });
        indexConversation("running");
    }

    private void syncPlanReviewEditor(Map<String, Object> plan) {
        Map<String, Object> previousPlan = planReviewLastPlan;
        if (planReviewRevisionBase == null && previousPlan != null
                && plan.get("previous_plan_id") != null) {
            Object previousId = previousPlan.get("plan_id") != null
                    ? previousPlan.get("plan_id") : previousPlan.get("planId");
            if (String.valueOf(plan.get("previous_plan_id")).equals(String.valueOf(previousId))) {
                planReviewRevisionBase = PlanReview.sanitizePlanSnapshot(previousPlan);
            }
        }
        String nextGenerated = PlanReview.markdown(
                plan, conv.title, conv.sessionId, Instant.now());
        if (planReviewRevisionBase != null) {
            nextGenerated = PlanReview.mergeRevisionDiff(
                    nextGenerated, planReviewRevisionBase, plan);
        }
        final String generated = nextGenerated;
        try {
            if (planReviewVirtualFile == null) {
                String text = planReviewLastText != null ? planReviewLastText : generated;
                if (planReviewOpening) {
                    // Progress can arrive while disk/VFS preparation is pending.
                    // The eventual editor receives this newest snapshot.
                    text = planReviewHasReviewerEdits ? PlanReview.mergeProgress(text, plan) : generated;
                    if (planReviewHasReviewerEdits && planReviewRevisionBase != null)
                        text = PlanReview.mergeRevisionDiff(text, planReviewRevisionBase, plan);
                }
                planReviewLastText = text;
                planReviewLastPlan = plan;
                if (!planReviewOpening) openPlanReviewEditor(text);
                return;
            }

            String current = readPlanReviewText();
            if (planReviewLastText != null && !current.equals(planReviewLastText)) {
                // Preserve inline reviewer edits; do not overwrite a dirty review.
                planReviewHasReviewerEdits = true;
            }
            if (planReviewHasReviewerEdits) {
                String merged = PlanReview.mergeProgress(current, plan);
                if (planReviewRevisionBase != null) {
                    merged = PlanReview.mergeRevisionDiff(
                            merged, planReviewRevisionBase, plan);
                }
                replacePlanReviewText(merged);
                planReviewLastText = merged;
                planReviewLastPlan = plan;
                String state = String.valueOf(plan.get("state"));
                persistPlanReviewState(merged, plan,
                        "approved".equals(state) || "executing".equals(state)
                                ? "executing" : "draft",
                        "");
                return;
            }
            if (!generated.equals(planReviewLastText)) {
                Document doc = planReviewDocument();
                if (doc != null) {
                    WriteCommandAction.runWriteCommandAction(project, () -> doc.setText(generated));
                }
                planReviewLastText = generated;
            }
            planReviewLastPlan = plan;
        } catch (Exception e) {
            append("warning: could not open plan review editor: " + e.getMessage() + "\n");
        }
    }

    private void openPlanReviewEditor(String initialText) {
        planReviewOpening = true;
        String prefix = "chainlesschain-plan-" + conv.id + "-";
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            File created = null;
            try {
                created = Files.createTempFile(prefix, ".md").toFile();
                created.deleteOnExit();
                Files.write(created.toPath(), initialText.getBytes(StandardCharsets.UTF_8));
                VirtualFile virtualFile = LocalFileSystem.getInstance().refreshAndFindFileByIoFile(created);
                if (virtualFile == null) throw new IOException("Plan review file is unavailable");
                Document document = ApplicationManager.getApplication().runReadAction(
                        (Computable<Document>) () -> FileDocumentManager.getInstance().getDocument(virtualFile));
                if (document == null) throw new IOException("Plan review document is unavailable");
                final File prepared = created;
                ApplicationManager.getApplication().invokeLater(() -> {
                    planReviewOpening = false;
                    if (disposed || project.isDisposed()) {
                        deletePlanReviewFile(prepared);
                        return;
                    }
                    try {
                        String latestText = planReviewLastText != null ? planReviewLastText : initialText;
                        WriteCommandAction.runWriteCommandAction(project, () -> document.setText(latestText));
                        FileEditorManager.getInstance(project).openFile(virtualFile, true);
                        planReviewFile = prepared;
                        planReviewVirtualFile = virtualFile;
                        planReviewEditorDocument = document;
                        append("opened plan review editor tab\n");
                    } catch (Exception error) {
                        try {
                            FileEditorManager.getInstance(project).closeFile(virtualFile);
                        } finally {
                            deletePlanReviewFile(prepared);
                        }
                        append("warning: could not open plan review editor: " + error.getMessage() + "\n");
                    }
                });
            } catch (Exception error) {
                if (created != null) deletePlanReviewFile(created);
                ApplicationManager.getApplication().invokeLater(() -> {
                    planReviewOpening = false;
                    if (!disposed && !project.isDisposed())
                        append("warning: could not open plan review editor: " + error.getMessage() + "\n");
                });
            }
        });
    }

    private static void deletePlanReviewFile(File file) {
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            try { Files.deleteIfExists(file.toPath()); }
            catch (Exception ignored) { /* deleteOnExit remains the backstop. */ }
        });
    }

    private void replacePlanReviewText(String text) {
        // Also retain terminal/progress updates arriving before the editor opens.
        planReviewLastText = text;
        try {
            if (planReviewVirtualFile != null) {
                Document doc = planReviewDocument();
                if (doc != null) {
                    WriteCommandAction.runWriteCommandAction(project, () -> {
                        if (!doc.getText().equals(text)) doc.setText(text);
                    });
                    return;
                }
            }
        } catch (Exception e) {
            append("warning: could not update plan review progress: " + e.getMessage() + "\n");
        }
    }

    private String readPlanReviewText() {
        try {
            if (planReviewVirtualFile != null) {
                Document doc = planReviewDocument();
                if (doc != null) {
                    return ApplicationManager.getApplication()
                            .runReadAction((Computable<String>) doc::getText);
                }
            }
        } catch (Exception ignored) {
            // fall through to regenerated markdown
        }
        if (planReviewLastText != null) return planReviewLastText;
        return PlanReview.markdown(
                currentPlanUi != null ? currentPlanUi : planReviewLastPlan,
                conv.title,
                conv.sessionId,
                Instant.now());
    }

    private Document planReviewDocument() {
        // Loaded off the EDT before publication; this accessor never reads disk.
        return planReviewEditorDocument;
    }

    private Object readPersistedPlanReviewStates() {
        String raw = PropertiesComponent.getInstance(project).getValue(PLAN_REVIEW_STATES_KEY);
        if (raw == null || raw.trim().isEmpty()) return java.util.Collections.emptyList();
        try {
            Object parsed = com.chainlesschain.ide.MiniJson.parse(raw);
            return parsed instanceof List ? parsed : java.util.Collections.emptyList();
        } catch (Exception ignored) {
            return java.util.Collections.emptyList();
        }
    }

    private Map<String, Object> persistPlanReviewState(
            String documentText, Map<String, Object> plan, String status, String action) {
        if (plan == null) return null;
        Object states = readPersistedPlanReviewStates();
        Map<String, Object> previous = PlanReview.findPersistedState(
                states, conv.sessionId, conv.id);
        Map<String, Object> next = PlanReview.persistedState(
                documentText, conv.id, conv.title, conv.sessionId, plan,
                status, action, previous, planReviewTurn, Instant.now());
        if (next == null) return null;
        PropertiesComponent.getInstance(project).setValue(
                PLAN_REVIEW_STATES_KEY,
                com.chainlesschain.ide.MiniJson.stringify(
                        PlanReview.upsertPersistedState(states, next)));
        return next;
    }

    @SuppressWarnings("unchecked")
    private void restorePlanReviewState() {
        Map<String, Object> state = PlanReview.findPersistedState(
                readPersistedPlanReviewStates(), conv.sessionId, conv.id);
        if (state == null || !(state.get("plan") instanceof Map)) return;
        String status = String.valueOf(state.get("status"));
        boolean terminal = "approved".equals(status) || "rejected".equals(status)
                || "completed".equals(status) || "failed".equals(status)
                || "ended".equals(status);
        Map<String, Object> plan = new LinkedHashMap<String, Object>(
                (Map<String, Object>) state.get("plan"));
        if (terminal) {
            plan.put("active", false);
            plan.put("state", status);
            currentPlanUi = plan;
            planReviewLastPlan = plan;
            return;
        }
        if (!Boolean.TRUE.equals(plan.get("active"))) return;
        plan.put("persistedRevision", state.get("revision"));
        currentPlanUi = plan;
        planReviewLastPlan = plan;
        planReviewLastText = String.valueOf(state.get("snapshot"));
        planReviewHasReviewerEdits = state.get("comments") instanceof List
                && !((List<?>) state.get("comments")).isEmpty();
        if (state.get("comments") instanceof List) {
            for (Object raw : (List<?>) state.get("comments")) {
                if (raw instanceof Map && ((Map<?, ?>) raw).get("turn") instanceof Number) {
                    planReviewTurn = Math.max(planReviewTurn,
                            ((Number) ((Map<?, ?>) raw).get("turn")).intValue());
                }
            }
        }
        restoringPlanReview = true;
        try {
            showPlanCard(plan);
        } finally {
            restoringPlanReview = false;
        }
    }

    private void removePlanCard() {
        if (planCard != null) {
            cardsPanel.remove(planCard);
            planCard = null;
            ChatCardsLayout.refresh(cardsPanel);
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMapOrNull(Object v) {
        return v instanceof Map ? (Map<String, Object>) v : null;
    }

    /** Delete one FIFO batch of temp paths (self-created images; user-dropped
     *  real files are never in these lists). Best-effort. */
    private static void deleteImageBatch(java.util.List<String> batch) {
        if (batch == null) return;
        for (String p : batch) {
            try {
                java.nio.file.Files.deleteIfExists(java.nio.file.Paths.get(p));
            } catch (Exception ignored) {
                // still open on Windows → deleteOnExit backstop gets it
            }
        }
    }

    /** Delete the OLDEST sent-image batch (the just-completed turn's images —
     *  the CLI inlined them at that turn's start). Leaves later, not-yet-started
     *  messages' images intact. */
    private void deleteOldestSentImageBatch() {
        deleteImageBatch(sentImageBatches.pollFirst());
    }

    /** Delete every remaining sent-image batch (on dispose). */
    private void deleteAllSentImageTemps() {
        java.util.List<String> batch;
        while ((batch = sentImageBatches.pollFirst()) != null) {
            deleteImageBatch(batch);
        }
    }

    private static JLabel htmlLabel(String text) {
        return new JLabel("<html>" + text.replace("\n", "<br>") + "</html>");
    }

    private static String escapeHtml(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    /**
     * §6 persistent context-window indicator. Preferred path (VS Code parity):
     * derive it LOCALLY from the last LLM call's {@code token_usage} + the
     * model's window size learned from ONE {@code cc context --json} probe —
     * the old per-turn probe cold-spawned the CLI after EVERY turn (seconds on
     * Windows). The CLI probe remains the authoritative fallback and fills the
     * window cache. Runs off the EDT; silently no-ops on any failure.
     */
    private void refreshContextIndicator() {
        if (!CcSettings.getInstance().isContextIndicatorEnabled()) {
            SwingUtilities.invokeLater(() -> contextLabel.setText(""));
            return;
        }
        final String sid = conv.sessionId;
        if (sid == null || sid.isEmpty()) return;
        // Local, spawn-free path (called from render() on the EDT — lastCallUsage
        // is EDT-owned): last call's usage IS the live context size.
        IntrospectArgs.ContextStatus local =
                ContextStatus.fromUsage(lastCallUsage, cachedContextWindow);
        if (local != null) {
            contextLabel.setToolTipText(lastCallWindowSource == null
                    ? null : "Window source: " + lastCallWindowSource);
            paintContextStatus(local);
            return;
        }
        final File cwd = project.getBasePath() != null ? new File(project.getBasePath()) : null;
        final Object generation = sessionGeneration;
        final String[] llm = sessionLlm;
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            try {
                List<String> args = IntrospectArgs.build("context", sid, llm[1], llm[0], true);
                String json = AgentChatSession.runCapture(args, cwd, 8000);
                final IntrospectArgs.ContextStatus st = IntrospectArgs.parseContextStatus(json);
                if (st == null) return;
                // Remember the window so later turns derive the status locally.
                SwingUtilities.invokeLater(() -> {
                    if (disposed || sessionGeneration != generation) return;
                    cachedContextWindow = st.window;
                    contextLabel.setToolTipText(null);
                    paintContextStatus(st);
                });
            } catch (Throwable ignored) {
                // best-effort — context line is non-essential
            }
        });
    }

    /** Paint the ⊟ status line (EDT only). */
    private void paintContextStatus(IntrospectArgs.ContextStatus st) {
        contextLabel.setText(" ⊟ context " + human(st.total) + " / "
                + human(st.window) + " (" + st.pct + "%)");
        // JBColor: theme-aware red/gray so the dimmed status line
        // stays readable under Darcula (plain AWT RED is glaring).
        contextLabel.setForeground(st.overflow
                ? com.intellij.ui.JBColor.RED : com.intellij.ui.JBColor.GRAY);
    }

    /** Compact token count: 12345 → "12.3k", 1500000 → "1.5M". */
    private static String human(long n) {
        if (n < 1000) return String.valueOf(n);
        if (n < 1_000_000) return String.format("%.1fk", n / 1000.0);
        return String.format("%.1fM", n / 1_000_000.0);
    }

    // Transcript delegates — rendering/styling/markdown-snap live in ChatTranscript.
    private void append(String s) {
        history.liveChanged();
        transcript.append(s);
    }

    private void appendAssistantDelta(String s) {
        history.liveChanged();
        transcript.appendAssistantDelta(s);
    }

    private void appendThinking(String s) {
        history.liveChanged();
        transcript.appendThinking(s);
    }

    private void appendReasoning(String s) {
        history.liveChanged();
        transcript.appendReasoning(s);
    }

    void appendInfo(String s) {
        SwingUtilities.invokeLater(() -> append(s));
    }

    void clearTranscript() {
        history.reset(false);
        images.clearAll();
    }

    void dispose() {
        InputDispatch pending = pendingInputDispatch;
        if (pending != null) pending.cancel();
        history.dispose();
        questions.detach("Conversation closed; saved answers require review");
        questions.onChange(() -> {});
        questionCards.values().forEach(QuestionFormView::dispose);
        questionCards.clear();
        drafts.dispose();
        if (modeAcknowledgementTimer != null) modeAcknowledgementTimer.stop();
        cancelWorklogHandoff();
        disposed = true; // gates ensureSession + every queued task body
        pendingApprovalGrantCommands.clear();
        invalidateApprovalCards();
        if (currentPlanUi != null && Boolean.TRUE.equals(currentPlanUi.get("active"))) {
            Map<String, Object> previous = PlanReview.findPersistedState(
                    readPersistedPlanReviewStates(), conv.sessionId, conv.id);
            boolean submitted = previous != null
                    && "decision_submitted".equals(String.valueOf(previous.get("status")));
            String planState = String.valueOf(currentPlanUi.get("state"));
            boolean executing = "approved".equals(planState)
                    || "executing".equals(planState);
            boolean terminal = "completed".equals(planState)
                    || "failed".equals(planState) || "rejected".equals(planState);
            String persistStatus = terminal ? planState
                    : submitted ? "decision_submitted" : executing ? "executing" : "draft";
            String persistAction = terminal
                    ? previous == null ? planState : String.valueOf(previous.get("action"))
                    : submitted ? String.valueOf(previous.get("action")) : "";
            persistPlanReviewState(
                    readPlanReviewText(), currentPlanUi,
                    persistStatus, persistAction);
        }
        if (loopTask != null) loopTask.cancel(false);
        loopTask = null;
        sendExecutor.shutdown(); // pending sends may still finish; no new ones
        indexConversation("stopped"); // queued — INDEX_EXECUTOR outlives the view
        AgentChatSession s = liveSession();
        conv.session = null;
        if (s != null) {
            s.stopAndWait(); // independent of a blocked stdin writer
        }
        deleteAllSentImageTemps();
        images.clearAll(); // also delete pending-but-unsent own temp pngs
        if (planReviewFile != null) {
            // deleteOnExit() alone leaked one plan-*.md per conversation for the
            // whole IDE lifetime — delete it now that the tab is gone.
            deletePlanReviewFile(planReviewFile);
            planReviewFile = null;
        }
        planReviewVirtualFile = null;
        planReviewEditorDocument = null;
    }
}
