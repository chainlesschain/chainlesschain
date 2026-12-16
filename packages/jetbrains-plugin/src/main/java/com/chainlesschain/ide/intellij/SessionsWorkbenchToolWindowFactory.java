package com.chainlesschain.ide.intellij;

import com.chainlesschain.ide.AgentChatSession;
import com.chainlesschain.ide.DeliveryWorkflow;
import com.chainlesschain.ide.DeliveryWorkflowController;
import com.chainlesschain.ide.SessionProjection;
import com.chainlesschain.ide.SessionsWorkbench;
import com.chainlesschain.ide.UiEventDiagnostics;
import com.intellij.openapi.Disposable;
import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.fileChooser.FileChooser;
import com.intellij.openapi.fileChooser.FileChooserDescriptor;
import com.intellij.openapi.project.DumbAware;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.Messages;
import com.intellij.openapi.vfs.VirtualFile;
import com.intellij.openapi.wm.ToolWindow;
import com.intellij.openapi.wm.ToolWindowFactory;
import com.intellij.ui.DocumentAdapter;
import com.intellij.ui.SearchTextField;
import com.intellij.ui.components.JBScrollPane;
import com.intellij.ui.content.Content;
import com.intellij.ui.content.ContentFactory;
import com.intellij.ui.table.JBTable;
import com.intellij.util.Alarm;
import org.jetbrains.annotations.NotNull;

import javax.swing.BorderFactory;
import javax.swing.JButton;
import javax.swing.JCheckBox;
import javax.swing.JComboBox;
import javax.swing.JLabel;
import javax.swing.JPanel;
import javax.swing.JScrollPane;
import javax.swing.JTextArea;
import javax.swing.ListSelectionModel;
import javax.swing.event.DocumentEvent;
import javax.swing.table.AbstractTableModel;
import java.awt.BorderLayout;
import java.awt.Dimension;
import java.awt.FlowLayout;
import java.awt.Font;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Existing Sessions Workbench UI over the CLI-owned canonical projection.
 * The IDE does not read supervisor/index/remote state files or transport
 * tokens. Mutations go through CLI commands, and every action is revision
 * checked again immediately before dispatch.
 */
public final class SessionsWorkbenchToolWindowFactory implements ToolWindowFactory, DumbAware {

    static final String TOOL_WINDOW_ID = "ChainlessChain Sessions";

    private static final int REFRESH_MS = 15_000;
    private static final long CLI_TIMEOUT_MS = 15_000;
    private static final long DELIVERY_CLI_TIMEOUT_MS = 30_000;
    @Override
    public void createToolWindowContent(@NotNull Project project, @NotNull ToolWindow toolWindow) {
        Panel panel = new Panel(project, toolWindow);
        Content content = ContentFactory.getInstance().createContent(panel.root, "", false);
        toolWindow.getContentManager().addContent(content);
        panel.startPolling();
    }

    private static final class GroupChoice {
        final String id;
        final String name;

        GroupChoice(String id, String name) {
            this.id = id;
            this.name = name;
        }

        @Override
        public String toString() {
            return name;
        }
    }

    /** A projection read owns its slot until its snapshot has been applied on the EDT. */
    static final class ProjectionRefresh {
        private final AtomicBoolean reading = new AtomicBoolean();
        private boolean refreshAfterAction; // EDT only
        private Long lastConnectedReadNanos; // EDT only

        void recordReadOnEdt(boolean connected, long startedAtNanos) {
            lastConnectedReadNanos = connected ? startedAtNanos : null;
        }

        // Only the periodic poll may wait. Manual refresh, revision checks and
        // post-action reads always go back to the CLI. Count from read start
        // so a slow process or a busy EDT cannot extend the freshness window.
        int pollDelayMs(long nowNanos) {
            if (lastConnectedReadNanos == null) return 0;
            long ageMs = TimeUnit.NANOSECONDS.toMillis(nowNanos - lastConnectedReadNanos);
            return (int) Math.max(0, REFRESH_MS - ageMs);
        }

        boolean beginRead() {
            return reading.compareAndSet(false, true);
        }

        boolean beginOnEdt(boolean actionCompleted) {
            if (beginRead()) return true;
            refreshAfterAction |= actionCompleted;
            return false;
        }

        boolean finishOnEdt() {
            reading.set(false);
            boolean pending = refreshAfterAction;
            refreshAfterAction = false;
            return pending;
        }
    }

    /** The workbench view: search + refresh + table + per-selection actions. */
    private static final class Panel {
        private final Project project;
        private final ToolWindow toolWindow;
        final JPanel root = new JPanel(new BorderLayout(6, 6));

        private final SearchTextField search = new SearchTextField(false);
        private final Model model = new Model();
        private final JBTable table = new JBTable(model);
        private final JLabel note = new JLabel(" ");
        private final Alarm alarm;
        private final ProjectionRefresh projectionRefresh = new ProjectionRefresh();
        private final AtomicBoolean deliveryInFlight = new AtomicBoolean(false);
        private final DeliveryWorkflowController deliveryController;
        private final JTextArea deliveryText = new JTextArea(7, 80);
        private final JTextArea sessionDetail = new JTextArea(4, 80);
        private final JPanel deliveryActions =
                new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
        private final JButton deliverySelectBtn = new JButton("Select state…");
        private final JButton deliveryRefreshBtn = new JButton("Refresh flow");

