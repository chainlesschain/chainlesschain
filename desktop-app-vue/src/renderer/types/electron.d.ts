/**
 * Electron API 类型定义
 *
 * @description 定义 window.electronAPI 的类型
 */

import type {} from "./ipc.d";
import type { ApprovalDecision } from "../../../../packages/agent-sdk/src/generated/app-protocol";

export type CodingAgentApprovalDecision = ApprovalDecision;

// ==================== Electron API 接口 ====================

/**
 * U-Key API
 */
export interface UKeyAPI {
  detect(): Promise<{ detected: boolean; deviceInfo?: any }>;
  verifyPIN(pin: string): Promise<{ success: boolean; error?: string }>;
  getPublicKey(): Promise<{ publicKey: string }>;
  sign(data: string): Promise<{ signature: string }>;
  encrypt(data: string): Promise<{ encrypted: string }>;
  decrypt(encrypted: string): Promise<{ decrypted: string }>;
}

/**
 * 认证 API
 */
export interface AuthAPI {
  verifyPassword(
    username: string,
    password: string,
  ): Promise<{ success: boolean; token?: string; error?: string }>;
  logout(): Promise<void>;
  getSession(): Promise<{ user?: any; isAuthenticated: boolean }>;
}

/**
 * 数据库 API
 */
export interface DatabaseAPI {
  getKnowledgeItems(): Promise<any[]>;
  getKnowledgeItemById(id: string): Promise<any>;
  addKnowledgeItem(item: any): Promise<{ id: string }>;
  updateKnowledgeItem(id: string, updates: any): Promise<void>;
  deleteKnowledgeItem(id: string): Promise<void>;
  searchKnowledgeItems(query: string): Promise<any[]>;
  query(sql: string, params?: any[]): Promise<any[]>;
  run(
    sql: string,
    params?: any[],
  ): Promise<{ changes: number; lastInsertRowid: number }>;
}

/**
 * LLM API
 */
export interface LLMAPI {
  checkStatus(): Promise<{ available: boolean; model?: string }>;
  query(
    prompt: string,
    context?: any,
  ): Promise<{ response: string; usage?: any }>;
  chat(
    messages: any[],
    options?: any,
  ): Promise<{ response: string; usage?: any }>;
  streamChat(messages: any[], options?: any): Promise<void>;
  cancelStream(): Promise<void>;
}

/**
 * Git API
 */
export interface GitAPI {
  status(): Promise<{ files: any[]; branch: string }>;
  commit(message: string): Promise<void>;
  push(): Promise<void>;
  pull(): Promise<void>;
  log(count?: number): Promise<any[]>;
}

/**
 * 系统 API
 */
export interface SystemAPI {
  getVersion(): Promise<string>;
  minimize(): void;
  maximize(): void;
  close(): void;
  isMaximized(): Promise<boolean>;
  openExternal(url: string): Promise<void>;
  showItemInFolder(path: string): void;
  getPath(name: string): Promise<string>;
  getPlatform(): Promise<string>;
}

/**
 * 文件 API
 */
export interface FileAPI {
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  mkdir(path: string): Promise<void>;
  readdir(path: string): Promise<string[]>;
  unlink(path: string): Promise<void>;
  stat(
    path: string,
  ): Promise<{ size: number; mtime: Date; isDirectory: boolean }>;
  selectFile(options?: {
    filters?: any[];
    multiple?: boolean;
  }): Promise<string | string[] | null>;
  selectDirectory(): Promise<string | null>;
  saveFile(options?: {
    defaultPath?: string;
    filters?: any[];
  }): Promise<string | null>;
}

/**
 * 对话框 API
 */
export interface DialogAPI {
  showMessage(options: {
    type?: string;
    title?: string;
    message: string;
    buttons?: string[];
  }): Promise<number>;
  showError(title: string, content: string): Promise<void>;
  showInfo(title: string, content: string): Promise<void>;
  showConfirm(title: string, message: string): Promise<boolean>;
}

/**
 * 剪贴板 API
 */
export interface ClipboardAPI {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
  readImage(): Promise<string | null>;
  writeImage(dataUrl: string): Promise<void>;
}

/**
 * 通知 API
 */
export interface NotificationAPI {
  show(options: { title: string; body: string; icon?: string }): Promise<void>;
  getAll(): Promise<any[]>;
  markAsRead(id: string): Promise<void>;
  clearAll(): Promise<void>;
}

/**
 * 项目 API
 */
export interface ProjectAPI {
  getAll(userId?: string): Promise<any[] | { projects: any[]; total: number }>;
  getById(id: string): Promise<any>;
  create(project: any): Promise<{ id: string }>;
  update(id: string, updates: any): Promise<void>;
  delete(id: string): Promise<void>;
  sync(userId: string): Promise<void>;
  getFiles(projectId: string): Promise<any[] | { files: any[] }>;
  createStream(data: any, callbacks: any): Promise<any>;
}

/**
 * 模板 API
 */
