import { Readable } from "node:stream";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MockDatabase } from "../helpers/mock-db.js";
import { bootstrap, shutdown } from "../../src/runtime/bootstrap.js";
import { askPassword } from "../../src/lib/prompts.js";
import { logger } from "../../src/lib/logger.js";
import {
  readNewWalletPassword,
  registerWalletCommand,
} from "../../src/commands/wallet.js";

vi.mock("../../src/runtime/bootstrap.js", () => ({
  bootstrap: vi.fn(),
  shutdown: vi.fn(),
}));
vi.mock("../../src/lib/prompts.js", () => ({ askPassword: vi.fn() }));

const savedExitCode = process.exitCode;
const terminal = { stdin: { isTTY: true }, stdout: { isTTY: true } };
const value = " synthetic-wallet-input ";
const invoke = (...args) => {
  const program = new Command();
  registerWalletCommand(program);
  return program.parseAsync(["wallet", "create", ...args], { from: "user" });
};

afterEach(() => {
  process.exitCode = savedExitCode;
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("wallet create password input", () => {
  it("confirms masked terminal input and preserves spaces", async () => {
    askPassword.mockResolvedValue(value);
    await expect(readNewWalletPassword({}, terminal)).resolves.toBe(value);
    expect(askPassword).toHaveBeenCalledTimes(2);
  });

  it("rejects a confirmation mismatch without showing input", async () => {
    askPassword.mockResolvedValueOnce(value).mockResolvedValueOnce("other");
    await expect(readNewWalletPassword({}, terminal)).rejects.toThrow(
      "Wallet passwords do not match",
    );
  });

  it("does not forward raw input errors", async () => {
    askPassword.mockRejectedValueOnce(new Error(value));
    await expect(readNewWalletPassword({}, terminal)).rejects.toThrow(
      /^Wallet password input failed or was cancelled$/,
    );
  });

  it("rejects implicit stdin, terminal stdin mode and JSON prompts", async () => {
    await expect(
      readNewWalletPassword({}, { stdin: Readable.from([value]) }),
    ).rejects.toThrow(/password-stdin/);
    await expect(
      readNewWalletPassword({ passwordStdin: true }, terminal),
    ).rejects.toThrow(/password-stdin/);
    await expect(
      readNewWalletPassword({ json: true }, terminal),
    ).rejects.toThrow(/password-stdin/);
    expect(askPassword).not.toHaveBeenCalled();
  });

  it("accepts piped stdin only explicitly, preserving spaces and removing CRLF", async () => {
    const stdin = Readable.from([value, "\r\n"]);
    await expect(
      readNewWalletPassword({ passwordStdin: true }, { stdin }),
    ).resolves.toBe(value);
  });

  it.each(["", "   \r\n", "one\ntwo\n"])(
    "rejects invalid pipe input (%j)",
    async (input) => {
      await expect(
        readNewWalletPassword(
          { passwordStdin: true },
          { stdin: Readable.from([input]) },
        ),
      ).rejects.toThrow(/password/);
    },
  );

  it.each([
    ["--password", ""],
    ["--password", "   "],
    ["--password", value, "--password-stdin"],
  ])("rejects invalid input before bootstrap", async (...args) => {
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    await invoke(...args);
    expect(process.exitCode).toBe(1);
    expect(bootstrap).not.toHaveBeenCalled();
    expect(JSON.stringify(error.mock.calls)).not.toContain(value.trim());
  });

  it.each(["argument", "pipe"])(
    "creates a wallet via %s without exposing secrets in JSON",
    async (mode) => {
      const db = new MockDatabase();
      bootstrap.mockResolvedValue({ db: { getDatabase: () => db } });
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      const error = vi.spyOn(logger, "error").mockImplementation(() => {});
      if (mode === "pipe")
        vi.spyOn(process, "stdin", "get").mockReturnValue(
          Readable.from([value, "\n"]),
        );
      const args =
        mode === "pipe" ? ["--password-stdin"] : ["--password", value];
      await invoke("--name", "Sample", "--json", ...args);
      expect(shutdown).toHaveBeenCalledOnce();
      expect(askPassword).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledOnce();
      expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
        name: "Sample",
        isDefault: true,
      });
      expect(JSON.stringify(log.mock.calls)).not.toContain(value.trim());
    },
  );
});