        private final JButton resumeBtn = new JButton("Dispatch");
        private final JButton attachBtn = new JButton(CcBundle.message("sessions.wb.attach"));
        private final JButton replyBtn = new JButton("Reply");
        private final JButton stopBtn = new JButton(CcBundle.message("sessions.wb.stop"));
        private final JButton logsBtn = new JButton("Peek");
        private final JButton checkpointBtn = new JButton("Checkpoint");
        private final JButton pauseBtn = new JButton("Pause workflow");
        private final JButton workflowResumeBtn = new JButton("Resume workflow");
        private final JButton recoverBtn = new JButton("Recover checkpoints");
        private final JButton recoveryPlanBtn = new JButton("Recovery dry-run");
        private final JCheckBox focusView = new JCheckBox("Focus View");
        private final JComboBox<GroupChoice> groupPicker = new JComboBox<>();
        private final JButton groupMoveBtn = new JButton("Move selected");
        private final JButton groupCreateBtn = new JButton("Create group");
        private final JButton groupRenameBtn = new JButton("Rename group");
        private final JButton groupDeleteBtn = new JButton("Delete group");

        /** Last full (unfiltered) aggregate — filter re-applies locally. */
        private List<SessionsWorkbench.Row> all = new ArrayList<>();
        private volatile SessionProjection.Snapshot projection =
                SessionProjection.parse(null);

        Panel(Project project, ToolWindow toolWindow) {
            this.project = project;
            this.toolWindow = toolWindow;
            Disposable parent = toolWindow.getDisposable();
            this.alarm = new Alarm(Alarm.ThreadToUse.SWING_THREAD, parent);
            this.deliveryController = new DeliveryWorkflowController(
                    args -> AgentChatSession.runCapture(
                            args, projectDirectory(), DELIVERY_CLI_TIMEOUT_MS),
                    path -> Files.readString(
                            Paths.get(path), StandardCharsets.UTF_8));

            JButton refreshBtn = new JButton(CcBundle.message("sessions.wb.refresh"));
            root.getAccessibleContext().setAccessibleName(
                    "ChainlessChain Sessions Workbench");
            root.getAccessibleContext().setAccessibleDescription(
                    "Filter, inspect, and act on CLI-managed sessions");
            search.getTextEditor().getAccessibleContext().setAccessibleName(
                    "Filter sessions");
            search.getTextEditor().getAccessibleContext().setAccessibleDescription(
                    "Filter by session title, workspace, or identifier");
            note.getAccessibleContext().setAccessibleName("Sessions status");
            refreshBtn.getAccessibleContext().setAccessibleName("Refresh sessions");
            refreshBtn.addActionListener(ev -> load());
            search.addDocumentListener(new DocumentAdapter() {
                @Override
                protected void textChanged(@NotNull DocumentEvent e) {
                    applyFilter();
                }
            });

            JPanel actions = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
            actions.add(refreshBtn);
            actions.add(resumeBtn);
            actions.add(attachBtn);
            actions.add(replyBtn);
            actions.add(stopBtn);
            actions.add(logsBtn);
            actions.add(checkpointBtn);
            actions.add(pauseBtn);
            actions.add(workflowResumeBtn);
            actions.add(recoverBtn);
            actions.add(recoveryPlanBtn);
            actions.add(focusView);

            JPanel groupActions = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
            groupActions.add(new JLabel("Group:"));
            groupActions.add(groupPicker);
            groupActions.add(groupMoveBtn);
            groupActions.add(groupCreateBtn);
            groupActions.add(groupRenameBtn);
            groupActions.add(groupDeleteBtn);
            groupPicker.getAccessibleContext().setAccessibleName(
                    "Session group target");
            groupMoveBtn.getAccessibleContext().setAccessibleName(
                    "Move selected sessions to group");
            focusView.getAccessibleContext().setAccessibleName(
                    "Focus View for active session context");
            focusView.addActionListener(ev -> applyFilter());
            groupPicker.addActionListener(ev -> syncButtons());
            groupMoveBtn.addActionListener(ev -> onGroupMove());
            groupCreateBtn.addActionListener(ev -> onGroupCreate());
            groupRenameBtn.addActionListener(ev -> onGroupRename());
            groupDeleteBtn.addActionListener(ev -> onGroupDelete());

            JPanel top = new JPanel(new BorderLayout(6, 6));
            top.add(search, BorderLayout.CENTER);
            JPanel controls = new JPanel(new BorderLayout(6, 2));
            controls.add(actions, BorderLayout.NORTH);
            controls.add(groupActions, BorderLayout.SOUTH);
            top.add(controls, BorderLayout.SOUTH);

            table.setSelectionMode(ListSelectionModel.MULTIPLE_INTERVAL_SELECTION);
            table.setName("chainlesschain.sessions.table");
            table.getAccessibleContext().setAccessibleName(
                    "ChainlessChain sessions table");
            table.getSelectionModel().addListSelectionListener(ev -> syncButtons());
            sessionDetail.setEditable(false);
            sessionDetail.setName("chainlesschain.sessions.detail");
            sessionDetail.getAccessibleContext().setAccessibleName(
                    "ChainlessChain session detail");
            sessionDetail.setLineWrap(true);
            sessionDetail.setWrapStyleWord(true);
            sessionDetail.setFont(new Font(
                    Font.MONOSPACED, Font.PLAIN, sessionDetail.getFont().getSize()));

            resumeBtn.addActionListener(ev -> onResume());
            resumeBtn.setName("chainlesschain.sessions.dispatch");
            resumeBtn.getAccessibleContext().setAccessibleName(
                    "ChainlessChain session dispatch");
            attachBtn.addActionListener(ev -> onAttach());
            attachBtn.getAccessibleContext().setAccessibleName(
                    "Attach to selected session");
            replyBtn.addActionListener(ev -> onReply());
            replyBtn.setName("chainlesschain.sessions.reply");
            replyBtn.getAccessibleContext().setAccessibleName(
                    "ChainlessChain session reply");
            stopBtn.addActionListener(ev -> onStop());
            stopBtn.getAccessibleContext().setAccessibleName(
                    "Stop selected session");
            logsBtn.addActionListener(ev -> onLogs());
            logsBtn.getAccessibleContext().setAccessibleName(
                    "Peek at selected session");
            checkpointBtn.addActionListener(ev -> onCheckpoint());
            checkpointBtn.getAccessibleContext().setAccessibleName(
                    "Checkpoint selected session");
            pauseBtn.addActionListener(ev -> onDynamicWorkflowAction(
                    SessionsWorkbench.ACT_PAUSE, "Pause workflow"));
            pauseBtn.getAccessibleContext().setAccessibleName(
                    "Pause selected dynamic workflow");
            workflowResumeBtn.addActionListener(ev -> onDynamicWorkflowAction(
                    SessionsWorkbench.ACT_WORKFLOW_RESUME, "Resume workflow"));
            workflowResumeBtn.getAccessibleContext().setAccessibleName(
                    "Resume selected dynamic workflow");
            recoverBtn.addActionListener(ev -> onDynamicWorkflowAction(
                    SessionsWorkbench.ACT_RECOVER, "Recover checkpoints"));
            recoverBtn.getAccessibleContext().setAccessibleName(
                    "Recover selected dynamic workflow checkpoints");
            recoveryPlanBtn.addActionListener(ev -> onRecoveryPlan());
            recoveryPlanBtn.getAccessibleContext().setAccessibleName(
                    "Preview dynamic workflow recovery plan");
            syncButtons();

            JPanel deliveryPanel = new JPanel(new BorderLayout(6, 6));
            deliveryPanel.setBorder(BorderFactory.createTitledBorder("Delivery flow"));
            deliveryPanel.getAccessibleContext().setAccessibleName("Delivery flow");
            JPanel deliveryControls = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
            deliveryControls.add(deliverySelectBtn);
            deliveryControls.add(deliveryRefreshBtn);
            deliverySelectBtn.addActionListener(ev -> onDeliverySelect());
            deliverySelectBtn.getAccessibleContext().setAccessibleName(
                    "Select delivery state");
            deliveryRefreshBtn.getAccessibleContext().setAccessibleName(
                    "Refresh delivery flow");
            deliveryRefreshBtn.addActionListener(ev -> {
                String statePath = deliveryController.statePath();
                if (statePath != null) loadDelivery(statePath);
            });
            deliveryText.setEditable(false);
            deliveryText.getAccessibleContext().setAccessibleName(
                    "Delivery flow details");
            deliveryText.setLineWrap(true);
            deliveryText.setWrapStyleWord(true);
            deliveryText.setFont(new Font(
                    Font.MONOSPACED, Font.PLAIN, deliveryText.getFont().getSize()));
            deliveryPanel.add(deliveryControls, BorderLayout.NORTH);
            deliveryPanel.add(new JBScrollPane(deliveryText), BorderLayout.CENTER);
            deliveryPanel.add(deliveryActions, BorderLayout.SOUTH);

            JPanel center = new JPanel(new BorderLayout(6, 6));
            center.add(deliveryPanel, BorderLayout.NORTH);
            center.add(new JBScrollPane(table), BorderLayout.CENTER);
            center.add(new JBScrollPane(sessionDetail), BorderLayout.SOUTH);

            root.add(top, BorderLayout.NORTH);
            root.add(center, BorderLayout.CENTER);
            root.add(note, BorderLayout.SOUTH);
            renderDelivery(null);
        }