export interface TemplateAPI {
  getAll(
    filters?: any,
  ): Promise<{ success: boolean; templates?: any[]; error?: string }>;
  getById(
    id: string,
  ): Promise<{ success: boolean; template?: any; error?: string }>;
  create(
    template: any,
  ): Promise<{ success: boolean; template?: any; id?: string; error?: string }>;
  update(
    id: string,
    updates: any,
  ): Promise<{ success: boolean; template?: any; error?: string }>;
  delete(id: string): Promise<{ success: boolean; error?: string }>;
  recordUsage(
    templateId: string,
    userId?: string,
    projectId?: string,
    variables?: any,
  ): Promise<{ success: boolean; error?: string }>;
  search(
    query: string,
    filters?: any,
  ): Promise<{ success: boolean; templates?: any[]; error?: string }>;
  renderPrompt(
    id: string,
    vars: any,
  ): Promise<{ success: boolean; renderedPrompt?: string; error?: string }>;
  duplicate(
    id: string,
    newName?: string,
  ): Promise<{ success: boolean; template?: any; error?: string }>;
  getStats(): Promise<any>;
}

/**
 * 聊天 API
 */
export interface ChatAPI {
  getSessions(): Promise<any[]>;
  getSession(id: string): Promise<any>;
  createSession(options?: any): Promise<{ id: string }>;
  deleteSession(id: string): Promise<void>;
  getMessages(sessionId: string): Promise<any[]>;
  sendMessage(sessionId: string, message: string): Promise<any>;
}

export interface ConversationAPI {
  create(conversationData: any): Promise<any>;
  get(conversationId: string): Promise<any>;
  getByProject(projectId: string): Promise<any>;
  getRecent(options?: any): Promise<any>;
  getAll(options?: any): Promise<any>;
  update(conversationId: string, updates: any): Promise<any>;
  delete(conversationId: string): Promise<any>;
  createMessage(messageData: any): Promise<any>;
  addMessage(conversationId: string, messageData: any): Promise<any>;
  updateMessage(updateData: any): Promise<any>;
  getMessages(conversationId: string, options?: any): Promise<any>;
  deleteMessage(messageId: string): Promise<any>;
  clearMessages(conversationId: string): Promise<any>;
  agentChat(chatData: any): Promise<any>;
}

export interface CodingAgentEvent {
  id: string;
  type: string;
  timestamp: string;
  sessionId?: string | null;
  requestId?: string | null;
  payload: any;
}

export interface CodingAgentPendingQuestion {
  sessionId: string;
  requestId: string;
  turnId?: string | null;
  toolUseId?: string | null;
  binding?: unknown;
  receivedAt?: string;
  expiresAt?: number | null;
}

export interface CodingAgentPermissionGrant {
  capability: string;
  scope: string;
  expiresAt?: string;
}

export interface CodingAgentPendingApproval {
  sessionId: string;
  requestId: string;
  binding?: string | null;
  tool?: string | null;
  command?: string | null;
  risk?: string | null;
  rule?: string | null;
  question?: string | null;
  requestedPermissions: CodingAgentPermissionGrant[];
  receivedAt?: string;
  status?: "pending" | "settling";
}

export interface CodingAgentApprovalGrant {
  grantId: string;
  lifetime: "turn" | "session";
  permission: CodingAgentPermissionGrant;
  binding: string;
  grantedAt: string;
  turnId?: string | null;
}

export interface CodingAgentToolDescriptor {
  name: string;
  description: string;
  inputSchema?: any;
  isReadOnly: boolean;
  riskLevel: "low" | "medium" | "high";
  source: string;
  managedMetadata?: any;
}

export interface CodingAgentToolSummary {
  totalTools: number;
  toolsByRisk: {
    low: string[];
    medium: string[];
    high: string[];
  };
  toolsBySource?: Record<string, string[]>;
  managedToolSupport: boolean;
}

export interface CodingAgentPermissionPolicy {
  planModeRules: {
    low: string;
    medium: string;
    high: string;
  };
  toolsByRisk: {
    low: string[];
    medium: string[];
    high: string[];
  };
  toolsBySource?: Record<string, string[]>;
}

export interface CodingAgentPermissionRules {
  allow: string[];
  ask: string[];
  deny: string[];
  sources?: Record<string, string>;
  files?: string[];
  managed?: Record<string, any> | null;
}

export interface CodingAgentSessionState {
  sessionId: string;
  status: string;
  provider?: string | null;
  model?: string | null;
  projectRoot?: string | null;
  baseProjectRoot?: string | null;
  createdAt?: string;
  updatedAt?: string;
  history?: Array<{ role: string; content: string }>;
  pendingRequests?: string[];
  pendingQuestions?: CodingAgentPendingQuestion[];
  pendingApprovals?: CodingAgentPendingApproval[];
  approvalGrants?: CodingAgentApprovalGrant[];
  lastPlanSummary?: string | null;
  lastPlanItems?: any[];
  planModeState?: string | null;
  requiresHighRiskConfirmation?: boolean;
  highRiskConfirmationGranted?: boolean;
  highRiskToolNames?: string[];
  worktreeIsolation?: boolean;
  worktree?: {
    branch?: string | null;
    path?: string | null;
    baseBranch?: string | null;
    hasChanges?: boolean | null;
    summary?: any;
    conflicts?: any[];
    previewEntrypoints?: any[];
    meta?: any;
  } | null;
}

export interface CodingAgentWorktreeRecord {
  branch?: string | null;
  path?: string | null;
  baseBranch?: string | null;
  hasChanges?: boolean | null;
  summary?: any;
  conflicts?: any[];
  previewEntrypoints?: any[];
  meta?: any;
}

