// Exercise the real startup gap without modifying any production module.
export async function resolve(specifier, context, nextResolve) {
  const result = await nextResolve(specifier, context);
  if (
    context.parentURL?.endsWith("/repl/agent-repl.js") &&
    result.url.endsWith("/lib/version-skew.js")
  ) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return result;
}

export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (url.endsWith("/cli-reliability-soak.mjs?repl-ready-regression")) {
    const source =
      typeof result.source === "string"
        ? result.source
        : Buffer.from(result.source).toString("utf8");
    // Reuse the unchanged loopback server, ConPTY settings, four-step driver
    // and 120-second failure boundary rather than copying their behavior.
    return {
      ...result,
      source: `${source}\nexport { startFakeOllama, fullscreenTerminalProbe };\n`,
    };
  }
  return result;
}