        // -------------------------------------------------- refresh loop

        void startPolling() {
            alarm.addRequest(this::tick, 0);
            alarm.addRequest(this::tickDelivery, 0);
        }

        private void tick() {
            int delayMs = projectionRefresh.pollDelayMs(System.nanoTime());
            if (delayMs == 0) {
                if (toolWindow.isVisible()) load();
                delayMs = REFRESH_MS;
            }
            alarm.addRequest(this::tick, delayMs);
        }

        // A projection does not refresh the selected delivery's state.
        private void tickDelivery() {
            if (toolWindow.isVisible()) {
                String deliveryPath = deliveryController.statePath();
                if (deliveryPath != null) loadDelivery(deliveryPath);
            }
            alarm.addRequest(this::tickDelivery, REFRESH_MS);
        }

        /** Read the one CLI-owned projection; failures clear all stale actions. */
        private void load() {
            load(false);
        }

        private void load(boolean actionCompleted) {
            if (!projectionRefresh.beginOnEdt(actionCompleted)) return;
            File cwd = projectDirectory();
            ApplicationManager.getApplication().executeOnPooledThread(() -> readProjection(cwd));
        }

        private void readProjection(File cwd) {
            final long startedAtNanos = System.nanoTime();
            SessionProjection.Snapshot next;
            try {
                String out = AgentChatSession.runCapture(
                        projectionArgs(),
                        cwd, CLI_TIMEOUT_MS);
                next = SessionProjection.parse(out);
            } catch (Throwable error) {
                next = SessionProjection.parse(null);
            }
            final SessionProjection.Snapshot parsed = next;
            final List<SessionsWorkbench.Row> rows =
                    SessionsWorkbench.projectionRows(parsed);
            ApplicationManager.getApplication().invokeLater(() -> {
                try {
                    projection = parsed;
                    all = rows;
                    syncGroups(parsed);
                    applyFilter();
                    projectionRefresh.recordReadOnEdt(parsed.connected, startedAtNanos);
                    if (!parsed.connected) {
                        note.setText("Session projection unavailable: " + parsed.error);
                    }
                } finally {
                    if (projectionRefresh.finishOnEdt()) {
                        load();
                    }
                }
            });
        }

