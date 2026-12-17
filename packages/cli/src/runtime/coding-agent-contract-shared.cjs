"use strict";

const sharedCodingAgentPolicy = require("./coding-agent-policy.cjs");

const { TOOL_POLICY_METADATA } = sharedCodingAgentPolicy;

function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function createFunctionToolContract(tool) {
  return Object.freeze({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description || "",
      parameters: cloneValue(
        tool.inputSchema || { type: "object", properties: {} },
      ),
    },
  });
}

const CODING_AGENT_TOOL_CONTRACTS = Object.freeze([
  {
    name: "read_file",
    title: "Read File",
    kind: "filesystem",
    tier: "mvp",
    description:
      "Read a file's content. Use search_files to locate relevant sections and offset+limit to read them. For large files, follow the returned nextRead cursor; range describes only the lines actually returned. Reuse unchanged content already in context instead of re-reading the same page. Jupyter notebooks (.ipynb) are rendered as a compact cell listing for notebook_edit — pass raw:true for underlying JSON.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path to read" },
        encoding: {
          type: "string",
          enum: ["utf8", "utf16le"],
          description:
            "Defaults to the BOM or UTF-8. Specify utf16le for unmarked UTF-16LE.",
        },
        fileVersion: {
          type: "string",
          description:
            "Copy from nextRead to reject stale positions after the file changes.",
        },
        offset: {
          type: "integer",
          description:
            "1-based line number to start reading from (omit to read from the top). Use with limit to page a large file.",
        },
        limit: {
          type: "integer",
          description:
            "Maximum number of lines to return starting at offset (omit to read to end, subject to the size cap).",
        },
        column: {
          type: "integer",
          minimum: 1,
          description:
            "1-based character position within the first rendered line. Use the column from nextRead to continue an oversized single line without repeating its beginning.",
        },
        hashed: {
          type: "boolean",
          description:
            "Prefix each line with a 6-char content hash for edit_file_hashed anchoring",
        },
        raw: {
          type: "boolean",
          description:
            "Read underlying text, including notebook JSON. Use raw:true with offset and limit to stream a section of a file that exceeds the whole-file read budget.",
        },
      },
      required: ["path"],
    },
    ...TOOL_POLICY_METADATA.read_file,
    permissions: {
      level: "readonly",
      scopes: ["filesystem:read"],
    },
    telemetry: {
      category: "filesystem",
      tags: ["tool:read_file", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "write_file",
    title: "Write File",
    kind: "filesystem",
    tier: "mvp",
    description:
      "Write content to a file (create or overwrite). For a large new file, write a small complete section first, then extend it with edit_file using a unique existing anchor. Aim for a few thousand characters of new content per call and wait for the result before continuing; each write_file call replaces the whole file.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path" },
        content: { type: "string", description: "File content" },
      },
      required: ["path", "content"],
    },
    ...TOOL_POLICY_METADATA.write_file,
    permissions: {
      level: "elevated",
      scopes: ["filesystem:write"],
    },
    telemetry: {
      category: "filesystem",
      tags: ["tool:write_file", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "delete_file",
    title: "Delete File",
    kind: "filesystem",
    tier: "mvp",
    description:
      "Delete one file. Directories are rejected. Read the file first; interactive IDE approval shows an explicit deletion diff before applying it.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path to delete" },
      },
      required: ["path"],
    },
    ...TOOL_POLICY_METADATA.delete_file,
    permissions: {
      level: "elevated",
      scopes: ["filesystem:write"],
    },
    telemetry: {
      category: "filesystem",
      tags: ["tool:delete_file", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "move_file",
    title: "Move File",
    kind: "filesystem",
    tier: "mvp",
    description:
      "Rename or move one file without overwriting an existing destination. Directories are rejected. Interactive IDE approval shows the explicit source and destination.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Existing source file path" },
        target_path: {
          type: "string",
          description: "New destination file path",
        },
      },
      required: ["path", "target_path"],
    },
    ...TOOL_POLICY_METADATA.move_file,
    permissions: {
      level: "elevated",
      scopes: ["filesystem:write"],
    },
    telemetry: {
      category: "filesystem",
      tags: ["tool:move_file", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "notebook_edit",
    title: "Edit Notebook",
    kind: "filesystem",
    tier: "mvp",
    description:
      "Edit a Jupyter notebook (.ipynb) cell. edit_mode 'replace' (default) overwrites a cell's source; 'insert' adds a new cell (after the target cell, or at the top when no target given); 'delete' removes a cell. Identify the target with cell_id (preferred) or 0-based cell_index. cell_type ('code'|'markdown') is required for 'insert'. Source is plain text with newlines preserved; replacing a code cell clears its previous outputs + execution_count.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Path to the .ipynb notebook" },
        new_source: {
          type: "string",
          description: "New cell source text (required for replace/insert)",
        },
        cell_id: {
          type: "string",
          description: "Target cell id (preferred over cell_index)",
        },
        cell_index: {
          type: "number",
          description: "0-based cell index (when cell_id is unknown)",
        },
        cell_type: {
          type: "string",
          enum: ["code", "markdown"],
          description: "Cell type — required for edit_mode 'insert'",
        },
        edit_mode: {
          type: "string",
          enum: ["replace", "insert", "delete"],
          description: "replace (default) | insert | delete",
        },
      },
      required: ["path"],
    },
    ...TOOL_POLICY_METADATA.notebook_edit,
    permissions: {
      level: "elevated",
      scopes: ["filesystem:write"],
    },
    telemetry: {
      category: "filesystem",
      tags: ["tool:notebook_edit", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "edit_file",
    title: "Edit File",
    kind: "filesystem",
    tier: "mvp",
    description:
      "Replace a string in a file. old_string must match EXACTLY ONE place — include enough surrounding context to make it unique, or the edit is rejected. To extend a file in small complete sections, use a unique existing anchor as old_string and retain that anchor plus the new section in new_string; do not resend the whole growing file. Wait for each edit result before continuing. Pass replace_all:true to change every occurrence instead.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path" },
        old_string: {
          type: "string",
          description:
            "Exact string to replace; must be unique in the file unless replace_all is true",
        },
        new_string: {
          type: "string",
          description: "Replacement string",
        },
        replace_all: {
          type: "boolean",
          description:
            "Replace every occurrence of old_string instead of requiring a unique match (default false)",
        },
      },
      required: ["path", "old_string", "new_string"],
    },
    ...TOOL_POLICY_METADATA.edit_file,
    permissions: {
      level: "elevated",
      scopes: ["filesystem:write"],
    },
    telemetry: {
      category: "filesystem",
      tags: ["tool:edit_file", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "edit_file_hashed",
    title: "Edit File (Hash-Anchored)",
    kind: "filesystem",
    tier: "mvp",
    description:
      "Replace a single line in a file, anchored by its content hash. Use this instead of edit_file for robust edits: each line of read_file output (with hashed:true) is tagged with a 6-char hash like 'a3Kp9Z| const x = ...'. Pass the hash as anchor_hash, the current line as expected_line, and the replacement as new_line. Rejects edits if the line drifted (hash mismatch) — retry by re-reading the file with hashed:true.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path" },
        anchor_hash: {
          type: "string",
          description:
            "6-char base64url hash of the line to replace (from read_file with hashed:true)",
        },
        expected_line: {
          type: "string",
          description:
            "Current content of the line — used as a second-layer check against hash collisions. Compared after .trim().",
        },
        new_line: {
          type: "string",
          description:
            "Replacement line content (without the hash tag prefix). Preserve the original indentation.",
        },
      },
      required: ["path", "anchor_hash", "expected_line", "new_line"],
    },
    ...TOOL_POLICY_METADATA.edit_file_hashed,
    permissions: {
      level: "elevated",
      scopes: ["filesystem:write"],
    },
    telemetry: {
      category: "filesystem",
      tags: ["tool:edit_file_hashed", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "run_shell",
    title: "Run Shell",
    kind: "shell",
    tier: "mvp",
    description:
      "Execute a shell command and return the output. Use for running tests, linting, builds, and other non-git workspace commands. For long-running commands (builds, full test suites, dev servers) pass run_in_background:true to return a task_id immediately and poll with check_shell instead of blocking.",
    inputSchema: {
      type: "object",
      properties: {
        command: { type: "string", description: "Shell command to execute" },
        cwd: {
          type: "string",
          description: "Working directory (optional)",
        },
        run_in_background: {
          type: "boolean",
          description:
            "Run the command in the background and return a task_id immediately instead of blocking. Use for long-running commands (builds, test suites, dev servers). Poll output and completion with the check_shell tool.",
        },
        timeout: {
          type: "number",
          description:
            "Foreground (synchronous) timeout in milliseconds. Default 60000, max 600000. Ignored when run_in_background is true.",
        },
        shell: {
          type: "string",
          enum: ["default", "cmd", "powershell", "pwsh"],
          description:
            "Shell to run the command with (optional). default = the platform shell (cmd.exe on Windows, /bin/sh elsewhere) or the configured settings shell.windowsDefault. Use powershell (Windows PowerShell 5.1) or pwsh (PowerShell 7+) when the command uses PowerShell syntax: cmdlets, object pipelines, $variables.",
        },
      },
      required: ["command"],
    },
    ...TOOL_POLICY_METADATA.run_shell,
    runtimeDescriptor: "shell",
    permissions: {
      level: "elevated",
      scopes: ["process:spawn", "filesystem:workspace"],
    },
    telemetry: {
      category: "shell",
      tags: ["tool:run_shell", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "check_shell",
    title: "Check Shell",
    kind: "shell",
    tier: "mvp",
    description:
      "Poll a background run_shell task: returns its status, exit code, and any new stdout/stderr since the last check. Omit task_id to list all background tasks. Pass kill:true to terminate a still-running task.",
    inputSchema: {
      type: "object",
      properties: {
        task_id: {
          type: "string",
          description:
            "The task_id returned by run_shell { run_in_background: true }. Omit to list all known background tasks.",
        },
        kill: {
          type: "boolean",
          description:
            "Terminate the task if it is still running (e.g. a dev server you no longer need).",
        },
      },
      required: [],
    },
    ...TOOL_POLICY_METADATA.check_shell,
    runtimeDescriptor: "shell",
    permissions: {
      level: "readonly",
      scopes: ["process:read"],
    },
    telemetry: {
      category: "shell",
      tags: ["tool:check_shell", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "git",
    title: "Git",
    kind: "git",
    tier: "mvp",
    description:
      "Run a git command inside the workspace. Use this instead of run_shell for git status, diff, log, commit, branch, and related repository operations.",
    inputSchema: {
      type: "object",
      properties: {
        command: {
          type: "string",
          description:
            'Git subcommand to execute, for example "status", "diff --stat", or "log --oneline -5"',
        },
        cwd: {
          type: "string",
          description: "Working directory (optional)",
        },
      },
      required: ["command"],
    },
    ...TOOL_POLICY_METADATA.git,
    runtimeDescriptor: "git",
    permissions: {
      level: "elevated",
      scopes: ["process:spawn", "filesystem:workspace", "vcs:git"],
    },
    telemetry: {
      category: "git",
      tags: ["tool:git", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "search_files",
    title: "Search Files",
    kind: "filesystem",
    tier: "mvp",
    description:
      "Find files by name or search for matching text. For one text file, supply path and a nonempty pattern to get line/column positions, nearby text, and nextRead arguments. Continue capped results with nextOffset as offset. To inspect a known file without a search term, use read_file with path, offset, and limit. For directory contents omit path, set directory and content_search:true. Match the whole literal phrase unless regex is true. Each matching text file appears once, relative to the search root. Use its path for excerpts. Keep the same query while paging.",
    inputSchema: {
      type: "object",
      properties: {
        pattern: {
          type: "string",
          minLength: 1,
          description:
            "Nonempty filename pattern or text to match. For text searches, use at most 2048 characters.",
        },
        path: {
          type: "string",
          description:
            "One text file to search by literal keyword (takes precedence over directory/content_search).",
        },
        encoding: {
          type: "string",
          enum: ["utf8", "utf16le"],
          description:
            "Single-file search only. Defaults to the BOM or UTF-8. Specify utf16le for unmarked UTF-16LE.",
        },
        regex: {
          type: "boolean",
          description:
            "For text searches, evaluate a regular expression in overlapping 64K text windows (default false). Prefer literals for exact coverage across window boundaries.",
        },
        caseSensitive: {
          type: "boolean",
          description: "For text searches, match case (default false).",
        },
        offset: {
          type: "integer",
          minimum: 0,
          description:
            "Continue from nextOffset (default 0). For a file this counts characters. For directory searches it counts matching files.",
        },
        maxMatches: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description:
            "Maximum matching excerpts for one file, or matching files for directory search (default 20).",
        },
        contextChars: {
          type: "integer",
          minimum: 0,
          description:
            "Single-file search: requested characters on each side of a match (default 150). If the excerpt exceeds a result page, follow nextRead with read_file from the start of the requested context.",
        },
        directory: {
          type: "string",
          description: "Directory to search in (default: cwd)",
        },
        content_search: {
          type: "boolean",
          description: "If true, search file contents instead of names",
        },
      },
      required: ["pattern"],
    },
    ...TOOL_POLICY_METADATA.search_files,
    permissions: {
      level: "readonly",
      scopes: ["filesystem:read", "search:content"],
    },
    telemetry: {
      category: "filesystem",
      tags: ["tool:search_files", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "code_intelligence",
    title: "Code Intelligence",
    kind: "analysis",
    tier: "extension",
    description:
      "Semantic code navigation via a Language Server (LSP): resolve a symbol's " +
      "definition, find its references, get type/hover info, list document or " +
      "workspace symbols, read diagnostics, or preview a rename — WITHOUT text " +
      "guessing. Prefer this over search_files when you need exact symbol " +
      "semantics. Positions are 1-based (line/col). Degrades gracefully to a " +
      "'not available' result when no language server is installed for the file.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: [
            "definition",
            "references",
            "hover",
            "document_symbols",
            "workspace_symbols",
            "diagnostics",
            "rename_preview",
          ],
          description: "Which semantic query to run",
        },
        file: {
          type: "string",
          description:
            "File path (relative to cwd). Required for every action except workspace_symbols.",
        },
        line: {
          type: "integer",
          description:
            "1-based line number of the symbol (definition/references/hover/rename_preview).",
        },
        col: {
          type: "integer",
          description:
            "1-based column of the symbol (definition/references/hover/rename_preview).",
        },
        query: {
          type: "string",
          description: "Symbol name to search for (workspace_symbols).",
        },
        new_name: {
          type: "string",
          description: "Proposed new identifier (rename_preview).",
        },
      },
      required: ["action"],
    },
    ...TOOL_POLICY_METADATA.code_intelligence,
    permissions: {
      level: "readonly",
      scopes: ["filesystem:read", "process:spawn"],
    },
    telemetry: {
      category: "analysis",
      tags: [
        "tool:code_intelligence",
        "contract:coding-agent",
        "tier:extension",
      ],
    },
  },
  {
    name: "list_dir",
    title: "List Directory",
    kind: "filesystem",
    tier: "mvp",
    description: "List contents of a directory",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Directory path (default: cwd)",
        },
      },
    },
    ...TOOL_POLICY_METADATA.list_dir,
    permissions: {
      level: "readonly",
      scopes: ["filesystem:read"],
    },
    telemetry: {
      category: "filesystem",
      tags: ["tool:list_dir", "contract:coding-agent", "tier:mvp"],
    },
  },
  {
    name: "run_skill",
    title: "Run Skill",
    kind: "skill",
    tier: "extension",
    description:
      "Run a built-in ChainlessChain skill. Available skills include: code-review, summarize, translate, refactor, unit-test, debug, explain-code, browser-automation, data-analysis, git-history-analyzer, and 130+ more. Use list_skills first to discover available skills.",
    inputSchema: {
      type: "object",
      properties: {
        skill_name: {
          type: "string",
          description:
            "Name of the skill to run (e.g. code-review, summarize, translate)",
        },
        input: {
          type: "string",
          description: "Input text or parameters for the skill",
        },
      },
      required: ["skill_name", "input"],
    },
    ...TOOL_POLICY_METADATA.run_skill,
    permissions: {
      level: "standard",
      scopes: ["skill:invoke"],
    },
    telemetry: {
      category: "skill",
      tags: ["tool:run_skill", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "list_skills",
    title: "List Skills",
    kind: "skill",
    tier: "extension",
    description:
      "Search available skills by query/category. Returns up to 20 descriptors by default (maximum 64); use nextOffset for more. Skill bodies are loaded only when selected.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          description:
            "Filter by category (e.g. development, automation, data)",
        },
        query: {
          type: "string",
          description: "Search keyword to filter skills",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 64,
          description: "Descriptors per page; default 20",
        },
        offset: {
          type: "integer",
          minimum: 0,
          maximum: 10000,
          description:
            "Use nextOffset from the previous page; default 0. Query results are bounded to the top 64 matches.",
        },
      },
    },
    ...TOOL_POLICY_METADATA.list_skills,
    permissions: {
      level: "readonly",
      scopes: ["skill:read"],
    },
    telemetry: {
      category: "skill",
      tags: ["tool:list_skills", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "run_code",
    title: "Run Code",
    kind: "code",
    tier: "extension",
    description:
      "Write and execute code in Python, Node.js, or Bash. Use this when the user needs data processing, calculations, file batch operations, API calls, or any task best solved with a script. Scripts run from a temp file unless persist:true. Missing Python packages are NOT auto-installed unless the user opted in (settings runCode.autoInstall).",
    inputSchema: {
      type: "object",
      properties: {
        language: {
          type: "string",
          enum: ["python", "node", "bash"],
          description: "Programming language",
        },
        code: { type: "string", description: "Code to execute" },
        timeout: {
          type: "number",
          description: "Execution timeout in seconds (default: 60, max: 300)",
        },
        persist: {
          type: "boolean",
          description:
            "If true, save the script in .chainlesschain/agent-scripts/ for reference. Default false: run from a temp file outside the project.",
        },
      },
      required: ["language", "code"],
    },
    ...TOOL_POLICY_METADATA.run_code,
    permissions: {
      level: "elevated",
      scopes: ["process:spawn", "filesystem:workspace", "runtime:script"],
    },
    telemetry: {
      category: "code",
      tags: ["tool:run_code", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "spawn_sub_agent",
    title: "Spawn Sub Agent",
    kind: "agent",
    tier: "extension",
    description:
      "Spawn an isolated sub-agent to handle a subtask. The sub-agent has its own context and message history, and only returns a summary result. Use this for tasks that benefit from focused, independent execution (e.g. code review, summarization, translation). Pass `agent` to delegate to a named, pre-defined subagent (its persona + tool scope come from its .md file); otherwise give an ad-hoc `role`.",
    inputSchema: {
      type: "object",
      properties: {
        agent: {
          type: "string",
          description:
            "Optional name of a pre-defined subagent from .chainlesschain/agents/ or .claude/agents/ (e.g. \"review:security\"). Loads that file's system prompt + tool allow-list. Run `cc agents list` to see them. Explicit `role`/`tools` override the agent's values.",
        },
        role: {
          type: "string",
          description:
            "Sub-agent role (e.g. code-review, summarizer, translator, debugger). Required unless `agent` is given.",
        },
        task: {
          type: "string",
          description: "Task description for the sub-agent",
        },
        context: {
          type: "string",
          description:
            'Optional condensed prompt context text from the parent agent. When contextMode is omitted, the exact legacy values "fresh" and "fork" still select the matching authority mode for backward compatibility; use contextMode to keep those strings unambiguously as prompt data.',
        },
        contextMode: {
          type: "string",
          enum: ["fresh", "fork"],
          description:
            'Authority inheritance mode. "fresh" withholds automatic parent context and inherited MCP/hooks/capabilities; "fork" permits inheritance within the parent ceiling. Defaults to fresh authority while retaining deterministic prompt handoff behavior.',
        },
        tools: {
          type: "array",
          items: { type: "string" },
          description:
            'Optional tool whitelist for the sub-agent (e.g. ["read_file", "search_files"]). If omitted, all tools are available.',
        },
        profile: {
          type: "string",
          enum: ["explorer", "executor", "design"],
          description:
            "Optional declarative profile (from sub-agent-profiles). When set, seeds systemPrompt / tool allowlist / iteration cap. Explicit `tools` overrides the profile allowlist.",
        },
        background: {
          type: "boolean",
          description:
            "Run the sub-agent in the BACKGROUND: the call returns immediately with a running handle and you continue working; the sub-agent's result is delivered to you automatically in a later turn (the run waits for stragglers before finishing). Use for independent subtasks you don't need before your next step.",
        },
        disallowedTools: {
          type: "array",
          items: { type: "string" },
          description:
            "Optional tool DENY-list for the sub-agent: these are removed from whatever tool set it would otherwise get (explicit `tools`, agent-file allowlist, or all).",
        },
        maxTurns: {
          type: "number",
          description:
            "Optional iteration cap for the sub-agent's own loop (positive integer; default 8 or the profile's cap).",
        },
        isolation: {
          type: "string",
          enum: ["worktree"],
          description:
            'Optional isolation mode: "worktree" runs the sub-agent in a fresh git worktree so its file edits land on an isolated branch (diff/merge summary comes back with the result).',
        },
      },
      required: ["task"],
    },
    ...TOOL_POLICY_METADATA.spawn_sub_agent,
    permissions: {
      level: "elevated",
      scopes: ["agent:spawn"],
    },
    telemetry: {
      category: "agent",
      tags: ["tool:spawn_sub_agent", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "web_fetch",
    title: "Web Fetch",
    kind: "network",
    tier: "extension",
    description:
      "Download a web page over HTTP(S), save the extracted text locally, and return one chunk. Continue with the same URL/format and returned snapshotId + nextOffset as offset; subsequent chunks read the saved document without downloading again. Use maxChars to limit each chunk, not maxBytes. Snapshots expire after 30 minutes or cache eviction. GitHub Actions pages contain status/annotations; retrieve actual job logs using authenticated gh run view <run-id> --job <job-id> --log-failed --repo <owner/repo>. Honors allowlist from .chainlesschain/config.json:webFetch.",
    inputSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "Absolute http:// or https:// URL to fetch",
        },
        format: {
          type: "string",
          enum: ["markdown", "text", "html", "json"],
          description: "Output format (default: markdown)",
        },
        maxBytes: {
          type: "number",
          description:
            "Raw HTTP download limit BEFORE text extraction (default: 10000000 / 10 MB). Larger text pages return a marked incomplete prefix by default; raise this for more of the page. Do not lower this to shorten output; use maxChars instead.",
        },
        maxChars: {
          type: "number",
          description:
            "Characters per saved-text chunk (default: 20000). Returns hasMore, nextOffset and snapshotId for continuation. Applies to markdown/text/html; JSON values remain intact.",
        },
        snapshotId: {
          type: "string",
          description:
            "Returned snapshot ID. Reads the already downloaded document from local storage without any HTTP request. Keep the same URL and format.",
        },
        query: {
          type: "string",
          description:
            "Search the saved webpage for a literal keyword without network access (requires snapshotId). Returns matching offsets/context and nextRead arguments. Omit query when reading the matched section.",
        },
        maxMatches: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description:
            "Saved-page keyword search: result limit (default 20); continue with nextOffset as offset.",
        },
        contextChars: {
          type: "integer",
          minimum: 0,
          description:
            "Saved-page keyword search: requested characters around each hit (default 150). Follow nextRead to page through larger excerpts.",
        },
        caseSensitive: {
          type: "boolean",
          description:
            "Saved-page keyword search: case-sensitive matching (default false).",
        },
        offset: {
          type: "number",
          description:
            "Zero-based character position in extracted text (default: 0). For the next chunk, use the previous result's nextOffset with its snapshotId.",
        },
        onOverflow: {
          type: "string",
          enum: ["truncate", "error"],
          description:
            "When the raw download exceeds maxBytes: truncate (default) returns the available prefix with downloadTruncated=true and guidance to fetch more; error requires a complete response. JSON always requires a complete response.",
        },
        timeout: {
          type: "number",
          description: "Request timeout in ms (default: 15000)",
        },
      },
      required: ["url"],
    },
    ...TOOL_POLICY_METADATA.web_fetch,
    permissions: {
      level: "readonly",
      scopes: ["network:read"],
    },
    telemetry: {
      category: "network",
      tags: ["tool:web_fetch", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "web_search",
    title: "Web Search",
    kind: "network",
    tier: "extension",
    description:
      "Discover web sources from keywords when no URL is known. Return ranked results (title, url, snippet) plus an optional synthesized answer; cite source URLs. This is keyword search, not URL fetching. Use web_fetch only for sources that need full-text inspection, then search/read their saved snapshot locally. Backend is configured via .chainlesschain/config.json:webSearch (default provider: auto — uses whichever API key is set, else keyless DuckDuckGo). Verification challenges are errors, not empty search results.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query (natural-language keywords)",
        },
        provider: {
          type: "string",
          enum: [
            "auto",
            "tavily",
            "brave",
            "bocha",
            "qianfan",
            "duckduckgo",
            "searxng",
            "baidu",
          ],
          description:
            "Override the configured search backend for this call (default: from config / auto)",
        },
        maxResults: {
          type: "number",
          description: "Maximum number of results to return (default: 8)",
        },
        maxBytes: {
          type: "integer",
          minimum: 1,
          description:
            "Raw search response download limit (default 10000000). Do not lower this to shorten snippets.",
        },
        maxSnippetChars: {
          type: "integer",
          minimum: 1,
          maximum: 10000,
          description:
            "Characters per search-result snippet (default 2000). Read the linked webpage for full text.",
        },
        timeout: {
          type: "number",
          description: "Request timeout in ms (default: 15000)",
        },
      },
      required: ["query"],
    },
    ...TOOL_POLICY_METADATA.web_search,
    permissions: {
      level: "readonly",
      scopes: ["network:read"],
    },
    telemetry: {
      category: "network",
      tags: ["tool:web_search", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "todo_write",
    title: "Todo Write",
    kind: "planning",
    tier: "extension",
    description:
      "Write or update the session's TODO list. Use this to track multi-step work; exactly one item may be in_progress at a time.",
    inputSchema: {
      type: "object",
      properties: {
        todos: {
          type: "array",
          description: "Full TODO list (replaces any existing list)",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "Stable identifier" },
              content: { type: "string", description: "TODO description" },
              status: {
                type: "string",
                enum: ["pending", "in_progress", "completed", "cancelled"],
                description: "Item state",
              },
            },
            required: ["id", "content", "status"],
          },
        },
        expected_revision: {
          type: "integer",
          minimum: 0,
          description:
            "Optional revision returned by the prior todo_write; stale revisions fail instead of overwriting another writer.",
        },
      },
      required: ["todos"],
    },
    ...TOOL_POLICY_METADATA.todo_write,
    permissions: {
      level: "session",
      scopes: ["session:write"],
    },
    telemetry: {
      category: "planning",
      tags: ["tool:todo_write", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "slash_command",
    title: "Slash Command",
    kind: "planning",
    tier: "extension",
    description:
      "Run a user-defined slash command (a reusable prompt macro from " +
      ".claude/commands/*.md or .chainlesschain/commands/*.md) and get back its " +
      "expanded prompt text to act on. The 'command' string is the slash " +
      "command exactly as a user would type it, e.g. '/review' or " +
      "'/git:commit fix the typo' — the leading slash is optional and trailing " +
      "words become $ARGUMENTS / $1..$9. @file references are expanded; " +
      "!`shell` snippets are NOT executed when invoked this way (run them via " +
      "run_shell if needed). Available commands are listed in the system " +
      "prompt; calling with an unknown command returns the list.",
    inputSchema: {
      type: "object",
      properties: {
        command: {
          type: "string",
          description:
            "The slash command to run, as typed by a user, e.g. '/review' or " +
            "'/git:commit fix the typo'. Leading '/' optional.",
        },
      },
      required: ["command"],
    },
    ...TOOL_POLICY_METADATA.slash_command,
    permissions: {
      level: "readonly",
      scopes: ["session:read"],
    },
    telemetry: {
      category: "planning",
      tags: ["tool:slash_command", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "ask_user_question",
    title: "Ask User Question",
    kind: "interaction",
    tier: "extension",
    description:
      "Ask the user a structured question. blocking (default) waits for a decision; deferred returns a pending receipt so independent work can continue and is restricted to non-authoritative preference/information collection. Deferred answers never grant permission or approve a branch.",
    inputSchema: {
      type: "object",
      properties: {
        question: {
          type: "string",
          description: "Question to show the user",
        },
        options: {
          type: "array",
          items: { type: "string" },
          description:
            "Optional multiple-choice options. When provided, user picks one (or many if multiSelect=true)",
        },
        multiSelect: {
          type: "boolean",
          description: "Allow multiple selections (default: false)",
        },
        mode: {
          type: "string",
          enum: ["blocking", "deferred"],
          description:
            "blocking waits for the answer (default). deferred immediately returns a pending receipt and may only be used for independent preference/information collection",
        },
        purpose: {
          type: "string",
          enum: ["decision", "authorization", "preference", "information"],
          description:
            "Why the answer is needed. decision/authorization questions are always blocking; deferred requires preference or information",
        },
        timeoutMs: {
          type: "number",
          description: "Max wait for user reply in ms (default: 60000)",
        },
        defaultValue: {
          description:
            "Fallback answer used only when onTimeout/onReject is useDefault",
        },
        onTimeout: {
          type: "string",
          enum: ["error", "useDefault", "skip"],
          description:
            "Timeout policy: error (default), useDefault, or skip with a null answer",
        },
        onReject: {
          type: "string",
          enum: ["error", "useDefault", "skip"],
          description:
            "User-rejection policy: error (default), useDefault, or skip with a null answer",
        },
      },
      required: ["question"],
    },
    ...TOOL_POLICY_METADATA.ask_user_question,
    permissions: {
      level: "readonly",
      scopes: ["interaction:prompt"],
    },
    telemetry: {
      category: "interaction",
      tags: [
        "tool:ask_user_question",
        "contract:coding-agent",
        "tier:extension",
      ],
    },
  },
  {
    name: "search_sessions",
    title: "Search Sessions",
    kind: "search",
    tier: "extension",
    description:
      "Search across all past agent session conversations using full-text search. Useful for finding prior context, decisions, or code discussed in previous sessions.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query (supports natural language keywords)",
        },
        limit: {
          type: "number",
          description: "Maximum number of results to return (default: 10)",
        },
      },
      required: ["query"],
    },
    ...TOOL_POLICY_METADATA.search_sessions,
    permissions: {
      level: "readonly",
      scopes: ["session:read"],
    },
    telemetry: {
      category: "search",
      tags: ["tool:search_sessions", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "notify",
    title: "Send Notification",
    kind: "notify",
    tier: "extension",
    description:
      "Push a notification to the user's configured channels (Telegram / WeCom / DingTalk / Feishu) and/or a paired mobile device. Use for long-running tasks: report completion, flag that you need a human decision, or surface an error. Best-effort: reports which channels delivered.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short notification title" },
        body: { type: "string", description: "Notification body text" },
        level: {
          type: "string",
          enum: ["info", "success", "failure"],
          description: "Severity (default: info)",
        },
      },
      required: ["title"],
    },
    ...TOOL_POLICY_METADATA.notify,
    permissions: {
      level: "standard",
      scopes: ["network:notify"],
    },
    telemetry: {
      category: "notify",
      tags: ["tool:notify", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "schedule",
    title: "Schedule / Monitor",
    kind: "schedule",
    tier: "extension",
    description:
      "Set up work that outlives this turn (persisted for `cc agenda run` to execute). Actions: `wakeup` — run a prompt once after a delay; `cron` — run a prompt on a 5-field cron schedule; `monitor` — run a shell command every interval and notify when its output matches a regex; `list` — show scheduled items; `cancel` — remove one by id.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["wakeup", "cron", "monitor", "list", "cancel"],
          description: "What to do",
        },
        prompt: {
          type: "string",
          description:
            "For wakeup/cron: the agent prompt to run (via `cc agent -p`) when it fires",
        },
        delay: {
          type: "string",
          description:
            "For wakeup: how long from now before it fires (e.g. 30s, 5m, 1h)",
        },
        cron: {
          type: "string",
          description:
            'For cron: a 5-field cron expression, e.g. "0 9 * * 1" (09:00 every Monday)',
        },
        timezone: {
          type: "string",
          description:
            'For cron: optional IANA time zone, e.g. "America/New_York". When omitted, the agenda driver host local time is used.',
        },
        command: {
          type: "string",
          description: "For monitor: the shell command to run each interval",
        },
        interval: {
          type: "string",
          description:
            "For monitor: how often to run the command (e.g. 30s, 5m)",
        },
        stop_when: {
          type: "string",
          description:
            "For monitor: a regex; when the command output matches, the monitor fires its notification and stops",
        },
        notify_title: {
          type: "string",
          description: "For monitor: notification title sent when it matches",
        },
        max_checks: {
          type: "number",
          description:
            "For monitor: give up after this many checks (optional safety cap)",
        },
        label: {
          type: "string",
          description: "Optional human label for list/cancel",
        },
        expires: {
          type: "string",
          description:
            "For wakeup/cron/monitor: retire the entry after this long if it hasn't fired (e.g. 2h, 7d); it then never fires",
        },
        jitter: {
          type: "string",
          description:
            "For wakeup/cron/monitor: a random-but-stable spread (e.g. 30s) so entries sharing a schedule fan out instead of firing all at once",
        },
        permission_mode: {
          type: "string",
          enum: [
            "plan",
            "manual",
            "default",
            "acceptEdits",
            "auto",
            "dontAsk",
            "bypassPermissions",
          ],
          description:
            "For wakeup/cron: run the fired `cc agent` with this permission mode instead of the ambient one (e.g. `plan` for a read-only report, `manual` to gate every action)",
        },
        worktree: {
          type: "boolean",
          description:
            "For wakeup/cron: run the fired `cc agent` in a fresh git worktree so its changes stay isolated",
        },
        max_turns: {
          type: "number",
          description:
            "For wakeup/cron: cap the fired agent's loop iterations (a per-task budget)",
        },
        goal_condition: {
          type: "string",
          description:
            "For wakeup/cron: run the fired agent to a completion condition, re-driving outer turns until met. Prefix exit-zero:/file-exists:/contains:/regex: (deterministic) or model:<desc> (model-judged). Invalid specs are dropped.",
        },
        max_outer_turns: {
          type: "number",
          description:
            "For wakeup/cron with goal_condition: max outer re-drive turns (default 10, hard cap 100)",
        },
        goal_max_tokens: {
          type: "number",
          description:
            "For wakeup/cron with goal_condition: token budget across outer turns",
        },
        goal_max_cost: {
          type: "number",
          description:
            "For wakeup/cron with goal_condition: cost budget (USD) across outer turns",
        },
        goal_max_time: {
          type: "number",
          description:
            "For wakeup/cron with goal_condition: wall-clock budget (ms) across outer turns",
        },
        id: {
          type: "string",
          description: "For cancel: the schedule entry id to remove",
        },
      },
      required: ["action"],
    },
    ...TOOL_POLICY_METADATA.schedule,
    permissions: {
      level: "standard",
      scopes: ["schedule:write"],
    },
    telemetry: {
      category: "schedule",
      tags: ["tool:schedule", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "publish_artifact",
    title: "Publish Artifact",
    kind: "artifact",
    tier: "extension",
    description:
      "Publish a finished deliverable file (Markdown report, patch, screenshot, test log, findings JSON) as a durable artifact the user can find later with `cc artifacts`. The file is copied into the user's artifact store with metadata; only the metadata enters the conversation. Use at the END of a task for its key outputs — not for intermediate scratch files.",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description:
            "Path of the file to publish (relative to cwd or absolute)",
        },
        title: {
          type: "string",
          description: "Human title for the artifact (default: the file name)",
        },
        kind: {
          type: "string",
          enum: ["report", "patch", "screenshot", "log", "data", "other"],
          description: "What kind of deliverable this is (default: other)",
        },
        ttl_days: {
          type: "number",
          description:
            "Days to retain before `cc artifacts clean` may remove it (default 30)",
        },
      },
      required: ["path"],
    },
    ...TOOL_POLICY_METADATA.publish_artifact,
    permissions: {
      level: "standard",
      scopes: ["filesystem:read", "artifact:write"],
    },
    telemetry: {
      category: "artifact",
      tags: [
        "tool:publish_artifact",
        "contract:coding-agent",
        "tier:extension",
      ],
    },
  },
  {
    name: "browser_state",
    title: "Browser State",
    kind: "browser",
    tier: "extension",
    description:
      "Capture live state from the user's real Chrome over CDP: current URL/title, open tabs, console messages and failed/error network requests observed during a short watch window, a capped DOM snapshot, and optionally a screenshot (published as a session-bound Artifact; no host temp path enters the agent result). Requires a debuggable Chrome — the user starts one with `cc browse chrome launch`. Console/network capture starts at attach time (CDP keeps no history) — set reload=true to observe load-time errors. Use to verify web changes in the user's logged-in browser.",
    inputSchema: {
      type: "object",
      properties: {
        port: {
          type: "number",
          description: "CDP port of the debuggable Chrome (default 9222)",
        },
        tab: {
          type: "number",
          description: "Tab index to observe (default 0)",
        },
        reload: {
          type: "boolean",
          description:
            "Reload the page first to capture load-time console/network (default false)",
        },
        watch_ms: {
          type: "number",
          description: "Observation window in milliseconds (default 3000)",
        },
        include_dom: {
          type: "boolean",
          description: "Include a capped HTML snapshot (default true)",
        },
        dom_cap: {
          type: "number",
          description: "Max HTML characters to return (default 40000)",
        },
        screenshot: {
          type: "boolean",
          description:
            "Capture a screenshot and return opaque, session-bound Artifact metadata (default false)",
        },
      },
      required: [],
    },
    ...TOOL_POLICY_METADATA.browser_state,
    permissions: {
      level: "standard",
      scopes: ["browser:read"],
    },
    telemetry: {
      category: "browser",
      tags: ["tool:browser_state", "contract:coding-agent", "tier:extension"],
    },
  },
  {
    name: "browser_act",
    title: "Browser Actions",
    kind: "browser",
    tier: "extension",
    description:
      "Perform EXPLICIT actions in the user's connected Chrome over loopback CDP: click, type, press, navigate (http/https only), waitForSelector, screenshot, assertText, upload from a managed session Artifact, and download into a generated session Artifact. Approval-gated (HIGH risk): use browser_state first to observe; only act when the task genuinely requires driving the browser. Host-provided evidence authority can bind every action to an origin grant/revision, session, diff and test run. Steps run in order and fail fast unless continue_on_error; every executed step is audit-logged under ~/.chainlesschain/browser-actions/. Requires a debuggable Chrome (`cc browse chrome launch`).",
    inputSchema: {
      type: "object",
      properties: {
        actions: {
          type: "array",
          description:
            "Ordered action steps. Each item: {type: click|type|press|navigate|waitForSelector|screenshot|assertText|upload|download}. Upload needs selector+artifact_id and accepts no path; download needs selector and writes only a generated session Artifact. Screenshot and download take no caller path.",
          items: {
            type: "object",
            properties: {
              type: {
                type: "string",
                enum: [
                  "click",
                  "type",
                  "press",
                  "navigate",
                  "waitForSelector",
                  "screenshot",
                  "assertText",
                  "upload",
                  "download",
                ],
                description: "Action kind",
              },
              selector: {
                type: "string",
                description:
                  "CSS selector (click/type/waitForSelector/assertText/upload/download)",
              },
              text: { type: "string", description: "Text to type (type)" },
              key: {
                type: "string",
                description: "Key to press, e.g. Enter (press)",
              },
              url: {
                type: "string",
                description: "http(s):// URL to open (navigate)",
              },
              timeout_ms: {
                type: "number",
                description:
                  "waitForSelector timeout in ms (default 5000, max 30000)",
              },
              expected: {
                type: "string",
                description: "Expected substring (assertText)",
              },
              artifact_id: {
                type: "string",
                description:
                  "Managed Artifact id to upload (upload); must belong to the active session",
              },
            },
            required: ["type"],
          },
        },
        cdp_url: {
          type: "string",
          description:
            "CDP endpoint — loopback-only, e.g. http://127.0.0.1:9222 (default port 9222)",
        },
        port: {
          type: "number",
          description: "CDP port of the debuggable Chrome (default 9222)",
        },
        tab: {
          type: "number",
          description: "Tab index to act in (default 0)",
        },
        continue_on_error: {
          type: "boolean",
          description:
            "Keep executing remaining steps after a failed one (default false: fail fast)",
        },
      },
      required: ["actions"],
    },
    ...TOOL_POLICY_METADATA.browser_act,
    permissions: {
      level: "elevated",
      scopes: ["browser:act", "artifact:read", "artifact:write"],
    },
    telemetry: {
      category: "browser",
      tags: ["tool:browser_act", "contract:coding-agent", "tier:extension"],
    },
  },
]);

