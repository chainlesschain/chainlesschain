import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { currentRelease } from "./docs-current-release.mjs";
import status from "../docs-website-v2/src/data/release-status.json" with { type: "json" };

const userPages = [
  "/",
  "/guide/getting-started.html",
  "/guide/installation.html",
  "/chainlesschain/overview.html",
  "/chainlesschain/ai-models.html",
  "/chainlesschain/cli.html",
  "/chainlesschain/cli-agent.html",
  "/chainlesschain/cli-evolution.html",
  "/chainlesschain/cli-llm.html",
  "/chainlesschain/cli-runtime-current.html",
  "/chainlesschain/cli-setup.html",
  "/chainlesschain/cli-update.html",
  "/chainlesschain/ide-plugin.html",
  "/chainlesschain/ide-bridge.html",
  "/chainlesschain/installation.html",
  "/chainlesschain/agent-platform-release.html",
  "/chainlesschain/goal-drafts-current.html",
  "/chainlesschain/governed-skill-evolution.html",
  "/chainlesschain/self-evolution-configuration.html",
  "/chainlesschain/session-core.html",
  "/design/",
  "/design/README.html",
  "/design/cli-runtime-current.html",
  "/design/system-design-main.html",
  "/design/system-design-full.html",
  "/design/modules/110-agent-platform-release-boundaries.html",
  "/design/modules/112-governed-skill-evolution-design.html",
];
const designPages = [
  "/",
  "/README.html",
  "/system-design-main.html",
  "/system-design-full.html",
  "/cli-runtime-current.html",
  "/modules/110-agent-platform-release-boundaries.html",
  "/modules/112-governed-skill-evolution-design.html",
  "/modules/m78-cli-agent-runtime.html",
  "/modules/m98-ide-bridge.html",
  "/modules/m106-agent-kernel.html",
  "/modules/m108-context-memory-kernel.html",
];

const [publicCommit] = process.argv.slice(2);
if (publicCommit) assert.match(publicCommit, /^[a-f0-9]{40}$/);

async function fetchPublic(host, pathname) {
  const url = new URL(pathname, `https://${host}`);
  url.searchParams.set("source", publicCommit.slice(0, 10));
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, url.href);
  return response.text();
}

async function checkPublicCommit(host) {
  if (!publicCommit) return;
  const manifest = JSON.parse(
    await fetchPublic(host, "/deployment-source.json"),
  );
  assert.equal(manifest.sourceHeadCommit, publicCommit, host);
}

for (const { site, host, pages, guide } of [
  {
    site: "docs-site",
    host: "docs.chainlesschain.com",
    pages: userPages,
    guide: currentRelease.userGuide,
  },
  {
    site: "docs-site-design",
    host: "design.chainlesschain.com",
    pages: designPages,
    guide: currentRelease.designGuide,
  },
]) {
  const dist = new URL(`../${site}/docs/.vitepress/dist/`, import.meta.url);
  await checkPublicCommit(host);

  for (const page of pages) {
    const file = `${page.slice(1)}${page.endsWith("/") ? "index.html" : ""}`;
    const html = await readFile(new URL(file, dist), "utf8");
    const current = html.match(/当前公开版本为 CLI .*?<\/p>/)?.[0];
    assert.ok(current, `${host}${page} is missing the current release summary`);
    for (const version of Object.values(currentRelease).filter(
      (value) => !value.startsWith("/"),
    )) {
      assert.ok(
        current.includes(version),
        `${host}${page} is missing ${version}`,
      );
    }
    assert.ok(
      html.includes(`href="${guide}.html"`),
      `${host}${page} is missing the current navigation link`,
    );
    if (publicCommit) {
      assert.ok(
        (await fetchPublic(host, page)) === html,
        `${host}${page} differs from the built page`,
      );
    }
  }
  const guidePage = `${guide}.html`;
  const guideHtml = await readFile(new URL(guidePage.slice(1), dist), "utf8");
  for (const marker of [
    currentRelease.cli,
    currentRelease.vscode,
    currentRelease.jetbrains,
    status.agentSdkVersion,
    `updateId=${status.jetBrainsUpdateId}`,
    "VERIFY01",
    "NOT_PAID_READY",
  ]) {
    assert.ok(
      guideHtml.includes(marker),
      `${host}${guidePage} is missing ${marker}`,
    );
  }
  if (publicCommit) {
    assert.equal(
      await fetchPublic(host, guidePage),
      guideHtml,
      `${host}${guidePage} differs from the built page`,
    );
  }
  console.log(`${host}: ${pages.length + 1} current release pages verified`);
}

const website = "www.chainlesschain.com";
await checkPublicCommit(website);
const websiteDist = new URL("../docs-website-v2/dist/", import.meta.url);
for (const locale of ["", "en/"]) {
  for (const page of ["", "cli/", "ide/", "desktop/", "mobile/", "web/"]) {
    const pathname = `/${locale}${page}`;
    const html = await readFile(
      new URL(`${locale}${page}index.html`, websiteDist),
      "utf8",
    );
    assert.ok(
      html.includes(currentRelease.cli),
      `${website}${pathname} is missing the current CLI version`,
    );
    if (page === "desktop/" || page === "mobile/") {
      const version =
        page === "desktop/" ? currentRelease.desktop : currentRelease.mobile;
      assert.ok(
        html.includes(`/releases/download/${version}/`),
        `${website}${pathname} has stale installers`,
      );
    }
    if (["", "cli/", "ide/"].includes(page)) {
      for (const marker of [
        currentRelease.vscode,
        currentRelease.jetbrains,
        status.agentSdkVersion,
        `updateId=${status.jetBrainsUpdateId}`,
        status.upgradeGuide,
        status.runtimeDesign,
      ]) {
        assert.ok(
          html.includes(marker),
          `${website}${pathname} is missing ${marker}`,
        );
      }
      assert.ok(
        html.includes(status.verify01Targeted.evidence),
        `${website}${pathname} is missing the targeted evidence`,
      );
    }
    if (page === "ide/") {
      const gateStatus = locale
        ? status.npmLatestGateStatus
        : status.npmLatestGateStatusZh;
      assert.ok(
        html.includes(gateStatus),
        `${website}${pathname} has a stale gate description`,
      );
    }
    if (publicCommit) {
      assert.ok(
        (await fetchPublic(website, pathname)) === html,
        `${website}${pathname} differs from the built page`,
      );
    }
  }
}
console.log(`${website}: 12 Chinese and English release pages verified`);