        private void applyFilter() {
            Set<String> keepIds = selectedIds();
            List<SessionsWorkbench.Row> source = focusView.isSelected()
                    ? SessionsWorkbench.focusRows(all) : all;
            model.setRows(SessionsWorkbench.filter(source, search.getText()));
            table.clearSelection();
            for (int i = 0; i < model.rows.size(); i++) {
                if (keepIds.contains(model.rows.get(i).id)) {
                    table.getSelectionModel().addSelectionInterval(i, i);
                }
            }
            long recoveryAttention = all.stream()
                    .filter(row -> row.detail.contains("recovery ")).count();
            String count = CcBundle.message("sessions.wb.count",
                    model.rows.size(), all.size());
            note.setText(recoveryAttention > 0
                    ? count + " · " + recoveryAttention
                            + " workflow recovery notice(s); no unattended mutation"
                    : count);
            syncButtons();
        }

        private void syncGroups(SessionProjection.Snapshot snapshot) {
            String keep = selectedGroupId();
            groupPicker.removeAllItems();
            groupPicker.addItem(new GroupChoice("ungrouped", "Ungrouped"));
            for (SessionProjection.Group group : snapshot.groups) {
                groupPicker.addItem(new GroupChoice(group.id, group.name));
            }
            for (int i = 0; i < groupPicker.getItemCount(); i++) {
                if (groupPicker.getItemAt(i).id.equals(keep)) {
                    groupPicker.setSelectedIndex(i);
                    return;
                }
            }
            groupPicker.setSelectedIndex(0);
        }

        // ------------------------------------------------------ selection

        private File projectDirectory() {
            return project.getBasePath() == null
                    ? null : new File(project.getBasePath());
        }

        private void onDeliverySelect() {
            String statePath = chooseDeliveryFile(
                    "Select a CLI delivery-flow state snapshot",
                    "The IDE reads the projection through cc artifacts delivery-project; "
                            + "it does not mutate the selected JSON directly.");
            if (statePath != null) loadDelivery(statePath);
        }

        private String chooseDeliveryFile(String title, String description) {
            FileChooserDescriptor descriptor =
                    new FileChooserDescriptor(true, false, false, false, false, false)
                            .withTitle(title)
                            .withDescription(description);
            VirtualFile chosen = FileChooser.chooseFile(descriptor, project, null);
            return chosen == null ? null : chosen.getPath();
        }

        private void loadDelivery(String statePath) {
            if (statePath == null || !deliveryInFlight.compareAndSet(false, true)) return;
            renderDelivery(null);
            ApplicationManager.getApplication().executeOnPooledThread(() -> {
                String failure = null;
                try {
                    deliveryController.load(statePath);
                } catch (Throwable error) {
                    deliveryController.invalidate(statePath);
                    failure = "Delivery flow unavailable: " + deliveryError(error);
                }
                final String message = failure;
                ApplicationManager.getApplication().invokeLater(() -> {
                    deliveryInFlight.set(false);
                    renderDelivery(message);
                });
            });
        }

        private void onDeliveryRequest(String action) {
            if (deliveryInFlight.get()) return;
            final DeliveryWorkflowController.Confirmation token;
            try {
                token = deliveryController.previewRequest(action);
            } catch (Throwable error) {
                renderDelivery("Delivery request rejected: " + deliveryError(error));
                return;
            }
            int confirmed = Messages.showYesNoDialog(
                    project,
                    "Request \"" + DeliveryWorkflow.actionLabel(token.action)
                            + "\" for " + token.flowId + " at revision "
                            + token.expectedRevision + "? This records a pending "
                            + "coordinator effect only; it does not run PR, CI, merge, "
                            + "or archive operations.",
                    "Confirm Delivery Request",
                    "Request effect", "Cancel", null);
            if (confirmed != Messages.YES) return;
            runDeliveryOperation(
                    () -> deliveryController.confirmRequest(token),
                    "Pending delivery request recorded: " + token.action);
        }