export interface CodingAgentStatus {
  connected: boolean;
  host?: string;
  port?: number | null;
  tools?: CodingAgentToolDescriptor[];
  toolSummary?: CodingAgentToolSummary | null;
  permissionPolicy?: CodingAgentPermissionPolicy | null;
  harness?: CodingAgentHarnessStatus | null;
}

export interface CodingAgentBackgroundTask {
  id: string;
  type?: string;
  command?: string;
  cwd?: string;
  description?: string;
  status?: string;
  createdAt?: number;
  startedAt?: number | null;
  completedAt?: number | null;
  lastHeartbeat?: number | null;
  result?: any;
  error?: string | null;
  outputSummary?: any;
  history?: any[];
}

export interface CodingAgentHarnessStatus {
  sessions: {
    total: number;
    running: number;
    waitingApproval: number;
    active: number;
  };
  worktrees: {
    tracked: number;
    isolated: number;
    dirty: number;
  };
  backgroundTasks: {
    total: number;
    pending: number;
    running: number;
    completed: number;
    failed: number;
    timeout: number;
  };
}

export interface CodingAgentArtifactWorkbench {
  schema: "cc-artifact-workbench/v1";
  observedAt: string;
  artifacts: Array<{
    id: string;
    title?: string;
    kind?: string;
    mime?: string;
    size?: number;
    sha256?: string;
    sessionId?: string | null;
    createdAt?: string | number;
    expiresAt?: string | number | null;
    immutable?: boolean;
    recordDigest?: string | null;
    returnedResult?: {
      sessionId: string;
      requestId: string;
      reviewDigest: string;
      item: string;
      kind: string;
      mediaType: string;
      byteLength: number;
      sourceDigest: string;
    } | null;
    history?: {
      accessCount?: number;
      latestAccess?: {
        action?: string;
        client?: string;
        authorizedAt?: string;
        eventDigest?: string;
      } | null;
    };
  }>;
  recovery: {
    planDigest: string;
    summary?: {
      itemCount?: number;
      criticalCount?: number;
      timedOutCount?: number;
    };
    policy?: { unattendedMutationAllowed?: boolean };
    items: Array<{
      itemId: string;
      kind: string;
      severity?: string;
      timedOut?: boolean;
      recommendedDecision: "retry" | "delete-orphan" | "defer";
    }>;
  };
  history: {
    totalEventCount: number;
    returnedEventCount?: number;
    truncated?: boolean;
    activity: Array<Record<string, unknown>>;
  };
}

