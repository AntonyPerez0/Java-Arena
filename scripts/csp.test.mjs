// Tests of the Content-Security-Policy the build writes into every page (vite.config.ts): the Java
// engine's WebAssembly is allowed, and no eval or unlisted inline script is. Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadConfigFromFile } from "vite";

const { config } = await loadConfigFromFile({ command: "build", mode: "production" });
const plugin = config.plugins.flat().find((p) => p?.name === "content-security-policy");

for (const [name, file] of Object.entries(config.build.rolldownOptions.input)) {
  test(`${name} page: the policy allows WebAssembly, but not eval or inline scripts`, () => {
    const html = plugin.transformIndexHtml.handler(readFileSync(file, "utf8"));
    const policies = [...html.matchAll(/http-equiv="Content-Security-Policy" content="([^"]*)"/g)].map((m) => m[1]);
    assert.equal(policies.length, 1);
    const directives = new Map(policies[0].split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));
    const scripts = directives.get("script-src");
    assert.ok(scripts.includes("'wasm-unsafe-eval'"), policies[0]);
    // Everything else script-src lists is this site or the hash of an inline script.
    assert.deepEqual(scripts.filter((s) => !/^'(self|wasm-unsafe-eval|sha256-[\w+/]+=*)'$/.test(s)), []);
    assert.ok(!policies[0].includes("'unsafe-eval'"), policies[0]);
    // Styles have always allowed 'unsafe-inline'; nothing else may.
    assert.deepEqual([...directives].filter(([, sources]) => sources.includes("'unsafe-inline'")).map(([d]) => d), ["style-src"]);
  });
}