        private void onDeliverySettlement() {
            if (deliveryInFlight.get()) return;
            String resultPath = chooseDeliveryFile(
                    "Select an effect-bound delivery result envelope",
                    "The result JSON must name the exact pending effect. The CLI "
                            + "re-checks the flow revision and state digest before settling.");
            if (resultPath == null || !deliveryInFlight.compareAndSet(false, true)) return;
            renderDelivery(null);
            ApplicationManager.getApplication().executeOnPooledThread(() -> {
                DeliveryWorkflowController.Confirmation preview = null;
                String failure = null;
                try {
                    preview = deliveryController.previewSettlement(resultPath);
                } catch (Throwable error) {
                    failure = "Delivery settlement rejected: " + deliveryError(error);
                }
                final DeliveryWorkflowController.Confirmation token = preview;
                final String message = failure;
                ApplicationManager.getApplication().invokeLater(() -> {
                    deliveryInFlight.set(false);
                    renderDelivery(message);
                    if (token == null) return;
                    int confirmed = Messages.showYesNoDialog(
                            project,
                            "Settle the pending " + token.action + " request at revision "
                                    + token.expectedRevision + " with effect "
                                    + token.expectedEffectId + "? The CLI will re-check the "
                                    + "state, effect ID, and unchanged result before settling.",
                            "Confirm Delivery Settlement",
                            "Settle exact effect", "Cancel", null);
                    if (confirmed == Messages.YES) {
                        runDeliveryOperation(
                                () -> deliveryController.confirmSettlement(token),
                                "Delivery effect settled: " + token.action);
                    }
                });
            });
        }

        private void runDeliveryOperation(
                DeliveryOperation operation, String successMessage) {
            if (!deliveryInFlight.compareAndSet(false, true)) return;
            renderDelivery(null);
            ApplicationManager.getApplication().executeOnPooledThread(() -> {
                String failure = null;
                try {
                    operation.run();
                } catch (Throwable error) {
                    deliveryController.invalidate(deliveryController.statePath());
                    failure = "Delivery action rejected: " + deliveryError(error);
                }
                final String message = failure;
                ApplicationManager.getApplication().invokeLater(() -> {
                    deliveryInFlight.set(false);
                    renderDelivery(message);
                    note.setText(message == null ? successMessage : message);
                });
            });
        }

        private void renderDelivery(String error) {
            boolean busy = deliveryInFlight.get();
            String statePath = deliveryController.statePath();
            Map<String, Object> current = deliveryController.projection();
            String rendered = DeliveryWorkflow.render(current, statePath);
            deliveryText.setText(error == null ? rendered : error + "\n\n" + rendered);
            deliveryText.setCaretPosition(0);
            deliverySelectBtn.setEnabled(!busy);
            deliveryRefreshBtn.setEnabled(!busy && statePath != null);
            deliveryActions.removeAll();
            if (!busy && current != null) {
                for (String action : DeliveryWorkflow.availableActions(current)) {
                    JButton request = new JButton(
                            "Request: " + DeliveryWorkflow.actionLabel(action));
                    request.getAccessibleContext().setAccessibleName(
                            "Request delivery action: "
                                    + DeliveryWorkflow.actionLabel(action));
                    request.addActionListener(ev -> onDeliveryRequest(action));
                    deliveryActions.add(request);
                }
                if (DeliveryWorkflow.pendingEffect(current) != null) {
                    JButton settle = new JButton("Settle from result JSON…");
                    settle.getAccessibleContext().setAccessibleName(
                            "Settle delivery action from result JSON");
                    settle.addActionListener(ev -> onDeliverySettlement());
                    deliveryActions.add(settle);
                }
            }
            deliveryActions.revalidate();
            deliveryActions.repaint();
        }

        private static String deliveryError(Throwable error) {
            String message = error == null || error.getMessage() == null
                    ? String.valueOf(error) : error.getMessage();
            message = message.replace('\r', ' ').replace('\n', ' ').trim();
            return message.length() <= 400 ? message : message.substring(0, 400);
        }

        @FunctionalInterface
        private interface DeliveryOperation {
            void run() throws Exception;
        }

        private SessionsWorkbench.Row selected() {
            if (table.getSelectedRowCount() != 1) return null;
            int i = table.getSelectedRow();
            if (i < 0) return null;
            int m = table.convertRowIndexToModel(i);
            return m >= 0 && m < model.rows.size() ? model.rows.get(m) : null;
        }

        private String selectedId() {
            SessionsWorkbench.Row r = selected();
            return r == null ? null : r.id;
        }

        private Set<String> selectedIds() {
            Set<String> ids = new LinkedHashSet<String>();
            for (int view : table.getSelectedRows()) {
                int row = table.convertRowIndexToModel(view);
                if (row >= 0 && row < model.rows.size()) {
                    ids.add(model.rows.get(row).id);
                }
            }
            return ids;
        }

        private String selectedGroupId() {
            Object value = groupPicker.getSelectedItem();
            return value instanceof GroupChoice ? ((GroupChoice) value).id : "ungrouped";
        }

        private void syncButtons() {
            SessionsWorkbench.Row r = selected();
            List<String> acts = r == null ? List.of() : r.actions;
            resumeBtn.setEnabled(acts.contains(SessionsWorkbench.ACT_DISPATCH));
            attachBtn.setEnabled(acts.contains(SessionsWorkbench.ACT_ATTACH));
            replyBtn.setEnabled(acts.contains(SessionsWorkbench.ACT_REPLY));
            stopBtn.setEnabled(acts.contains(SessionsWorkbench.ACT_STOP));
            logsBtn.setEnabled(acts.contains(SessionsWorkbench.ACT_PEEK));
            checkpointBtn.setEnabled(acts.contains(SessionsWorkbench.ACT_CHECKPOINT));
            pauseBtn.setEnabled(acts.contains(SessionsWorkbench.ACT_PAUSE));
            workflowResumeBtn.setEnabled(
                    acts.contains(SessionsWorkbench.ACT_WORKFLOW_RESUME));
            recoverBtn.setEnabled(acts.contains(SessionsWorkbench.ACT_RECOVER));
            boolean groupsReady = projection.groupsConnected
                    && !projection.groupRevision.isEmpty();
            groupCreateBtn.setEnabled(groupsReady);
            groupMoveBtn.setEnabled(groupsReady && !selectedIds().isEmpty());
            boolean concreteGroup = groupsReady
                    && !"ungrouped".equals(selectedGroupId());
            groupRenameBtn.setEnabled(concreteGroup);
            groupDeleteBtn.setEnabled(concreteGroup);
            sessionDetail.setText(r == null ? "Select a session to inspect its "
                    + "canonical owner, worktree, input, artifact and PR bindings."
                    : SessionsWorkbench.describe(r, System.currentTimeMillis()));
            sessionDetail.setCaretPosition(0);
        }

