// Run from the repository root after building all three websites.
// The root lockfile provides htmlparser2. External sites are inventoried only.
import { Parser } from "htmlparser2";
import fs from "node:fs";
import path from "node:path";
const groups = {
  "www.chainlesschain.com": "docs-website-v2/dist",
  "docs.chainlesschain.com": "docs-site/docs/.vitepress/dist",
  "design.chainlesschain.com": "docs-site-design/docs/.vitepress/dist",
};
const report = {};
const roots = new Map(),
  out = [],
  ids = new Map(),
  bad = new Map(),
  ext = new Set();
const note = (reason, to, from) => {
  const k = reason + "|" + to;
  if (!bad.has(k)) bad.set(k, new Set());
  bad.get(k).add(from);
};
for (const [host, dir] of Object.entries(groups)) {
  const all = fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map(
      (f) =>
        "/" +
        path
          .relative(dir, path.join(f.parentPath, f.name))
          .split(path.sep)
          .join("/"),
    );
  const files = new Set(all);
  roots.set(host, files);
  const meta = (report[host] = {
    files: files.size,
    pages: 0,
    empty: 0,
    internal: 0,
    fragments: 0,
    images: 0,
    offsite: 0,
    other: 0,
    redirects: 0,
  });
  for (const p of files) {
    if (!p.endsWith(".html")) continue;
    meta.pages++;
    const src = host + p,
      anchors = new Set();
    ids.set(src, anchors);
    const body = fs.readFileSync(dir + p, "utf8");
    if (!body.trim()) meta.empty++;
    if (body.includes("location.replace(") && body.includes("noindex"))
      meta.redirects++;
    new Parser({
      onopentag(tag, attrs) {
        if (attrs.id) anchors.add(attrs.id);
        if (tag === "a" && attrs.name) anchors.add(attrs.name);
        const href =
          tag === "a"
            ? attrs.href
            : ["img", "source", "video", "script"].includes(tag)
              ? attrs.src
              : tag === "link" &&
                  ["stylesheet", "modulepreload", "icon"].includes(attrs.rel)
                ? attrs.href
                : null;
        if (
          !href ||
          /^(?:data:|mailto:|tel:|javascript:|blob:|vscode:)/i.test(href)
        )
          return;
        try {
          const url = new URL(
            href,
            "https://" + host + encodeURI(p.replace(/\/index.html$/u, "/")),
          );
          if (!groups[url.host]) {
            if (/^https?:$/.test(url.protocol)) {
              ext.add(url.origin + url.pathname);
              meta.offsite++;
            } else meta.other++;
            return;
          }
          const to = decodeURIComponent(url.pathname);
          // Analytics is served by the production reverse proxy, outside dist.
          if (
            tag === "script" &&
            url.host === "www.chainlesschain.com" &&
            to === "/u/script.js"
          ) {
            meta.other++;
            return;
          }
          if (tag === "img") meta.images++;
          meta.internal++;
          if (url.hash.length > 1) meta.fragments++;
          out.push([
            src,
            url.host,
            to,
            decodeURIComponent(url.hash.slice(1)),
            tag,
          ]);
        } catch {
          note("malformed", href, src);
        }
      },
    }).end(body);
  }
}
for (let [src, host, to, fragment, tag] of out) {
  const files = roots.get(host);
  const possible = [to];
  if (to.endsWith("/") || !path.posix.extname(to))
    possible.push(to.replace(/\/$/, "") + "/index.html");
  if (!to.endsWith("/") && host !== "www.chainlesschain.com")
    possible.push(to + ".html");
  const page = possible.find((candidate) => files.has(candidate));
  if (!page) note("missing-" + tag, host + to, src);
  else if (
    fragment &&
    ids.has(host + page) &&
    !ids.get(host + page).has(fragment) &&
    !fragment.startsWith(":~:text=")
  )
    note("anchor", host + page + "#" + fragment, src);
}
const missing = Array.from(bad, ([k, v]) => ({
  key: k,
  count: v.size,
  first: [...v][0],
  pages: [...v],
})).sort((a, b) => b.count - a.count);
console.log(
  JSON.stringify({ report, externalUnique: ext.size, missing }, null, 2),
);
if (missing.length || Object.values(report).some((r) => !r.pages || r.empty))
  process.exitCode = 1;
