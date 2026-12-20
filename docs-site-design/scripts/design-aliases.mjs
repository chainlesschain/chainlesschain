import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const docs = resolve(dirname(fileURLToPath(import.meta.url)), "../docs");
const map = JSON.parse(
  readFileSync(resolve(docs, "../../docs/design/_filename-map.json"), "utf8"),
);

// Old checkouts still have six root pages and modules 01–42 under their
// original names. Keep those URLs working even on a clean checkout.
const legacyRoot = new Set([
  "system-design-main.md",
  "system-design-full.md",
  "security-design.md",
  "data-sync-design.md",
  "ai-model-deploy.md",
  "implementation-summary.md",
]);
const aliases = new Map();
for (const section of ["root", "modules"]) {
  const prefix = section === "modules" ? "modules/" : "";
  for (const [name, value] of Object.entries(map[section])) {
    const target =
      typeof value === "string" ? value : value?.["docs-site-design"];
    if (!target || target === name || !/[^\x00-\x7f]/u.test(name)) continue;
    // DLP was the original module 24 before the 24/24b split.
    const legacy = prefix
      ? /^m(?:0[1-9]|1\d|2[0-3]|24b|2[5-9]|3\d|4[0-2])-/u.test(target)
      : legacyRoot.has(target);
    if (!legacy && !existsSync(join(docs, prefix + name))) continue;
    if (!/^[A-Za-z0-9_-]+\.md$/u.test(target) || /[\\/]/u.test(name))
      throw new Error("Invalid design alias: " + name);
    aliases.set(prefix + name, target.replace(/\.md$/u, ".html"));
  }
}

export const designAliases = {
  srcExclude: [...aliases.keys()],
  buildEnd({ outDir }) {
    for (const [source, target] of aliases) {
      const file = join(outDir, source.replace(/\.md$/u, ".html"));
      if (!existsSync(join(dirname(file), target)))
        throw new Error("Missing canonical design page: " + target);
      const href = "./" + target;
      writeFileSync(
        file,
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
          '<title>文档已迁移</title><meta name="robots" content="noindex">' +
          '<link rel="canonical" href="' +
          href +
          '">' +
          '<script>location.replace("' +
          href +
          '"+location.search+location.hash)</script>' +
          '<meta http-equiv="refresh" content="0;url=' +
          href +
          '">' +
          '</head><body><a href="' +
          href +
          '">打开新版文档</a></body></html>\n',
      );
    }
  },
};