        private SessionsWorkbench.Row selectedFor(String action) {
            SessionsWorkbench.Row row = selected();
            if (row != null && SessionProjection.preview(
                    projection, row.id, action, row.projectionRevision,
                    row.itemRevision) != null) {
                return row;
            }
            note.setText("Session data is disconnected or stale; action was not sent.");
            load();
            return null;
        }

        // -------------------------------------------------------- actions

        private SessionProjection.Group selectedGroup() {
            String id = selectedGroupId();
            for (SessionProjection.Group group : projection.groups) {
                if (group.id.equals(id)) return group;
            }
            return null;
        }

        private void runGroupMutation(List<String> command) {
            final String expectedRevision = projection.groupRevision;
            if (!projection.groupsConnected || expectedRevision.isEmpty()) {
                note.setText("Session groups are unavailable; refresh before retrying.");
                return;
            }
            final File cwd = projectDirectory();
            final List<String> args = new ArrayList<String>(command);
            args.add("--expected-revision");
            args.add(expectedRevision);
            args.add("--json");
            ApplicationManager.getApplication().executeOnPooledThread(() -> {
                try {
                    String out = AgentChatSession.runCapture(args, cwd, CLI_TIMEOUT_MS);
                    afterAction(out == null || out.isEmpty()
                            ? "Session group mutation returned no result"
                            : "Session groups updated at " + expectedRevision);
                } catch (Throwable error) {
                    afterAction("Session group mutation rejected: "
                            + deliveryError(error));
                }
            });
        }

        private void onGroupCreate() {
            String name = Messages.showInputDialog(project,
                    "Name the new session group (1-80 characters)",
                    "Create Session Group", null);
            if (name == null || name.trim().isEmpty()
                    || name.trim().length() > 80) return;
            runGroupMutation(List.of(
                    "session", "group", "create", name.trim()));
        }

        private void onGroupRename() {
            SessionProjection.Group group = selectedGroup();
            if (group == null) return;
            String name = Messages.showInputDialog(project,
                    "Rename session group", "Rename Session Group", null,
                    group.name, null);
            if (name == null || name.trim().isEmpty()
                    || name.trim().length() > 80
                    || group.name.equals(name.trim())) return;
            runGroupMutation(List.of(
                    "session", "group", "rename", group.id, name.trim()));
        }

        private void onGroupDelete() {
            SessionProjection.Group group = selectedGroup();
            if (group == null) return;
            int answer = Messages.showYesNoDialog(project,
                    "Delete group “" + group.name
                            + "”? Its sessions become ungrouped.",
                    "Delete Session Group", null);
            if (answer == Messages.YES) {
                runGroupMutation(List.of(
                        "session", "group", "delete", group.id));
            }
        }

        private void onGroupMove() {
            Set<String> ids = selectedIds();
            if (ids.isEmpty() || ids.size() > 256) return;
            List<String> args = new ArrayList<String>(List.of(
                    "session", "group", "move", selectedGroupId()));
            args.addAll(ids);
            runGroupMutation(args);
        }

        private void onResume() {
            SessionsWorkbench.Row r = selectedFor(SessionsWorkbench.ACT_DISPATCH);
            if (r == null) return;
            if (SessionsWorkbench.KIND_BACKGROUND.equals(r.kind)) {
                // Finished background agent → cc daemon resume <id> <prompt>.
                String prompt = Messages.showInputDialog(project,
                        CcBundle.message("sessions.wb.resume.ask"),
                        CcBundle.message("sessions.wb.resume"), null);
                if (prompt == null || prompt.trim().isEmpty()) return;
                cliPreviewAction(r, SessionsWorkbench.ACT_DISPATCH,
                        prompt.trim(), false);
                return;
            }
            // chat/ide → resume in a new chat tab (deep-link take-over path).
            hostPreviewAction(r, SessionsWorkbench.ACT_DISPATCH);
        }

        private void onAttach() {
            SessionsWorkbench.Row r = selectedFor(SessionsWorkbench.ACT_ATTACH);
            if (r != null) terminalPreviewAction(r, SessionsWorkbench.ACT_ATTACH);
        }

        private void onReply() {
            SessionsWorkbench.Row r = selectedFor(SessionsWorkbench.ACT_REPLY);
            if (r == null) return;
            String prompt = Messages.showInputDialog(project,
                    "Reply to this waiting background session",
                    "Reply to Session", null);
            if (prompt == null || prompt.trim().isEmpty()) return;
            cliPreviewAction(r, SessionsWorkbench.ACT_REPLY,
                    prompt.trim(), false);
        }