const CODING_AGENT_MVP_TOOL_NAMES = Object.freeze(
  CODING_AGENT_TOOL_CONTRACTS.filter((tool) => tool.tier === "mvp").map(
    (tool) => tool.name,
  ),
);

const CODING_AGENT_EXTENSION_TOOL_NAMES = Object.freeze(
  CODING_AGENT_TOOL_CONTRACTS.filter((tool) => tool.tier === "extension").map(
    (tool) => tool.name,
  ),
);

const TOOL_CONTRACT_MAP = new Map(
  CODING_AGENT_TOOL_CONTRACTS.map((tool) => [tool.name, tool]),
);

function getCodingAgentToolContract(name) {
  const tool = TOOL_CONTRACT_MAP.get(name);
  return tool ? cloneValue(tool) : null;
}

function getCodingAgentToolContracts(options = {}) {
  const { tier = null } = options;
  return CODING_AGENT_TOOL_CONTRACTS.filter((tool) => {
    if (tier && tool.tier !== tier) {
      return false;
    }
    return true;
  }).map(cloneValue);
}

function listCodingAgentToolNames(options = {}) {
  return getCodingAgentToolContracts(options).map((tool) => tool.name);
}

function isCodingAgentMvpTool(name) {
  return CODING_AGENT_MVP_TOOL_NAMES.includes(name);
}

