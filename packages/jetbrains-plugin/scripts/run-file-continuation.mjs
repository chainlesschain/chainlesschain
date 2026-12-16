// Run after gradlew classes. This exercises the real Java bridge without a GUI.
import { execFile } from "node:child_process";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { CLI_BIN, testHome } from "../../cli/__tests__/e2e/_helpers/cli-e2e.js";
import {
  createFileContinuationFixture,
  createSearchCompactionFixture,
} from "../../cli/__tests__/e2e/_helpers/stream-file-continuation.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const search = process.argv.includes("--search-compaction");
const kotlin = process.argv
  .slice(2)
  .find((value) => value !== "--search-compaction");
const t = testHome("jetbrains-pages");
const jdk = (name) =>
  process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", name) : name;
const exec = promisify(execFile);
const classes = join(t.configHome, "bridge");
const classpath = [
  classes,
  resolve(root, "build/classes/kotlin/main"),
  resolve(root, "build/classes/java/main"),
  ...(kotlin ? [resolve(kotlin)] : []),
].join(delimiter);
let fixture;
try {
  await exec(
    jdk("javac"),
    [
      "-encoding",
      "UTF-8",
      "-cp",
      classpath,
      "-d",
      classes,
      "-sourcepath",
      "src/main/java",
      "src/main/java/com/chainlesschain/ide/AgentChatSession.java",
      "src/main/java/com/chainlesschain/ide/ChatEvents.java",
      "src/test/java/com/chainlesschain/ide/FileContinuationSmokeMain.java",
    ],
    { cwd: root, windowsHide: true },
  );
  fixture = await (
    search ? createSearchCompactionFixture : createFileContinuationFixture
  )(t.workspace);
  const { stdout } = await exec(
    jdk("java"),
    [
      "-Dfile.encoding=UTF-8",
      "-cp",
      classpath,
      "com.chainlesschain.ide.FileContinuationSmokeMain",
      t.workspace,
      process.execPath,
      CLI_BIN,
      fixture.baseUrl,
      fixture.prompt,
      fixture.provider,
      fixture.terminal,
      ...fixture.flags,
      ...(search ? ["--resume", "panel-file-continuation"] : ["--ephemeral"]),
    ],
    {
      cwd: root,
      timeout: 115000,
      windowsHide: true,
      env: t.env({
        APPDATA: t.configHome,
        XDG_CONFIG_HOME: t.configHome,
        CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
        ...fixture.env,
      }),
    },
  );
  console.log(stdout.trim(), fixture.verify());
} catch (error) {
  console.error(fixture?.diagnostics());
  throw error;
} finally {
  await fixture?.close();
  t.cleanup();
}