        private void onStop() {
            SessionsWorkbench.Row r = selectedFor(SessionsWorkbench.ACT_STOP);
            if (r != null) {
                cliPreviewAction(r, SessionsWorkbench.ACT_STOP, null, false);
            }
        }

        private void onLogs() {
            SessionsWorkbench.Row r = selectedFor(SessionsWorkbench.ACT_PEEK);
            if (r != null) {
                cliPreviewAction(r, SessionsWorkbench.ACT_PEEK, null, true);
            }
        }

        private void onCheckpoint() {
            SessionsWorkbench.Row r = selectedFor(SessionsWorkbench.ACT_CHECKPOINT);
            if (r != null) {
                cliPreviewAction(r, SessionsWorkbench.ACT_CHECKPOINT, null, false);
            }
        }

        private void onDynamicWorkflowAction(String action, String label) {
            SessionsWorkbench.Row r = selectedFor(action);
            if (r == null) return;
            int answer = Messages.showYesNoDialog(project,
                    label + " for " + r.sourceId + " at runtime revision "
                            + r.itemRevision + "? The CLI will re-check the exact "
                            + "runtime revision before changing durable state.",
                    label, null);
            if (answer == Messages.YES) {
                cliPreviewAction(r, action, null, false);
            }
        }

        private void onRecoveryPlan() {
            final File cwd = projectDirectory();
            ApplicationManager.getApplication().executeOnPooledThread(() -> {
                try {
                    List<String> args = new ArrayList<String>(List.of(
                            "cowork", "workflow", "runtime-recovery-plan", "--json"));
                    if (project.getBasePath() != null) {
                        args.add("--cwd");
                        args.add(project.getBasePath());
                    }
                    String out = AgentChatSession.runCapture(
                            args, cwd, CLI_TIMEOUT_MS);
                    ApplicationManager.getApplication().invokeLater(() ->
                            showTextDialog("Dynamic workflow recovery dry-run",
                                    out == null || out.isEmpty() ? "Unavailable" : out));
                } catch (Throwable error) {
                    afterAction("Recovery dry-run failed: " + error.getMessage());
                }
            });
        }

        // -------------------------------------------------------- helpers

        private List<String> projectionArgs() {
            List<String> args = new ArrayList<String>(List.of(
                    "session", "projection", "--json", "-n",
                    String.valueOf(SessionsWorkbench.DEFAULT_LIST_LIMIT)));
            if (project.getBasePath() != null) {
                args.add("--cwd");
                args.add(project.getBasePath());
            }
            return args;
        }

        private SessionProjection.ActionPreview freshPreview(
                SessionProjection.Snapshot rendered,
                SessionsWorkbench.Row row, String action, File cwd) {
            try {
                String out = AgentChatSession.runCapture(
                        projectionArgs(), cwd, CLI_TIMEOUT_MS);
                SessionProjection.Snapshot current = SessionProjection.parse(out);
                return SessionProjection.recheck(rendered, current,
                        row.id, action, row.projectionRevision,
                        row.itemRevision);
            } catch (Throwable error) {
                return null;
            }
        }

        private static boolean safeTerminalArgs(List<String> args) {
            if (args == null || args.isEmpty() || args.size() > 32) return false;
            for (String arg : args) {
                if (arg == null || arg.indexOf('\0') >= 0
                        || arg.indexOf('\r') >= 0 || arg.indexOf('\n') >= 0) {
                    return false;
                }
            }
            return true;
        }

        private void terminalPreviewAction(SessionsWorkbench.Row row, String action) {
            final SessionProjection.Snapshot rendered = projection;
            final File cwd = project.getBasePath() != null
                    ? new File(project.getBasePath()) : null;
            ApplicationManager.getApplication().executeOnPooledThread(() -> {
                SessionProjection.ActionPreview preview =
                        freshPreview(rendered, row, action, cwd);
                List<String> args = preview == null ? List.of()
                        : preview.materialize(null);
                if (preview == null || !"terminal".equals(preview.executor)
                        || !safeTerminalArgs(args)) {
                    afterAction("Session data changed; terminal action was not sent.");
                    return;
                }
                ApplicationManager.getApplication().invokeLater(() ->
                        openPreviewTerminal(args));
            });
        }

        private void openPreviewTerminal(List<String> args) {
            String dir = project.getBasePath() != null
                    ? project.getBasePath() : System.getProperty("user.home");
            StringBuilder command = new StringBuilder(
                    shellToken(AgentChatSession.resolveBinary()));
            for (String arg : args) command.append(' ').append(shellToken(arg));
            try {
                TerminalLauncher.run(project, dir, "ChainlessChain Session",
                        command.toString());
            } catch (Throwable error) {
                Messages.showInfoMessage(project,
                        "Run in a terminal: " + command,
                        CcBundle.message("sessions.wb.title"));
            }
        }

        private void hostPreviewAction(SessionsWorkbench.Row row, String action) {
            final SessionProjection.Snapshot rendered = projection;
            final File cwd = project.getBasePath() != null
                    ? new File(project.getBasePath()) : null;
            ApplicationManager.getApplication().executeOnPooledThread(() -> {
                SessionProjection.ActionPreview preview =
                        freshPreview(rendered, row, action, cwd);
                if (preview == null || !"host".equals(preview.executor)) {
                    afterAction("Session data changed; host action was not sent.");
                    return;
                }
                ApplicationManager.getApplication().invokeLater(() ->
                        ChatToolWindowFactory.onPanel(project,
                                panel -> panel.resumeSession(row.sourceId)));
            });
        }