function getCodingAgentToolPolicy(name) {
  const tool = TOOL_CONTRACT_MAP.get(name);
  if (!tool) {
    return null;
  }

  return {
    tier: tool.tier,
    riskLevel: tool.riskLevel,
    availableInPlanMode: tool.availableInPlanMode,
    planModeBehavior: tool.planModeBehavior || "standard",
    requiresPlanApproval: tool.requiresPlanApproval,
    approvalFlow: tool.approvalFlow,
    permissions: cloneValue(tool.permissions),
  };
}

function getCodingAgentFunctionToolDefinition(name) {
  const tool = TOOL_CONTRACT_MAP.get(name);
  return tool ? createFunctionToolContract(tool) : null;
}

function getCodingAgentFunctionToolDefinitions(options = {}) {
  const { tier = null, names = null } = options;
  const allowedNames =
    Array.isArray(names) && names.length > 0 ? new Set(names) : null;

  return CODING_AGENT_TOOL_CONTRACTS.filter((tool) => {
    if (tier && tool.tier !== tier) {
      return false;
    }
    if (allowedNames && !allowedNames.has(tool.name)) {
      return false;
    }
    return true;
  }).map(createFunctionToolContract);
}

module.exports = {
  CODING_AGENT_TOOL_CONTRACTS,
  CODING_AGENT_MVP_TOOL_NAMES,
  CODING_AGENT_EXTENSION_TOOL_NAMES,
  getCodingAgentFunctionToolDefinition,
  getCodingAgentFunctionToolDefinitions,
  getCodingAgentToolContract,
  getCodingAgentToolContracts,
  getCodingAgentToolPolicy,
  isCodingAgentMvpTool,
  listCodingAgentToolNames,
};