export interface CodingAgentAPI {
  getAppServerPilotStatus(): Promise<any>;
  startAppServerPilot(): Promise<any>;
  closeAppServerPilot(): Promise<any>;
  appServerThreadStart(payload?: Record<string, unknown>): Promise<any>;
  appServerThreadResume(payload: Record<string, unknown>): Promise<any>;
  appServerThreadFork(payload: Record<string, unknown>): Promise<any>;
  appServerThreadRead(payload: Record<string, unknown>): Promise<any>;
  appServerThreadList(payload?: Record<string, unknown>): Promise<any>;
  appServerThreadArchive(payload: Record<string, unknown>): Promise<any>;
  appServerTurnStart(payload: Record<string, unknown>): Promise<any>;
  appServerTurnInterrupt(payload: Record<string, unknown>): Promise<any>;
  appServerContextPlan(payload: Record<string, unknown>): Promise<any>;
  appServerContextCompact(payload: Record<string, unknown>): Promise<any>;
  appServerMemoryRecall(payload: Record<string, unknown>): Promise<any>;
  appServerMemoryPropose(payload: Record<string, unknown>): Promise<any>;
  appServerMemoryDecide(payload: Record<string, unknown>): Promise<any>;
  appServerMemoryDelete(payload: Record<string, unknown>): Promise<any>;
  appServerMemoryReconcile(payload: Record<string, unknown>): Promise<any>;
  appServerEvolutionWorkbenchList(
    payload?: Record<string, unknown>,
  ): Promise<any>;
  appServerEvolutionWorkbenchCompare(
    payload: Record<string, unknown>,
  ): Promise<any>;
  appServerEvolutionWorkbenchReview(
    payload: Record<string, unknown>,
  ): Promise<any>;
  appServerEvolutionWorkbenchRollback(
    payload: Record<string, unknown>,
  ): Promise<any>;
  appServerGovernedKnowledgeConflicts(
    payload?: Record<string, unknown>,
  ): Promise<any>;
  appServerGovernedKnowledgeMerge(
    payload: Record<string, unknown>,
  ): Promise<any>;
  appServerGovernedKnowledgeRevocationPrepare(
    payload: Record<string, unknown>,
  ): Promise<any>;
  appServerGovernedKnowledgeRevocationPublish(
    payload: Record<string, unknown>,
  ): Promise<any>;
  appServerApprovalList(): Promise<{
    success: boolean;
    result?: Array<Record<string, unknown>>;
    error?: string;
  }>;
  appServerApprovalDecide(payload: {
    requestId: string;
    binding: Record<string, unknown>;
    decision:
      | { kind: "acceptOnce" }
      | {
          kind: "acceptForTurn" | "acceptForSession";
          permissions?: Array<Record<string, unknown>>;
        }
      | { kind: "decline" | "cancel"; reason?: string };
  }): Promise<{
    success: boolean;
    result?: { accepted: boolean; requestId: string; actorId: string };
    error?: string;
  }>;
  onAppServerApproval(
    callback: (request: Record<string, unknown>) => void,
  ): () => void;
  onAppServerApprovalSettled(
    callback: (settlement: Record<string, unknown>) => void,
  ): () => void;
  appServerHumanTaskList(): Promise<{
    success: boolean;
    result?: Array<Record<string, unknown>>;
    error?: string;
  }>;
  appServerHumanTaskDecide(payload: {
    humanTaskId: string;
    runId: string;
    revisionDigest: string;
    operationDigest: string;
    nonce: string;
    decision: { kind: "acceptOnce" | "decline" | "cancel"; reason?: string };
  }): Promise<{
    success: boolean;
    result?: { accepted: boolean; humanTaskId: string; actorId: string };
    error?: string;
  }>;
  onAppServerHumanTask(
    callback: (task: Record<string, unknown>) => void,
  ): () => void;
  onAppServerHumanTaskSettled(
    callback: (settlement: Record<string, unknown>) => void,
  ): () => void;
  createSession(options?: any): Promise<any>;
  startSession(options?: any): Promise<any>;
  resumeSession(sessionId: string): Promise<any>;
  listTaskStatus(afterSession?: string): Promise<{
    status: "complete" | "partial" | "unavailable";
    scope?: "workspace";
    observedAt?: string;
    nextSessionCursor?: string | null;
    failedSessionReads?: number;
    failedSources?: string[];
    tasks?: Array<{
      source: string;
      taskId: string;
      sessionId?: string;
      label?: string;
      state: string;
      waitingOn?: string;
    }>;
  }>;
  readTaskSession(
    sessionId: string,
    cursor?: string,
  ): Promise<{
    status: "complete" | "unavailable";
    error?: { code: string };
    page?: {
      schema: "chainlesschain.session-transcript-page/v1";
      contextOnly: true;
      sessionId: string;
      generation: string;
      messages: Array<{
        id: string;
        ordinal: number;
        role: "user" | "assistant";
        text: string;
        truncated: boolean;
      }>;
      nextCursor: string | null;
    };
  }>;
  listSessions(): Promise<any>;
  getPermissionRules(): Promise<any>;
  setPermissionRule(payload: {
    decision: "allow" | "ask" | "deny";
    rule: string;
    scope?: "project" | "local" | "user";
  }): Promise<any>;
  sendMessage(payload: { sessionId: string; content: string }): Promise<any>;
  respondQuestion(payload: {
    sessionId: string;
    requestId: string | number;
    turnId?: string | null;
    toolUseId?: string | null;
    action: "accept" | "decline" | "cancel";
    answer?: any;
  }): Promise<any>;
  respondElicitation(payload: {
    sessionId: string;
    requestId: string | number;
    turnId?: string | null;
    toolUseId?: string | null;
    action: "accept" | "decline" | "cancel";
    answer?: any;
  }): Promise<any>;
  enterPlanMode(sessionId: string): Promise<any>;
  showPlan(sessionId: string): Promise<any>;
  approvePlan(sessionId: string): Promise<any>;
  respondApproval(payload: {
    sessionId: string;
    approvalType?: string;
    requestId?: string;
    decision: CodingAgentApprovalDecision;
  }): Promise<any>;
  listApprovalGrants(sessionId: string): Promise<any>;
  revokeApprovalGrant(payload: {
    sessionId: string;
    grantId: string;
  }): Promise<any>;
  confirmHighRiskExecution(sessionId: string): Promise<any>;
  rejectPlan(sessionId: string): Promise<any>;
  closeSession(sessionId: string): Promise<any>;
  cancelSession(sessionId: string): Promise<any>;
  interrupt(sessionId: string): Promise<any>;
  getSessionState(sessionId: string): Promise<{
    success: boolean;
    session?: CodingAgentSessionState;
    error?: string;
  }>;
  getSessionEvents(
    sessionId: string,
  ): Promise<{ success: boolean; events?: CodingAgentEvent[]; error?: string }>;
  getHarnessStatus(): Promise<{
    success: boolean;
    harness?: CodingAgentHarnessStatus;
    error?: string;
  }>;
  listBackgroundTasks(payload?: { status?: string }): Promise<{
    success: boolean;
    tasks?: CodingAgentBackgroundTask[];
    error?: string;
  }>;
  getBackgroundTask(taskId: string): Promise<{
    success: boolean;
    task?: CodingAgentBackgroundTask | null;
    error?: string;
  }>;
  getBackgroundTaskHistory(payload: {
    taskId: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    success: boolean;
    taskId?: string;
    history?: any;
    error?: string;
  }>;
  stopBackgroundTask(taskId: string): Promise<{
    success: boolean;
    taskId?: string;
    error?: string;
  }>;
  listWorktrees(): Promise<{
    success: boolean;
    worktrees?: CodingAgentWorktreeRecord[];
    error?: string;
  }>;
  getWorktreeDiff(payload: {
    sessionId: string;
    branch?: string;
    baseBranch?: string | null;
    filePath?: string | null;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    branch?: string;
    filePath?: string | null;
    files?: any[];
    summary?: any;
    diff?: string | null;
    record?: CodingAgentWorktreeRecord | null;
    error?: string;
  }>;
  mergeWorktree(payload: {
    sessionId: string;
    branch?: string;
    strategy?: string;
    commitMessage?: string | null;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    branch?: string;
    strategy?: string;
    message?: string | null;
    summary?: any;
    conflicts?: any[];
    suggestions?: string[];
    previewEntrypoints?: any[];
    record?: CodingAgentWorktreeRecord | null;
    error?: string;
  }>;
  previewWorktreeMerge(payload: {
    sessionId: string;
    branch?: string;
    baseBranch?: string | null;
    strategy?: string;
  }): Promise<{
    success: boolean;
    previewOnly?: boolean;
    sessionId?: string;
    branch?: string;
    baseBranch?: string | null;
    strategy?: string;
    message?: string | null;
    summary?: any;
    conflicts?: any[];
    suggestions?: string[];
    previewEntrypoints?: any[];
    record?: CodingAgentWorktreeRecord | null;
    error?: string;
  }>;
  applyWorktreeAutomation(payload: {
    sessionId: string;
    branch?: string;
    baseBranch?: string | null;
    filePath: string;
    candidateId: string;
    conflictType?: string | null;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    branch?: string;
    baseBranch?: string | null;
    filePath?: string | null;
    candidateId?: string | null;
    message?: string | null;
    files?: any[];
    summary?: any;
    diff?: string | null;
    record?: CodingAgentWorktreeRecord | null;
    error?: string;
  }>;
  listSubAgents(sessionId?: string | null): Promise<{
    success: boolean;
    sessionId?: string | null;
    active?: CodingAgentSubAgentSnapshot[];
    history?: CodingAgentSubAgentSnapshot[];
    stats?: {
      active?: number;
      completed?: number;
      historySize?: number;
      totalTokens?: number;
      avgDurationMs?: number;
    } | null;
    error?: string;
  }>;
  getSubAgent(payload: {
    subAgentId: string;
    sessionId?: string | null;
  }): Promise<{
    success: boolean;
    subAgent?: CodingAgentSubAgentSnapshot | null;
    error?: string;
  }>;
  enterReview(payload: {
    sessionId: string;
    reason?: string | null;
    requestedBy?: string;
    checklist?: Array<{ id?: string; title: string; note?: string }>;
    blocking?: boolean;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    reviewState?: CodingAgentReviewState | null;
    error?: string;
  }>;
  submitReviewComment(payload: {
    sessionId: string;
    comment?: { author?: string; content: string } | null;
    checklistItemId?: string | null;
    checklistItemDone?: boolean;
    checklistItemNote?: string;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    reviewState?: CodingAgentReviewState | null;
    error?: string;
  }>;
  resolveReview(payload: {
    sessionId: string;
    decision: "approved" | "rejected";
    resolvedBy?: string;
    summary?: string | null;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    reviewState?: CodingAgentReviewState | null;
    error?: string;
  }>;
  getReviewState(payload: { sessionId: string } | string): Promise<{
    success: boolean;
    sessionId?: string;
    reviewState?: CodingAgentReviewState | null;
    error?: string;
  }>;
  proposePatch(payload: {
    sessionId: string;
    files: CodingAgentPatchFileInput[];
    origin?: string;
    reason?: string | null;
    requestId?: string | null;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    patch?: CodingAgentPatch | null;
    error?: string;
  }>;
  applyPatch(payload: {
    sessionId: string;
    patchId: string;
    resolvedBy?: string;
    note?: string | null;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    patch?: CodingAgentPatch | null;
    error?: string;
  }>;
  rejectPatch(payload: {
    sessionId: string;
    patchId: string;
    resolvedBy?: string;
    reason?: string | null;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    patch?: CodingAgentPatch | null;
    error?: string;
  }>;
  getPatchSummary(payload: { sessionId: string } | string): Promise<{
    success: boolean;
    sessionId?: string;
    summary?: CodingAgentPatchSummary | null;
    error?: string;
  }>;
  createTaskGraph(payload: {
    sessionId: string;
    graphId?: string | null;
    title?: string | null;
    description?: string | null;
    nodes: CodingAgentTaskNodeInput[];
  }): Promise<{
    success: boolean;
    sessionId?: string;
    graph?: CodingAgentTaskGraph | null;
    error?: string;
  }>;
  addTaskNode(payload: {
    sessionId: string;
    node: CodingAgentTaskNodeInput;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    graph?: CodingAgentTaskGraph | null;
    nodeId?: string;
    error?: string;
  }>;
  updateTaskNode(payload: {
    sessionId: string;
    nodeId: string;
    updates: Partial<{
      status: CodingAgentTaskNode["status"];
      result: any;
      error: any;
      title: string;
      description: string | null;
      metadata: Record<string, any>;
    }>;
  }): Promise<{
    success: boolean;
    sessionId?: string;
    graph?: CodingAgentTaskGraph | null;
    nodeId?: string;
    error?: string;
  }>;
  advanceTaskGraph(payload: { sessionId: string } | string): Promise<{
    success: boolean;
    sessionId?: string;
    graph?: CodingAgentTaskGraph | null;
    becameReady?: string[];
    error?: string;
  }>;
  getTaskGraph(payload: { sessionId: string } | string): Promise<{
    success: boolean;
    sessionId?: string;
    graph?: CodingAgentTaskGraph | null;
    error?: string;
  }>;
  getStatus(): Promise<{
    success: boolean;
    server?: { connected?: boolean; host?: string; port?: number | null };
    sessionCount?: number;
    tools?: CodingAgentToolDescriptor[];
    toolSummary?: CodingAgentToolSummary | null;
    permissionPolicy?: CodingAgentPermissionPolicy | null;
  }>;
  getArtifactWorkbench(): Promise<{
    success: boolean;
    workbench?: CodingAgentArtifactWorkbench;
    error?: string;
  }>;
  openArtifact(payload: { artifactId: string }): Promise<{
    success: boolean;
    artifactId?: string;
    eventDigest?: string;
    error?: string;
  }>;
  downloadArtifact(payload: { artifactId: string }): Promise<{
    success: boolean;
    canceled?: boolean;
    artifactId?: string;
    eventDigest?: string;
    error?: string;
  }>;
  removeArtifact(payload: { artifactId: string }): Promise<{
    success: boolean;
    receipt?: Record<string, unknown>;
    error?: string;
  }>;
  adjudicateArtifactRecovery(payload: {
    itemId: string;
    planDigest: string;
    decision: "retry" | "delete-orphan" | "defer";
  }): Promise<{
    success: boolean;
    receipt?: Record<string, unknown>;
    error?: string;
  }>;
  // Canonical workflow commands ($deep-interview / $ralplan / $ralph / $team)
  checkWorkflowCommand(text: string): Promise<{
    matched: boolean;
    error?: string;
  }>;
  runWorkflowCommand(payload: {
    text: string;
    sessionId?: string;
    projectRoot?: string;
  }): Promise<{
    success: boolean;
    matched: boolean;
    skill?: "deep-interview" | "ralplan" | "ralph" | "team";
    result?: Record<string, unknown>;
    message?: string;
    guidance?: string;
    error?: string;
  }>;
  onEvent(callback: (event: CodingAgentEvent) => void): () => void;
  subscribeEvents(callback: (event: CodingAgentEvent) => void): () => void;
}

/**
 * Sub-agent snapshot returned by listSubAgents / getSubAgent. Mirrors the
 * SubAgentContext.toJSON() shape produced by the CLI runtime. `status` is
 * "active" for running children and "completed" for finished entries pulled
 * from the ring-buffer history.
 */
export interface CodingAgentSubAgentSnapshot {
  id: string;
  parentId?: string | null;
  role: string;
  task: string;
  status: "active" | "completed" | "failed";
  messageCount?: number;
  toolsUsed?: string[];
  tokenCount?: number;
  iterationCount?: number;
  createdAt?: string;
  completedAt?: string | null;
  summary?: string;
  durationMs?: number;
  worktree?: { path: string; branch: string } | null;
}

/**
 * Review mode snapshot produced by the CLI runtime. Mirrors the
 * `session.reviewState` shape returned by `ws-session-manager.js` — a session
 * is considered blocked for new sendMessage calls while `status === "pending"`
 * and `blocking === true`.
 */
export interface CodingAgentReviewComment {
  id: string;
  author: string;
  content: string;
  timestamp: string;
}

export interface CodingAgentReviewChecklistItem {
  id: string;
  title: string;
  note?: string | null;
  done: boolean;
}

export interface CodingAgentReviewState {
  reviewId: string;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  requestedBy: string;
  requestedAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  decision: "approved" | "rejected" | null;
  blocking: boolean;
  comments: CodingAgentReviewComment[];
  checklist: CodingAgentReviewChecklistItem[];
  summary?: string;
}

/**
 * Patch preview snapshot produced by the CLI runtime. Each patch batches
 * one or more file edits that the agent proposed via a tool call but should
 * be previewed before they land on disk. The renderer surfaces these as a
 * "diff summary" strip with per-file stats.
 */
export interface CodingAgentPatchFileInput {
  path: string;
  op?: "create" | "modify" | "delete";
  before?: string | null;
  after?: string | null;
  diff?: string | null;
  stats?: { added?: number; removed?: number };
}

export interface CodingAgentPatchFile {
  index: number;
  path: string;
  op: "create" | "modify" | "delete";
  before: string | null;
  after: string | null;
  diff: string | null;
  stats: { added: number; removed: number };
}

export interface CodingAgentPatch {
  patchId: string;
  status: "pending" | "applied" | "rejected";
  origin: string;
  reason: string | null;
  requestId: string | null;
  proposedAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  files: CodingAgentPatchFile[];
  stats: { fileCount: number; added: number; removed: number };
  note?: string;
  rejectionReason?: string;
}

export interface CodingAgentPatchSummary {
  pending: CodingAgentPatch[];
  history: CodingAgentPatch[];
  totals: { fileCount: number; added: number; removed: number };
}

/**
 * Persistent task graph snapshot produced by the CLI runtime. Each session can
 * own a single DAG of task nodes — the orchestrator promotes pending nodes whose
 * dependencies have all completed/skipped to "ready", and auto-completes the
 * graph when every node reaches a terminal status.
 */
export interface CodingAgentTaskNodeInput {
  id: string;
  title?: string;
  description?: string | null;
  status?: "pending" | "ready" | "running" | "completed" | "failed" | "skipped";
  dependsOn?: string[];
  metadata?: Record<string, any>;
}

export interface CodingAgentTaskNode {
  id: string;
  title: string;
  description: string | null;
  status: "pending" | "ready" | "running" | "completed" | "failed" | "skipped";
  dependsOn: string[];
  metadata: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  result: any;
  error: any;
}

export interface CodingAgentTaskGraph {
  graphId: string;
  title: string | null;
  description: string | null;
  status: "active" | "completed" | "failed";
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  order: string[];
  nodes: Record<string, CodingAgentTaskNode>;
}

/**
 * 好友 API
 */
export interface FriendAPI {
  getFriends(): Promise<any[]>;
  addFriend(did: string): Promise<void>;
  removeFriend(did: string): Promise<void>;
  sendMessage(did: string, message: string): Promise<void>;
}

/**
 * P2P API
 */
export interface P2PAPI {
  connect(peerId: string): Promise<void>;
  disconnect(peerId: string): Promise<void>;
  send(peerId: string, data: any): Promise<void>;
  broadcast(data: any): Promise<void>;
  getPeers(): Promise<string[]>;
  onMessage(callback: (peerId: string, data: any) => void): void;
}

/**
 * DID API
 */
export interface DIDAPI {
  create(): Promise<{ did: string; privateKey: string }>;
  resolve(did: string): Promise<any>;
  sign(did: string, data: string): Promise<string>;
  verify(did: string, data: string, signature: string): Promise<boolean>;
}

/**
 * RAG API
 */
export interface RAGAPI {
  search(query: string, options?: any): Promise<any[]>;
  addDocument(document: any): Promise<void>;
  deleteDocument(id: string): Promise<void>;
  reindex(): Promise<void>;
}

/**
 * MCP API
 */
export interface MCPAPI {
  listServers(): Promise<any[]>;
  connectServer(serverId: string): Promise<void>;
  disconnectServer(serverId: string): Promise<void>;
  callTool(serverId: string, toolName: string, params: any): Promise<any>;
}

/**
 * 多媒体 API
 */
export interface MultimediaAPI {
  uploadImage(path: string, options?: any): Promise<any>;
  compressImage(path: string, options?: any): Promise<any>;
  transcribeAudio(path: string, options?: any): Promise<any>;
  processVideo(path: string, options?: any): Promise<any>;
  getVideoInfo(path: string): Promise<any>;
}

export interface RSSAPI {
  addFeed(feedUrl: string, options?: any): Promise<any>;
  removeFeed(feedId: string): Promise<any>;
  updateFeed(feedId: string, updates: any): Promise<any>;
  getFeeds(options?: any): Promise<any>;
  getFeed(feedId: string): Promise<any>;
  fetchFeed(feedId: string): Promise<any>;
  fetchAllFeeds(): Promise<any>;
  getItems(options?: any): Promise<any>;
  getItem(itemId: string): Promise<any>;
  markAsRead(itemId: string): Promise<any>;
  markAsUnread(itemId: string): Promise<any>;
  markAsStarred(itemId: string, starred?: boolean): Promise<any>;
  archiveItem(itemId: string): Promise<any>;
  saveToKnowledge(itemId: string): Promise<any>;
  addCategory(name: string, options?: any): Promise<any>;
  getCategories(options?: any): Promise<any>;
  assignCategory(feedId: string, categoryId: string): Promise<any>;
  discoverFeeds(websiteUrl: string): Promise<any>;
  validateFeed(feedUrl: string): Promise<any>;
  startAutoSync(feedId: string): Promise<any>;
  stopAutoSync(feedId: string): Promise<any>;
}

export interface EmailAPI {
  addAccount(config: any): Promise<any>;
  removeAccount(accountId: string): Promise<any>;
  updateAccount(accountId: string, updates: any): Promise<any>;
  getAccounts(): Promise<any>;
  getAccount(accountId: string): Promise<any>;
  testConnection(config: any): Promise<any>;
  getMailboxes(accountId: string): Promise<any>;
  syncMailboxes(accountId: string): Promise<any>;
  fetchEmails(accountId: string, options?: any): Promise<any>;
  getEmails(options?: any): Promise<any>;
  getEmail(emailId: string): Promise<any>;
  markAsRead(emailId: string): Promise<any>;
  markAsUnread(emailId: string): Promise<any>;
  markAsStarred(emailId: string, starred?: boolean): Promise<any>;
  saveDraft(accountId: string, draftData: any): Promise<any>;
  getDrafts(accountId: string): Promise<any>;
  getDraft(draftId: string): Promise<any>;
  deleteDraft(draftId: string): Promise<any>;
  archiveEmail(emailId: string): Promise<any>;
  deleteEmail(emailId: string): Promise<any>;
  sendEmail(accountId: string, mailOptions: any): Promise<any>;
  saveToKnowledge(emailId: string): Promise<any>;
  getAttachments(emailId: string): Promise<any>;
  downloadAttachment(attachmentId: string): Promise<any>;
  addLabel(name: string, options?: any): Promise<any>;
  getLabels(): Promise<any>;
  assignLabel(emailId: string, labelId: string): Promise<any>;
  removeLabel(emailId: string, labelId: string): Promise<any>;
  startAutoSync(accountId: string): Promise<any>;
  stopAutoSync(accountId: string): Promise<any>;
}

export interface CollabAPI {
  invoke<T = any>(channel: string, params?: any): Promise<T>;
  onRemoteUpdate(listener: (data: any) => void): () => void;
  onAwarenessUpdate(listener: (data: any) => void): () => void;
}

/**
 * 主 Electron API 接口
 */
export interface ElectronAPI {
  // 核心 API
  invoke<T = any>(channel: string, ...args: any[]): Promise<T>;
  on(channel: string, listener: (...args: any[]) => void): void;
  once(channel: string, listener: (...args: any[]) => void): void;
  removeListener(channel: string, listener: (...args: any[]) => void): void;
  removeAllListeners(channel: string): void;

  // 模块化 API
  ukey: UKeyAPI;
  collab: CollabAPI;
  markdownSkills: MarkdownSkillsAPI;
  auth: AuthAPI;
  specializedAgents: SpecializedAgentsAPI;
  workflowManager: WorkflowManagerAPI;
  conversation: ConversationAPI;
  db: DatabaseAPI;
  llm: LLMAPI;
  git: GitAPI;
  system: SystemAPI;
  file: FileAPI;
  dialog: DialogAPI;
  clipboard: ClipboardAPI;
  notification: NotificationAPI;
  project: ProjectAPI;
  template: TemplateAPI;
  chat: ChatAPI;
  codingAgent: CodingAgentAPI;
  friend: FriendAPI;
  p2p: P2PAPI;
  did: DIDAPI;
  rag: RAGAPI;
  mcp: MCPAPI;
  multimedia: MultimediaAPI;
  rss: RSSAPI;
  email: EmailAPI;
  config: ConfigAPI;
}

export interface SpecializedAgentsAPI {
  listTemplates(filters?: Record<string, any>): Promise<any>;
  getTemplate(templateId: string): Promise<any>;
  createTemplate(template: Record<string, any>): Promise<any>;
  updateTemplate(
    templateId: string,
    updates: Record<string, any>,
  ): Promise<any>;
  deleteTemplate(templateId: string): Promise<any>;
  deployAgent(templateId: string, config?: Record<string, any>): Promise<any>;
  terminateAgent(agentId: string, reason?: string): Promise<any>;
  listInstances(): Promise<any>;
  getStatus(agentId: string): Promise<any>;
  getGraphHistory(
    taskId: string,
    options?: { afterSeq?: number; limit?: number; snapshotLimit?: number },
  ): Promise<any>;
  assignTask(
    agentId: string,
    taskDescription: string,
    options?: Record<string, any>,
  ): Promise<any>;
  getTaskStatus(taskId: string): Promise<any>;
  cancelTask(taskId: string, reason?: string): Promise<any>;
  reconcileTask(
    taskId: string,
    reconciliation: Record<string, any>,
  ): Promise<any>;
  orchestrate(
    taskDescription: string,
    options?: Record<string, any>,
  ): Promise<any>;
  getPlan(taskDescription: string, options?: Record<string, any>): Promise<any>;
  getPerformance(options?: Record<string, any>): Promise<any>;
  getStatistics(): Promise<any>;
}

export interface WorkflowManagerAPI {
  create(options?: Record<string, any>): Promise<any>;
  start(
    workflowId: string,
    input: any,
    context?: Record<string, any>,
  ): Promise<any>;
  pause(workflowId: string): Promise<any>;
  resume(workflowId: string): Promise<any>;
  cancel(workflowId: string, reason?: string): Promise<any>;
  reconcile(
    workflowId: string,
    reconciliation: Record<string, any>,
  ): Promise<any>;
  retry(workflowId: string): Promise<any>;
  getStatus(workflowId: string): Promise<any>;
  getGraphHistory(
    workflowId: string,
    options?: { afterSeq?: number; limit?: number; snapshotLimit?: number },
  ): Promise<any>;
  getStages(workflowId: string): Promise<any>;
  getLogs(workflowId: string, limit?: number): Promise<any>;
  getGates(workflowId: string): Promise<any>;
  overrideGate(
    workflowId: string,
    gateId: string,
    reason?: string,
  ): Promise<any>;
  getAll(): Promise<any>;
  delete(workflowId: string): Promise<any>;
  createAndStart(options?: Record<string, any>): Promise<any>;
  onProgress(handler: (data: any) => void): () => void;
  onStageComplete(handler: (data: any) => void): () => void;
  onComplete(handler: (data: any) => void): () => void;
  onError(handler: (data: any) => void): () => void;
}

// ==================== 配置 API ====================

export interface ConfigAPI {
  getAll(): Promise<any>;
  get(key: string): Promise<any>;
  update(config: any): Promise<any>;
  set(key: string, value: any): Promise<any>;
  reset(): Promise<any>;
  exportEnv(filePath: string): Promise<any>;
}

export type BundledSkillCredentialKey =
  | "google-client-id"
  | "google-client-secret"
  | "google-refresh-token"
  | "google-access-token"
  | "notion-api-key"
  | "tavily-api-key";

export interface MarkdownSkillsCredentialResult {
  success: boolean;
  configured?: boolean;
  error?: string;
  prevented?: boolean;
}

export interface MarkdownSkillsCredentialStatusResult {
  success: boolean;
  configured?: Partial<Record<BundledSkillCredentialKey, boolean>>;
  error?: string;
}

export interface MarkdownSkillsAPI {
  getCredentialStatus(): Promise<MarkdownSkillsCredentialStatusResult>;
  setCredential(
    key: BundledSkillCredentialKey,
    value: string,
  ): Promise<MarkdownSkillsCredentialResult>;
  clearCredential(
    key: BundledSkillCredentialKey,
  ): Promise<MarkdownSkillsCredentialResult>;
}

// ==================== 全局类型扩展 ====================

declare global {
  interface Window {
    electronAPI: ElectronAPI;
    // Vue 应用实例
    app?: {
      config: {
        errorHandler?: (err: Error, instance: any, info: string) => void;
        warnHandler?: (msg: string, instance: any, trace: string) => void;
      };
    };
  }
}

export {};