        private static String shellToken(String value) {
            String text = value == null ? "" : value;
            if (File.separatorChar == '\\') {
                return "\"" + text.replace("\"", "\"\"") + "\"";
            }
            return "'" + text.replace("'", "'\"'\"'") + "'";
        }

        private void cliPreviewAction(SessionsWorkbench.Row row,
                String action, String prompt, boolean showOutput) {
            final SessionProjection.Snapshot rendered = projection;
            final File cwd = project.getBasePath() != null
                    ? new File(project.getBasePath()) : null;
            final Instant acceptedAt = System.getProperty(UiEventDiagnostics.PROPERTY, "").isBlank()
                    ? null : Instant.now();
            final long accepted = System.nanoTime();
            ApplicationManager.getApplication().executeOnPooledThread(() -> {
                long workerStarted = System.nanoTime();
                SessionProjection.ActionPreview preview =
                        freshPreview(rendered, row, action, cwd);
                List<String> args = preview == null ? List.of()
                        : preview.materialize(prompt);
                if (preview == null || !"cli".equals(preview.executor)
                        || args.isEmpty()) {
                    afterAction("Session data changed; action was not sent.");
                    return;
                }
                long commandStarted = System.nanoTime();
                String out = AgentChatSession.runSessionAction(args, cwd, CLI_TIMEOUT_MS);
                long commandFinished = System.nanoTime();
                boolean readOnThisWorker = false;
                if (showOutput) {
                    final String text = out == null || out.isEmpty()
                            ? "Unavailable" : out;
                    ApplicationManager.getApplication().invokeLater(() ->
                            showTextDialog("Session " + row.sourceId, text));
                } else {
                    String result = out == null || out.isEmpty()
                            ? "cc " + String.join(" ", args) + " failed"
                            : firstLine(out.trim());
                    readOnThisWorker = projectionRefresh.beginRead();
                    if (readOnThisWorker) {
                        ApplicationManager.getApplication().invokeLater(() -> note.setText(result));
                    } else {
                        afterAction(result);
                    }
                }
                // Queue the UI update before writing optional host diagnostics.
                if (acceptedAt != null) {
                    UiEventDiagnostics.record(UiEventDiagnostics.Stage.WORKBENCH_ACTION_TIMING,
                            Map.of("type", action, "acceptedAt", acceptedAt,
                                    "queueMs", TimeUnit.NANOSECONDS.toMillis(workerStarted - accepted),
                                    "previewMs", TimeUnit.NANOSECONDS.toMillis(commandStarted - workerStarted),
                                    "commandMs", TimeUnit.NANOSECONDS.toMillis(commandFinished - commandStarted)),
                            null, null, null);
                }
                if (readOnThisWorker) readProjection(cwd);
            });
        }

        /** Post an action result to the note line and reload (any thread). */
        private void afterAction(String result) {
            ApplicationManager.getApplication().invokeLater(() -> {
                note.setText(result);
                load(true);
            });
        }

        private void showTextDialog(String title, String text) {
            JTextArea area = new JTextArea(text, 24, 96);
            area.setEditable(false);
            area.setFont(new Font(Font.MONOSPACED, Font.PLAIN, area.getFont().getSize()));
            JScrollPane scroll = new JScrollPane(area);
            scroll.setPreferredSize(new Dimension(860, 460));
            com.intellij.openapi.ui.DialogBuilder b =
                    new com.intellij.openapi.ui.DialogBuilder(project);
            b.setTitle(title);
            b.setCenterPanel(scroll);
            b.addCloseButton();
            b.show();
        }

        private static String firstLine(String s) {
            int nl = s.indexOf('\n');
            return nl >= 0 ? s.substring(0, nl) : s;
        }
    }

    /** Read-only table model over the filtered unified rows. */
    private static final class Model extends AbstractTableModel {
        List<SessionsWorkbench.Row> rows = new ArrayList<>();
        // Columns precomputed once per setRows — getValueAt is called 5×/row on
        // every repaint, so calling toColumns() there recomputed all columns per
        // cell. The "updated" column is relative time, refreshed on the panel's
        // 15s tick (which rebuilds this model), so per-setRows caching is fine.
        private List<String[]> cols = new ArrayList<>();

        private static final String[] HEADERS = {
                CcBundle.message("sessions.wb.col.kind"),
                CcBundle.message("sessions.wb.col.title"),
                CcBundle.message("sessions.wb.col.status"),
                CcBundle.message("sessions.wb.col.workspace"),
                CcBundle.message("sessions.wb.col.updated"),
        };

        void setRows(List<SessionsWorkbench.Row> next) {
            rows = next == null ? new ArrayList<>() : next;
            long now = System.currentTimeMillis();
            List<String[]> c = new ArrayList<>(rows.size());
            for (SessionsWorkbench.Row r : rows) c.add(SessionsWorkbench.toColumns(r, now));
            cols = c;
            fireTableDataChanged();
        }

        @Override public int getRowCount() { return rows.size(); }
        @Override public int getColumnCount() { return SessionsWorkbench.COLUMN_COUNT; }
        @Override public String getColumnName(int c) { return HEADERS[c]; }
        @Override public boolean isCellEditable(int r, int c) { return false; }

        @Override
        public Object getValueAt(int r, int c) {
            if (r < 0 || r >= cols.size()) return "";
            String[] cells = cols.get(r);
            return c >= 0 && c < cells.length ? cells[c] : "";
        }
    }
}
