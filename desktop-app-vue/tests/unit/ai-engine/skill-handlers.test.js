/**
 * Skill Handlers 单元测试
 *
 * 测试覆盖：
 * - env-doctor: 环境诊断（运行时检测、端口检查）
 * - repo-map: 代码库结构映射（符号提取、文件扫描）
 * - context-loader: 智能上下文加载（意图分析、token预算）
 * - lint-and-fix: Lint自动修复（linter检测、报告生成）
 * - test-and-fix: 测试自动修复（框架检测、结果解析）
 * - v0.37.6: backup-manager, query-enhancer, memory-insights, data-exporter, crypto-toolkit,
 *           network-diagnostics, password-generator, text-transformer, color-picker, performance-profiler
 * - SkillLoader: 90个内置技能加载验证
 * - v0.36.2: prompt-enhancer, codebase-qa, auto-context, multi-model-router,
 *            code-translator, dead-code-eliminator, changelog-generator,
 *            mock-data-generator, git-history-analyzer, i18n-manager
 * - v0.37.2: pdf-toolkit, doc-converter, excel-analyzer, pptx-creator,
 *            doc-comparator, audio-transcriber, video-toolkit,
 *            subtitle-generator, tts-synthesizer, media-metadata
 * - v0.37.4: image-editor, ocr-scanner, image-generator, chart-creator,
 *            word-generator, csv-processor, template-renderer, code-runner,
 *            voice-commander, file-compressor
 * - v0.37.5: json-yaml-toolkit, regex-playground, log-analyzer, system-monitor,
 *            http-client, markdown-enhancer, snippet-library, knowledge-graph,
 *            clipboard-manager, env-file-manager
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import os from "node:os";
import path from "path";
import fs from "fs";
import { execFileSync } from "node:child_process";
import { createEnvironmentContext } from "../../../src/main/ai-engine/cowork/skills/__tests__/helpers/bundled-skill-environment.js";
import { withTestFilesystemHandler } from "../../../src/main/ai-engine/cowork/skills/__tests__/helpers/bundled-skill-filesystem.js";
import { createTestProcessContext } from "../../../src/main/ai-engine/cowork/skills/__tests__/helpers/bundled-skill-process.js";

function loadFilesystemHandler(skillId) {
  return withTestFilesystemHandler(
    require(
      `../../../src/main/ai-engine/cowork/skills/builtin/${skillId}/handler.js`,
    ),
    skillId,
  );
}

function createGitProcessContext(
  skillId,
  projectRoot,
  { gitEnv, ...options } = {},
) {
  return {
    projectRoot,
    workspaceRoot: projectRoot,
    workspacePath: projectRoot,
    ...createTestProcessContext(
      skillId,
      ({ file, args, cwd, timeout, maxBuffer, input, env = gitEnv }) =>
        execFileSync(file, args, {
          cwd,
          timeout,
          maxBuffer,
          encoding: "utf8",
          input,
          env,
          stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
          windowsHide: true,
        }),
      { allowedRoots: [projectRoot], ...options },
    ),
  };
}

// Mock logger
vi.mock("../../../src/main/utils/logger.js", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

// Mock electron app for SkillLoader
vi.mock("electron", () => ({
  app: {
    getPath: vi.fn(() => "/tmp/test-userdata"),
  },
}));

describe("Skill Handlers", () => {
  // ============================================================
  // env-doctor handler
  // ============================================================
  describe("env-doctor handler", { timeout: 60000 }, () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("env-doctor");
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should run full diagnostics by default", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "" },
        createGitProcessContext("env-doctor", projectRoot),
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
      expect(result.result.runtimes).toBeDefined();
      expect(result.result.ports).toBeDefined();
      expect(result.result.docker).toBeDefined();
      expect(result.report).toContain("Environment Doctor Report");
    });

    it("should check runtimes category", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--check runtimes" },
        createGitProcessContext("env-doctor", projectRoot),
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeInstanceOf(Array);
      // Node.js should always be detected in test environment
      const nodeResult = result.result.find((r) => r.name === "Node.js");
      expect(nodeResult).toBeDefined();
      expect(nodeResult.ok).toBe(true);
    });

    it("should check ports category", async () => {
      const result = await handler.execute({ input: "--check ports" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeInstanceOf(Array);
      expect(result.result.length).toBe(8);
      // Each port should have port and service fields
      expect(result.result[0]).toHaveProperty("port");
      expect(result.result[0]).toHaveProperty("service");
    });

    it("should generate fix commands", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--fix" },
        createGitProcessContext("env-doctor", projectRoot),
      );
      expect(result.success).toBe(true);
      expect(result.fixCommands).toBeDefined();
      expect(result.message).toBeDefined();
    });

    it("should run preflight check", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--preflight" },
        createGitProcessContext("env-doctor", projectRoot),
      );
      expect(typeof result.success).toBe("boolean");
      expect(result.result).toBeDefined();
      expect(result.critical).toBeInstanceOf(Array);
    });
  });

  // ============================================================
  // repo-map handler
  // ============================================================
  describe("repo-map handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("repo-map");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should scan the skills directory and find symbols", async () => {
      const skillsDir = path.resolve(
        __dirname,
        "../../../src/main/ai-engine/cowork/skills",
      );
      const result = await handler.execute(
        { input: skillsDir },
        { workspacePath: skillsDir },
      );
      expect(result.success).toBe(true);
      expect(result.result.fileCount).toBeGreaterThan(0);
      expect(result.result.symbolCount).toBeGreaterThan(0);
      expect(result.message).toContain("Scanned");
    });

    it("should find a specific symbol", async () => {
      const skillsDir = path.resolve(
        __dirname,
        "../../../src/main/ai-engine/cowork/skills",
      );
      const result = await handler.execute(
        { input: `${skillsDir} --find MarkdownSkill` },
        { workspacePath: skillsDir },
      );
      expect(result.success).toBe(true);
      expect(result.result.length).toBeGreaterThan(0);
      expect(result.message).toContain("MarkdownSkill");
    });

    it("should handle non-existent directory gracefully", async () => {
      const missingDirectory = path.join(
        os.tmpdir(),
        `repo-map-nonexistent-${process.pid}-${Date.now()}`,
      );
      const result = await handler.execute(
        { input: "" },
        { workspacePath: missingDirectory },
      );
      expect(result.success).toBe(true);
      expect(result.result.fileCount).toBe(0);
    });

    it("should extract JS class symbols", async () => {
      const testDir = path.resolve(
        __dirname,
        "../../../src/main/ai-engine/cowork/skills",
      );
      const result = await handler.execute(
        { input: `${testDir} --filter *.js` },
        { workspacePath: testDir },
      );
      expect(result.success).toBe(true);
      // Should find BaseSkill, MarkdownSkill, etc.
      expect(result.message).toContain("class");
    });
  });

  // ============================================================
  // context-loader handler
  // ============================================================
  describe("context-loader handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("context-loader");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should prime context for a topic", async () => {
      const _mainDir = path.resolve(__dirname, "../../../src/main");
      const result = await handler.execute(
        { input: "prime skill" },
        { workspacePath: path.resolve(__dirname, "../../..") },
      );
      expect(result.success).toBe(true);
      expect(result.result.loaded).toBeInstanceOf(Array);
      expect(result.result.usedTokens).toBeGreaterThan(0);
      expect(result.message).toContain("Context Loaded");
    });

    it("should set token budget", async () => {
      const result = await handler.execute({ input: "budget 10000" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("10000");
    });

    it("should reject invalid budget", async () => {
      const result = await handler.execute({ input: "budget 500" }, {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("1000");
    });

    it("should return status", async () => {
      const result = await handler.execute({ input: "status" }, {});
      expect(result.success).toBe(true);
    });

    it("should clear loaded context", async () => {
      // Prime first
      await handler.execute(
        { input: "prime skill" },
        { workspacePath: path.resolve(__dirname, "../../..") },
      );
      // Then clear
      const result = await handler.execute({ input: "clear" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Cleared");
    });
  });

  // ============================================================
  // lint-and-fix handler
  // ============================================================
  describe("lint-and-fix handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("lint-and-fix");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should detect ESLint in the project (detection only)", () => {
      // Test the linter detection logic without actually running ESLint
      const projectRoot = path.resolve(__dirname, "../../..");
      const eslintConfigs = [
        ".eslintrc.js",
        ".eslintrc.cjs",
        ".eslintrc.json",
        ".eslintrc.yml",
        "eslint.config.js",
        "eslint.config.mjs",
        "eslint.config.cjs",
      ];
      const hasEslint = eslintConfigs.some((config) =>
        fs.existsSync(path.join(projectRoot, config)),
      );
      expect(hasEslint).toBe(true);
    });

    it("should handle missing linter gracefully", async () => {
      const projectRoot = fs.mkdtempSync(
        path.join(os.tmpdir(), "lint-and-fix-test-"),
      );
      try {
        const result = await handler.execute(
          { input: "--check-only" },
          { workspacePath: projectRoot },
        );
        expect(result.success).toBe(false);
        expect(result.message).toContain("No linter");
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true });
      }
    });
  });

  // ============================================================
  // test-and-fix handler
  // ============================================================
  describe("test-and-fix handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("test-and-fix");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should detect Vitest in the project (detection only)", () => {
      // Test the framework detection logic without actually running tests
      const projectRoot = path.resolve(__dirname, "../../..");
      const vitestConfig = path.join(projectRoot, "vitest.config.ts");
      const hasVitest = fs.existsSync(vitestConfig);
      expect(hasVitest).toBe(true);
    });

    it("should handle missing test framework gracefully", async () => {
      const projectRoot = fs.mkdtempSync(
        path.join(os.tmpdir(), "test-and-fix-test-"),
      );
      try {
        const result = await handler.execute(
          { input: "" },
          { workspacePath: projectRoot },
        );
        expect(result.success).toBe(false);
        expect(result.message).toContain("No test framework");
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true });
      }
    });
  });

  // ============================================================
  // refactor handler
  // ============================================================
  describe("refactor handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("refactor");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should detect code smells in a directory", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--detect-smells" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
      expect(result.result.smells).toBeDefined();
      expect(result.result.fileCount).toBeGreaterThan(0);
    });

    it("should preview rename across files", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--rename logger logService" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
      expect(result.result.affected).toBeDefined();
    });
  });

  // ============================================================
  // doc-generator handler
  // ============================================================
  describe("doc-generator handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("doc-generator");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    // Scans src/main IPC handlers across hundreds of files; per-test 120s timeout
    // because parallel suite load can stretch this past the global 60s cap.
    it("should generate IPC reference", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--ipc-reference" },
        { workspacePath: path.join(projectRoot, "src/main") },
      );
      expect(result.success).toBe(true);
      expect(result.result.totalHandlers).toBeGreaterThan(0);
      expect(result.message).toContain("IPC Handler Reference");
    }, 120000);

    it("should generate README for a directory", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--readme" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
      expect(result.result.files).toBeDefined();
    });
  });

  // ============================================================
  // api-tester handler
  // ============================================================
  describe("api-tester handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("api-tester");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should discover IPC handlers", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--discover" },
        { workspacePath: path.join(projectRoot, "src/main") },
      );
      expect(result.success).toBe(true);
      expect(result.result.totalHandlers).toBeGreaterThan(0);
      expect(result.message).toContain("IPC Handler Discovery");
    });

    it("should generate test stubs for an IPC file", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const ipcFile = path.join(projectRoot, "src/main/ipc/logger-ipc.js");
      expect(fs.existsSync(ipcFile)).toBe(true);
      const result = await handler.execute(
        { input: "--generate src/main/ipc/logger-ipc.js" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.handlerCount).toBe(1);
      expect(result.result.testCode).toContain("logger:write");
    });

    it("should discover canonical and injected IPC receivers without suffix lookalikes", async () => {
      const workspacePath = fs.mkdtempSync(
        path.join(os.tmpdir(), "api-tester-"),
      );
      try {
        fs.writeFileSync(
          path.join(workspacePath, "handlers.js"),
          [
            'ipcMain.handle("plain:invoke", async (event, value) => {});',
            'ipcMain.on("plain:event", (_event, payload) => {});',
            'hostIpcMain.handle("host:invoke", async (event, options) => {});',
            'hostIpcMain . on("host:event", (_, payload) => {});',
            'other.handle("ignore:object", (event) => {});',
            'notipcMain.handle("ignore:suffix", (event) => {});',
            'nothostIpcMain.on("ignore:host-suffix", (event) => {});',
          ].join("\n"),
        );
        const result = await handler.execute(
          { input: "--discover" },
          { workspacePath },
        );
        expect(result.success).toBe(true);
        expect(result.result.totalHandlers).toBe(4);
        expect(result.result.handlers).toEqual([
          {
            channel: "plain:invoke",
            type: "handle",
            params: ["value"],
            file: "handlers.js",
            line: 1,
          },
          {
            channel: "host:invoke",
            type: "handle",
            params: ["options"],
            file: "handlers.js",
            line: 3,
          },
          {
            channel: "plain:event",
            type: "on",
            params: ["payload"],
            file: "handlers.js",
            line: 2,
          },
          {
            channel: "host:event",
            type: "on",
            params: ["payload"],
            file: "handlers.js",
            line: 4,
          },
        ]);
      } finally {
        fs.rmSync(workspacePath, { recursive: true, force: true });
      }
    });
  });

  // ============================================================
  // onboard-project handler
  // ============================================================
  describe("onboard-project handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("onboard-project");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should analyze current project", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.info.techStack.length).toBeGreaterThan(0);
      expect(result.message).toContain("Project Onboarding");
    });

    it("should generate contributor guide", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--for-contributor" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.message).toContain("Contributor Guide");
    });
  });

  // ============================================================
  // dependency-analyzer handler
  // ============================================================
  describe("dependency-analyzer handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("dependency-analyzer");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should build dependency graph", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--graph" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
      expect(result.result.fileCount).toBeGreaterThan(0);
      expect(result.message).toContain("Dependency Graph");
    });

    it("should detect circular dependencies", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--circular" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
      expect(result.result.cycles).toBeDefined();
    });
  });

  // ============================================================
  // project-scaffold handler
  // ============================================================
  describe("project-scaffold handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/project-scaffold/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should scaffold a new skill", async () => {
      const result = await handler.execute(
        { input: "skill test-skill --category testing --with-handler" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.generatedFiles.length).toBe(2);
      expect(result.generatedFiles[0].path).toContain("SKILL.md");
      expect(result.generatedFiles[1].path).toContain("handler.js");
    });

    it("should scaffold a Vue page", async () => {
      const result = await handler.execute(
        { input: "page MyDashboard --store --route /my-dashboard" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.generatedFiles.length).toBe(2);
      expect(result.result.routerEntry).toBeDefined();
    });

    it("should scaffold an IPC module", async () => {
      const result = await handler.execute(
        { input: "ipc-module notification-manager --handlers 5" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.generatedFiles.length).toBe(2);
    });
  });

  // ============================================================
  // db-migration handler
  // ============================================================
  describe("db-migration handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("db-migration");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should inspect schema from source files", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--inspect" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.tables).toBeDefined();
    });

    it("should generate migration script", async () => {
      const result = await handler.execute(
        { input: "--generate 'add tags column to notes'" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.generatedFiles).toBeDefined();
      expect(result.generatedFiles[0].content).toContain("ALTER TABLE");
    });
  });

  // ============================================================
  // vulnerability-scanner handler
  // ============================================================
  describe("vulnerability-scanner handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("vulnerability-scanner");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should perform license audit", async () => {
      const projectRoot = fs.mkdtempSync(
        path.join(os.tmpdir(), "vulnerability-scanner-test-"),
      );
      const dependencyRoot = path.join(projectRoot, "node_modules", "example");
      fs.mkdirSync(dependencyRoot, { recursive: true });
      fs.writeFileSync(
        path.join(dependencyRoot, "package.json"),
        JSON.stringify({ name: "example", version: "1.0.0", license: "MIT" }),
      );
      try {
        const result = await handler.execute(
          { input: "--licenses" },
          { workspacePath: projectRoot },
        );
        expect(result.success).toBe(true);
        expect(result.result.licenses).toBeDefined();
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true });
      }
    });
  });

  // ============================================================
  // release-manager handler
  // ============================================================
  describe("release-manager handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("release-manager");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should perform dry run", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--dry-run" },
        createGitProcessContext("release-manager", projectRoot),
      );
      expect(result.success).toBe(true);
      expect(result.result.currentVersion).toBeDefined();
      expect(result.result.newVersion).toBeDefined();
      expect(result.message).toContain("Dry Run");
    });
  });

  // ============================================================
  // mcp-server-generator handler
  // ============================================================
  describe("mcp-server-generator handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/mcp-server-generator/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should generate MCP server from description", async () => {
      const result = await handler.execute(
        { input: "'an MCP server that manages tasks'" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.generatedFiles).toBeDefined();
      expect(result.generatedFiles.length).toBe(4);
    });

    it("should reject empty description", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // security-audit handler
  // ============================================================
  describe("security-audit handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("security-audit");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should run OWASP scan", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--owasp" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
      expect(result.result.findings).toBeDefined();
      expect(result.result.fileCount).toBeGreaterThan(0);
    });
  });

  // ============================================================
  // devops-automation handler
  // ============================================================
  describe("devops-automation handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("devops-automation");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should analyze project", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "analyze" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.project.type).toBe("electron");
    });

    it("should generate Dockerfile", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "dockerfile" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.generatedFiles).toBeDefined();
      expect(result.generatedFiles[0].content).toContain("FROM");
    });

    it("should generate CI config", async () => {
      const result = await handler.execute(
        { input: "ci-config --platform github" },
        { workspacePath: path.resolve(__dirname, "../../..") },
      );
      expect(result.success).toBe(true);
      expect(result.generatedFiles[0].path).toContain("github");
    });
  });

  // ============================================================
  // code-review handler
  // ============================================================
  describe("code-review handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("code-review");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should review a single file", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { action: "src/main/utils/logger.js" },
        { projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.summary).toBeDefined();
      expect(result.result.summary.score).toBeGreaterThan(0);
      expect(result.result.summary.filesReviewed).toBe(1);
      expect(result.message).toContain("Reviewed");
    });

    it("should review a directory", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { action: "src/main/utils" },
        { projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.summary.filesReviewed).toBeGreaterThan(1);
    });
  });

  // ============================================================
  // git-commit handler
  // ============================================================
  describe("git-commit handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/git-commit/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should handle dry-run mode", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { action: "--dry-run" },
        createGitProcessContext("git-commit", projectRoot),
      );
      expect(result.success).toBe(true);
      // Either suggests a commit (if staged) or says no staged changes
      expect(result.message).toBeDefined();
    });
  });

  // ============================================================
  // explain-code handler
  // ============================================================
  describe("explain-code handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("explain-code");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should explain a source file", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { action: "src/main/utils/logger.js" },
        { projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.language).toBe("JavaScript");
      expect(result.result.functions.length).toBeGreaterThan(0);
      expect(result.message).toContain("logger.js");
    });

    it("should return usage when no file provided", async () => {
      const result = await handler.execute({ action: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Usage");
    });
  });

  // ============================================================
  // data-analysis handler
  // ============================================================
  describe("data-analysis handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("data-analysis");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no file provided", async () => {
      const result = await handler.execute({ action: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Usage");
    });

    it("should handle non-existent file", async () => {
      const result = await handler.execute(
        { action: path.join(os.tmpdir(), "nonexistent", "data.csv") },
        {},
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("not found");
    });
  });

  // ============================================================
  // test-generator handler
  // ============================================================
  describe("test-generator handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("test-generator");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should generate tests for a source file", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { action: "src/main/utils/logger.js" },
        { projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.framework).toBe("vitest");
      expect(result.result.functionsFound).toBeGreaterThan(0);
      expect(result.result.testCode).toContain("describe");
      expect(result.message).toContain("Test Generation");
    });

    it("should return usage when no file provided", async () => {
      const result = await handler.execute({ action: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Usage");
    });
  });

  // ============================================================
  // performance-optimizer handler
  // ============================================================
  describe("performance-optimizer handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("performance-optimizer");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should analyze a source file", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { action: "src/main/utils/logger.js" },
        { projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.summary).toBeDefined();
      expect(result.result.summary.score).toBeGreaterThanOrEqual(0);
      expect(result.result.summary.score).toBeLessThanOrEqual(100);
      expect(result.message).toContain("Performance Analysis");
    });

    it("should analyze a directory", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { action: "src/main/utils --focus memory" },
        { projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.summary.filesAnalyzed).toBeGreaterThan(1);
      expect(result.result.summary.focus).toBe("memory");
    });
  });

  // ============================================================
  // architect-mode handler
  // ============================================================
  describe("architect-mode handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/architect-mode/handler.js"),
        "architect-mode",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should generate a plan for a task", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--plan-only add user authentication" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.plan).toBeDefined();
      expect(result.result.plan.phases).toBeDefined();
    });
  });

  // ============================================================
  // task-decomposer handler
  // ============================================================
  describe("task-decomposer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/task-decomposer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should decompose a complex task", async () => {
      const result = await handler.execute(
        {
          input:
            "--analyze add a new user profile page with tests and documentation",
        },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result.subTasks).toBeDefined();
      expect(result.result.subTasks.length).toBeGreaterThan(0);
    });
  });

  // ============================================================
  // bugbot handler
  // ============================================================
  describe("bugbot handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("bugbot");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should scan a directory for bugs", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--scan" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
      expect(result.result.summary).toBeDefined();
      expect(result.result.summary.total).toBeGreaterThanOrEqual(0);
    });
  });

  // ============================================================
  // fault-localizer handler
  // ============================================================
  describe("fault-localizer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/fault-localizer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should parse a Node.js error message", async () => {
      const result = await handler.execute(
        { input: "--error TypeError: Cannot read properties of undefined" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result.errorType).toBeDefined();
    });
  });

  // ============================================================
  // rules-engine handler
  // ============================================================
  describe("rules-engine handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/rules-engine/handler.js"),
        "rules-engine",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should list rules (empty when no rules dir)", async () => {
      const result = await handler.execute(
        { input: "--list" },
        { workspacePath: path.join(os.tmpdir(), "nonexistent-project") },
      );
      expect(result.success).toBe(true);
    });
  });

  // ============================================================
  // diff-previewer handler
  // ============================================================
  describe("diff-previewer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/diff-previewer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should show diff stats", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--stats" },
        createGitProcessContext("diff-previewer", projectRoot),
      );
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });
  });

  // ============================================================
  // commit-splitter handler
  // ============================================================
  describe("commit-splitter handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/commit-splitter/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should analyze uncommitted changes", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--analyze" },
        createGitProcessContext("commit-splitter", projectRoot),
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // impact-analyzer handler
  // ============================================================
  describe("impact-analyzer handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("impact-analyzer");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    // Scans whole project for impact graph; per-test 120s timeout to absorb
    // disk-IO contention when the suite is run alongside other batches.
    it("should analyze impact of a file", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--file src/main/utils/logger.js" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.targetFile).toBeDefined();
    }, 120000);
  });

  // ============================================================
  // screenshot-to-code handler
  // ============================================================
  describe("screenshot-to-code handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/screenshot-to-code/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no image provided", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success === true || result.success === false).toBe(true);
      expect(result.message).toBeDefined();
    });
  });

  // ============================================================
  // research-agent handler
  // ============================================================
  describe("research-agent handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/research-agent/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should evaluate a library", async () => {
      // Handler shells out to `npm view vitest` (15s internal timeout)
      // and `npm audit` (20s internal timeout). On slower CI runners
      // (Ubuntu/Windows) the registry round-trip + audit can exceed
      // the 10s default test timeout — macOS happens to be fast
      // enough to slip under it. Give it 60s headroom.
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--evaluate vitest" },
        createGitProcessContext("research-agent", projectRoot),
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    }, 60_000);
  });

  // ============================================================
  // prompt-enhancer handler (v0.36.2)
  // ============================================================
  describe("prompt-enhancer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/prompt-enhancer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should enhance a prompt", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--enhance fix the login bug" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.intent).toBe("debug");
      expect(result.result.enhanced).toBeDefined();
    });

    it("should analyze a prompt", async () => {
      const result = await handler.execute(
        { input: "--analyze run unit tests for the search module" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result.intent).toBe("test");
    });

    it("should return template", async () => {
      const result = await handler.execute(
        { input: "--template code-review" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result.template).toBeDefined();
    });
  });

  // ============================================================
  // codebase-qa handler (v0.36.2)
  // ============================================================
  describe("codebase-qa handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("codebase-qa");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should build index", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--index" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
      expect(result.result.totalFiles).toBeGreaterThan(0);
    });

    it("should search for symbols", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--search logger" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
    });
  });

  // ============================================================
  // auto-context handler (v0.36.2)
  // ============================================================
  describe("auto-context handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/auto-context/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should detect context for a query", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--detect permission system" },
        createGitProcessContext("auto-context", projectRoot),
      );
      expect(result.success).toBe(true);
      expect(result.result.files).toBeDefined();
      expect(result.result.keywords).toBeDefined();
    });

    it("should set token budget", async () => {
      const result = await handler.execute({ input: "--budget 8000" }, {});
      expect(result.success).toBe(true);
    });
  });

  // ============================================================
  // multi-model-router handler (v0.36.2)
  // ============================================================
  describe("multi-model-router handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/multi-model-router/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should route a simple task to lightweight model", async () => {
      const result = await handler.execute(
        { input: "--route fix a typo in README" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result.complexity).toBeLessThanOrEqual(5);
      expect(result.result.recommendedModel).toBeDefined();
    });

    it("should route a complex task to premium model", async () => {
      const result = await handler.execute(
        {
          input:
            "--route refactor the entire authentication architecture across 15 files with security audit",
        },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result.complexity).toBeGreaterThanOrEqual(6);
    });

    it("should show config", async () => {
      const result = await handler.execute({ input: "--config" }, {});
      expect(result.success).toBe(true);
      expect(result.result.models).toBeDefined();
    });
  });

  // ============================================================
  // code-translator handler (v0.36.2)
  // ============================================================
  describe("code-translator handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("code-translator");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should detect language of a JS file", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--detect src/main/utils/logger.js" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.language).toBe("javascript");
    });

    it("should show usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.result.supportedTranslations).toBeDefined();
    });
  });

  // ============================================================
  // dead-code-eliminator handler (v0.36.2)
  // ============================================================
  describe("dead-code-eliminator handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/dead-code-eliminator/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should scan for unused exports", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--exports" },
        { workspacePath: path.join(projectRoot, "src/main/utils") },
      );
      expect(result.success).toBe(true);
      expect(result.result.deadCode).toBeDefined();
    });
  });

  // ============================================================
  // changelog-generator handler (v0.36.2)
  // ============================================================
  describe("changelog-generator handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/changelog-generator/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should generate changelog", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--generate" },
        createGitProcessContext("changelog-generator", projectRoot),
      );
      expect(result.success).toBe(true);
      expect(result.result.stats).toBeDefined();
    });
  });

  // ============================================================
  // mock-data-generator handler (v0.36.2)
  // ============================================================
  describe("mock-data-generator handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/mock-data-generator/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should generate user mock data", async () => {
      const result = await handler.execute(
        { input: "--type user --count 5" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result.data).toBeDefined();
      expect(result.result.data.length).toBe(5);
    });

    it("should generate product mock data", async () => {
      const result = await handler.execute(
        { input: "--type product --count 3" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result.data.length).toBe(3);
    });

    it("should show available types when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.result.availableTypes).toBeDefined();
    });
  });

  // ============================================================
  // git-history-analyzer handler (v0.36.2)
  // ============================================================
  describe("git-history-analyzer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/git-history-analyzer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should analyze hotspots", async () => {
      const projectRoot = fs.mkdtempSync(
        path.join(os.tmpdir(), "cc-git-hotspots-"),
      );
      try {
        // A hook can export the caller's worktree and index. Keep both setup
        // and the real broker's Git reads inside this two-commit repository.
        const gitEnv = {
          ...Object.fromEntries(
            Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)),
          ),
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_CONFIG_GLOBAL: path.join(projectRoot, ".gitconfig"),
        };
        fs.writeFileSync(
          gitEnv.GIT_CONFIG_GLOBAL,
          "[user]\nname = Fixture\nemail = fixture@example.invalid\n",
        );
        const git = (...args) =>
          execFileSync("git", args, {
            cwd: projectRoot,
            env: gitEnv,
            windowsHide: true,
          });
        git("init", "--quiet", "--template=");
        fs.writeFileSync(path.join(projectRoot, "hot.js"), "first\n");
        fs.writeFileSync(path.join(projectRoot, "cold.js"), "only\n");
        git("add", "hot.js", "cold.js");
        git("commit", "--quiet", "-m", "Add both files");
        fs.appendFileSync(path.join(projectRoot, "hot.js"), "second\n");
        git("commit", "--quiet", "-am", "Change only hot.js");

        const result = await handler.execute(
          { input: "--hotspots" },
          createGitProcessContext("git-history-analyzer", projectRoot, {
            gitEnv,
          }),
        );
        expect(result.success).toBe(true);
        expect(result.result.analysis).toEqual({
          totalCommits: 2,
          hotspots: [
            { file: "hot.js", changes: 2 },
            { file: "cold.js", changes: 1 },
          ],
        });
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true, maxRetries: 3 });
      }
    });
  });

  // ============================================================
  // i18n-manager handler (v0.36.2)
  // ============================================================
  describe("i18n-manager handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/i18n-manager/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should extract hardcoded strings", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--extract" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.total).toBeGreaterThanOrEqual(0);
    });

    it("should show usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("i18n Manager");
    });
  });

  // ============================================================
  // pdf-toolkit handler (v0.37.2)
  // ============================================================
  describe("pdf-toolkit handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/pdf-toolkit/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("PDF Toolkit");
    });

    it("should handle non-existent file", async () => {
      const result = await handler.execute(
        { input: "--extract /nonexistent/file.pdf" },
        {},
      );
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // doc-converter handler (v0.37.2)
  // ============================================================
  describe("doc-converter handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("doc-converter");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should detect format of a file", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--detect package.json" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.format).toBeDefined();
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Document Converter");
    });
  });

  // ============================================================
  // excel-analyzer handler (v0.37.2)
  // ============================================================
  describe("excel-analyzer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/excel-analyzer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Excel Analyzer");
    });
  });

  // ============================================================
  // pptx-creator handler (v0.37.2)
  // ============================================================
  describe("pptx-creator handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/pptx-creator/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should list templates", async () => {
      const result = await handler.execute({ input: "--list-templates" }, {});
      expect(result.success).toBe(true);
      expect(result.result.templates).toBeDefined();
      expect(result.result.templates.length).toBeGreaterThanOrEqual(4);
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("PPTX Creator");
    });
  });

  // ============================================================
  // doc-comparator handler (v0.37.2)
  // ============================================================
  describe("doc-comparator handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("doc-comparator");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should compare two text files", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--compare package.json vitest.config.ts" },
        { workspacePath: projectRoot },
      );
      expect(result.success).toBe(true);
      expect(result.result.stats).toBeDefined();
      expect(result.result.stats.similarity).toBeDefined();
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Document Comparator");
    });
  });

  // ============================================================
  // audio-transcriber handler (v0.37.2)
  // ============================================================
  describe("audio-transcriber handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/audio-transcriber/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should list providers", async () => {
      const projectRoot = path.resolve(__dirname, "../../..");
      const result = await handler.execute(
        { input: "--providers" },
        {
          ...createEnvironmentContext("audio-transcriber"),
          ...createGitProcessContext("audio-transcriber", projectRoot),
        },
      );
      expect(result.success).toBe(true);
      expect(result.result.providers).toBeDefined();
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Audio Transcriber");
    });
  });

  // ============================================================
  // video-toolkit handler (v0.37.2)
  // ============================================================
  describe("video-toolkit handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/video-toolkit/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Video Toolkit");
    });
  });

  // ============================================================
  // subtitle-generator handler (v0.37.2)
  // ============================================================
  describe("subtitle-generator handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/subtitle-generator/handler.js"),
        "subtitle-generator",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Subtitle Generator");
    });
  });

  // ============================================================
  // tts-synthesizer handler (v0.37.2)
  // ============================================================
  describe("tts-synthesizer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/tts-synthesizer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should list voices", async () => {
      const result = await handler.execute({ input: "--list-voices" }, {});
      expect(result.success).toBe(true);
      expect(result.result.voices).toBeDefined();
      expect(result.result.count).toBeGreaterThan(0);
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("TTS Synthesizer");
    });
  });

  // ============================================================
  // media-metadata handler (v0.37.2)
  // ============================================================
  describe("media-metadata handler", () => {
    let handler;

    beforeEach(() => {
      handler = loadFilesystemHandler("media-metadata");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Media Metadata");
    });

    it("should handle non-existent file", async () => {
      const result = await handler.execute(
        {
          input: `--extract ${path.join(os.tmpdir(), "nonexistent", "photo.jpg")}`,
        },
        {},
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("Not found");
    });
  });

  // ============================================================
  // image-editor handler (v0.37.4)
  // ============================================================
  describe("image-editor handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/image-editor/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should handle non-existent file for info", async () => {
      const result = await handler.execute(
        { input: "--info /nonexistent/photo.jpg" },
        {},
      );
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // ocr-scanner handler (v0.37.4)
  // ============================================================
  describe("ocr-scanner handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/ocr-scanner/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should list supported languages", async () => {
      const result = await handler.execute({ input: "--languages" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // image-generator handler (v0.37.4)
  // ============================================================
  describe("image-generator handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/image-generator/handler.js"),
        "image-generator",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should list presets", async () => {
      const result = await handler.execute({ input: "--presets" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // chart-creator handler (v0.37.4)
  // ============================================================
  describe("chart-creator handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/chart-creator/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should list chart types", async () => {
      const result = await handler.execute({ input: "--types" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // word-generator handler (v0.37.4)
  // ============================================================
  describe("word-generator handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/word-generator/handler.js"),
        "word-generator",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should handle non-existent file for read", async () => {
      const result = await handler.execute(
        { input: "--read /nonexistent/doc.docx" },
        {},
      );
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // csv-processor handler (v0.37.4)
  // ============================================================
  describe("csv-processor handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/csv-processor/handler.js"),
        "csv-processor",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should handle non-existent file", async () => {
      const result = await handler.execute(
        { input: "--read /nonexistent/data.csv" },
        {},
      );
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // template-renderer handler (v0.37.4)
  // ============================================================
  describe("template-renderer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/template-renderer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should list helpers", async () => {
      const result = await handler.execute({ input: "--helpers" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // code-runner handler (v0.37.4)
  // ============================================================
  describe("code-runner handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/code-runner/handler.js"),
        "code-runner",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should list supported languages", async () => {
      const result = await handler.execute(
        { input: "--languages" },
        createEnvironmentContext("code-runner", {
          PATH: process.env.PATH || "",
          Path: process.env.Path || "",
          PATHEXT: process.env.PATHEXT || "",
          SystemRoot: process.env.SystemRoot || "",
        }),
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // voice-commander handler (v0.37.4)
  // ============================================================
  describe("voice-commander handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/voice-commander/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should list commands", async () => {
      const result = await handler.execute({ input: "--list" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });

    it("should list categories", async () => {
      const result = await handler.execute({ input: "--categories" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // file-compressor handler (v0.37.4)
  // ============================================================
  describe("file-compressor handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/file-compressor/handler.js"),
        "file-compressor",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should handle non-existent zip file", async () => {
      const result = await handler.execute(
        { input: "--list /nonexistent/archive.zip" },
        {},
      );
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // json-yaml-toolkit handler (v0.37.5)
  // ============================================================
  describe("json-yaml-toolkit handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/json-yaml-toolkit/handler.js"),
        "json-yaml-toolkit",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should handle non-existent file", async () => {
      const result = await handler.execute(
        { input: "--format /nonexistent/data.json" },
        {},
      );
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // regex-playground handler (v0.37.5)
  // ============================================================
  describe("regex-playground handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/regex-playground/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should list pattern library", async () => {
      const result = await handler.execute({ input: "--library" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // log-analyzer handler (v0.37.5)
  // ============================================================
  describe("log-analyzer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/log-analyzer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should handle non-existent log file", async () => {
      const result = await handler.execute(
        { input: "--analyze /nonexistent/app.log" },
        {},
      );
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // system-monitor handler (v0.37.5)
  // ============================================================
  describe("system-monitor handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/system-monitor/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should show system overview by default", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });

    it("should show memory info", async () => {
      const result = await handler.execute({ input: "--memory" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // http-client handler (v0.37.5)
  // ============================================================
  describe("http-client handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/http-client/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should fail closed when the host network broker is unavailable", async () => {
      const result = await handler.execute(
        { input: "--get https://example.com" },
        {},
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain("network broker is unavailable");
    });

    it("should reject an unbranded host network broker", async () => {
      const request = vi.fn();
      const result = await handler.execute(
        { input: "--get https://example.com" },
        { networkBroker: { request } },
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain("Trusted runtime network broker");
      expect(request).not.toHaveBeenCalled();
    });

    it("should delegate network access to the host broker", async () => {
      const { EventEmitter } = require("node:events");
      const {
        createBundledSkillRuntimeNetworkBroker,
      } = require("../../../src/main/ai-engine/cowork/skills/bundled-skill-egress-broker.js");
      const https = {
        request: vi.fn((_options, callback) => {
          const req = new EventEmitter();
          req.end = vi.fn();
          req.destroy = vi.fn();
          req.setTimeout = vi.fn();
          const res = new EventEmitter();
          res.statusCode = 200;
          res.statusMessage = "OK";
          res.headers = { "content-type": "text/plain" };
          res.destroy = vi.fn();
          callback(res);
          process.nextTick(() => {
            res.emit("data", "brokered");
            res.emit("end");
          });
          return req;
        }),
      };
      const networkBroker = createBundledSkillRuntimeNetworkBroker(
        {
          skillId: "http-client",
          allowedDomains: ["example.com"],
          declassificationId: "test:http-client",
        },
        { https, auditSink: vi.fn() },
      );
      const result = await handler.execute(
        { input: "--get https://example.com" },
        { networkBroker },
      );
      expect(result.success).toBe(true);
      expect(https.request).toHaveBeenCalledWith(
        expect.objectContaining({
          hostname: "example.com",
          method: "GET",
        }),
        expect.any(Function),
      );
    });
  });

  // ============================================================
  // markdown-enhancer handler (v0.37.5)
  // ============================================================
  describe("markdown-enhancer handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/markdown-enhancer/handler.js"),
        "markdown-enhancer",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return error when no file specified", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(false);
      expect(result.error || result.message).toBeDefined();
    });

    it("should handle non-existent file", async () => {
      const result = await handler.execute(
        { input: "--toc /nonexistent/doc.md" },
        {},
      );
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // snippet-library handler (v0.37.5)
  // ============================================================
  describe("snippet-library handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/snippet-library/handler.js"),
        "snippet-library",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should list snippets", async () => {
      const result = await handler.execute({ input: "--list" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // knowledge-graph handler (v0.37.5)
  // ============================================================
  describe("knowledge-graph handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/knowledge-graph/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return error when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(false);
      expect(result.error || result.message).toBeDefined();
    });

    it("should show graph stats", async () => {
      const result = await handler.execute({ input: "--stats" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // clipboard-manager handler (v0.37.5)
  // ============================================================
  describe("clipboard-manager handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/clipboard-manager/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should show history", async () => {
      const result = await handler.execute({ input: "--history" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // env-file-manager handler (v0.37.5)
  // ============================================================
  describe("env-file-manager handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/env-file-manager/handler.js"),
        "env-file-manager",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should handle non-existent env file", async () => {
      const result = await handler.execute(
        { input: "--parse /nonexistent/.env" },
        {},
      );
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // backup-manager handler (v0.37.6)
  // ============================================================
  describe("backup-manager handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/backup-manager/handler.js"),
        "backup-manager",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should list backups", async () => {
      const result = await handler.execute({ input: "--list" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // query-enhancer handler (v0.37.6)
  // ============================================================
  describe("query-enhancer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/query-enhancer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should rewrite a query", async () => {
      const result = await handler.execute(
        { input: '--rewrite "how to fix memory leaks"' },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // memory-insights handler (v0.37.6)
  // ============================================================
  describe("memory-insights handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/memory-insights/handler.js"),
        "memory-insights",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return overview by default", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });

    it("should compute health score", async () => {
      const result = await handler.execute({ input: "--health" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // data-exporter handler (v0.37.6)
  // ============================================================
  describe("data-exporter handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/data-exporter/handler.js"),
        "data-exporter",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should detect file format", async () => {
      const result = await handler.execute(
        { input: "--detect " + __filename },
        {},
      );
      expect(result).toBeDefined();
    });
  });

  // ============================================================
  // crypto-toolkit handler (v0.37.6)
  // ============================================================
  describe("crypto-toolkit handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/crypto-toolkit/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should hash text", async () => {
      const result = await handler.execute(
        { input: '--hash "hello world"' },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });

    it("should generate uuid", async () => {
      const result = await handler.execute({ input: "--uuid" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // network-diagnostics handler (v0.37.6)
  // ============================================================
  describe("network-diagnostics handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/network-diagnostics/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should show local IPs", async () => {
      const result = await handler.execute({ input: "--ip" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // password-generator handler (v0.37.6)
  // ============================================================
  describe("password-generator handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/password-generator/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should generate password with no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });

    it("should generate passphrase", async () => {
      const result = await handler.execute(
        { input: "--passphrase --words 4" },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });

    it("should check password strength", async () => {
      const result = await handler.execute(
        { input: '--check "MyP@ssw0rd!123"' },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // text-transformer handler (v0.37.6)
  // ============================================================
  describe("text-transformer handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/text-transformer/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should base64 encode text", async () => {
      const result = await handler.execute(
        { input: '--base64-encode "hello world"' },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });

    it("should convert to camelCase", async () => {
      const result = await handler.execute(
        { input: '--camel "hello world test"' },
        {},
      );
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // color-picker handler (v0.37.6)
  // ============================================================
  describe("color-picker handler", () => {
    let handler;

    beforeEach(() => {
      handler = require("../../../src/main/ai-engine/cowork/skills/builtin/color-picker/handler.js");
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return usage when no input", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.message).toBeDefined();
    });

    it("should convert hex color", async () => {
      const result = await handler.execute({ input: "--convert #ff5733" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });

    it("should generate random colors", async () => {
      const result = await handler.execute({ input: "--random --count 3" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // performance-profiler handler (v0.37.6)
  // ============================================================
  describe("performance-profiler handler", () => {
    let handler;

    beforeEach(() => {
      handler = withTestFilesystemHandler(
        require("../../../src/main/ai-engine/cowork/skills/builtin/performance-profiler/handler.js"),
        "performance-profiler",
      );
    });

    it("should export init and execute functions", () => {
      expect(typeof handler.init).toBe("function");
      expect(typeof handler.execute).toBe("function");
    });

    it("should return snapshot by default", async () => {
      const result = await handler.execute({ input: "" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });

    it("should analyze memory", async () => {
      const result = await handler.execute({ input: "--memory" }, {});
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  // ============================================================
  // SkillLoader - verify 146 builtin skills
  // ============================================================
  // Skills that intentionally ship as guidance/runbook only (SKILL.md with
  // no executable handler.js) — the loader injects their content as context
  // rather than invoking code. Keep this list in sync when adding doc-only
  // skills so the handler-coverage assertion below stays meaningful.
  const DOC_ONLY_SKILLS = ["pdh-android-collector"];

  describe("SkillLoader - 146 builtin skills", () => {
    it("should find 146 SKILL.md files in builtin directory", () => {
      const builtinDir = path.resolve(
        __dirname,
        "../../../src/main/ai-engine/cowork/skills/builtin",
      );
      const dirs = fs
        .readdirSync(builtinDir, { withFileTypes: true })
        .filter((d) => d.isDirectory());

      const skillDirs = dirs.filter((d) => {
        const skillMd = path.join(builtinDir, d.name, "SKILL.md");
        return fs.existsSync(skillMd);
      });

      expect(skillDirs.length).toBe(146);
    });

    it("should have handler.js for every skill except documented doc-only skills", () => {
      const builtinDir = path.resolve(
        __dirname,
        "../../../src/main/ai-engine/cowork/skills/builtin",
      );
      const dirs = fs
        .readdirSync(builtinDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .filter((d) =>
          fs.existsSync(path.join(builtinDir, d.name, "SKILL.md")),
        );

      const missingHandler = dirs
        .filter(
          (d) => !fs.existsSync(path.join(builtinDir, d.name, "handler.js")),
        )
        .map((d) => d.name)
        .sort();

      // Only the documented guidance-only skills may lack a handler.
      expect(missingHandler).toEqual([...DOC_ONLY_SKILLS].sort());

      const handlerDirs = dirs.filter((d) =>
        fs.existsSync(path.join(builtinDir, d.name, "handler.js")),
      );
      expect(handlerDirs.length).toBe(dirs.length - DOC_ONLY_SKILLS.length);
    });

    it("should load all handlers without errors", () => {
      const builtinDir = path.resolve(
        __dirname,
        "../../../src/main/ai-engine/cowork/skills/builtin",
      );
      const dirs = fs
        .readdirSync(builtinDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .filter((d) =>
          fs.existsSync(path.join(builtinDir, d.name, "handler.js")),
        );

      for (const d of dirs) {
        const handlerPath = path.join(builtinDir, d.name, "handler.js");
        const mod = require(handlerPath);
        expect(typeof mod.init).toBe("function");
        expect(typeof mod.execute).toBe("function");
      }
    });

    it("all SKILL.md files should have required frontmatter fields", () => {
      const builtinDir = path.resolve(
        __dirname,
        "../../../src/main/ai-engine/cowork/skills/builtin",
      );
      const dirs = fs
        .readdirSync(builtinDir, { withFileTypes: true })
        .filter((d) => d.isDirectory());

      for (const d of dirs) {
        const skillMd = path.join(builtinDir, d.name, "SKILL.md");
        if (!fs.existsSync(skillMd)) {
          continue;
        }

        const content = fs.readFileSync(skillMd, "utf-8");
        // Check required frontmatter fields
        expect(content).toContain("name:");
        expect(content).toContain("description:");
        expect(content).toContain("version:");
        expect(content).toContain("category:");
      }
    });

    it("skills with handler field should have matching handler.js file", () => {
      const builtinDir = path.resolve(
        __dirname,
        "../../../src/main/ai-engine/cowork/skills/builtin",
      );
      const dirs = fs
        .readdirSync(builtinDir, { withFileTypes: true })
        .filter((d) => d.isDirectory());

      for (const d of dirs) {
        const skillMd = path.join(builtinDir, d.name, "SKILL.md");
        if (!fs.existsSync(skillMd)) {
          continue;
        }

        const content = fs.readFileSync(skillMd, "utf-8");
        if (content.includes("handler: ./handler.js")) {
          const handlerPath = path.join(builtinDir, d.name, "handler.js");
          expect(fs.existsSync(handlerPath)).toBe(true);
        }
      }
    });
  });
});
