import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import proTrack from "./scripts/pro-track/vite-plugin.mjs";

// The engine's JavaScript glue can load its own files relative to import.meta.url when no loader
// is given. Vite would then copy every file next to it (18 MB of wasm and the JDK image) into
// /assets. The site always passes its own loader (engine files come from public/engine, cached),
// so these fallbacks are cut out of the bundle.
function skipEngineSelfLoading(): Plugin {
  const edits: [RegExp, [RegExp, string][]][] = [
    [/engine[\\/]dist[\\/]runner[\\/]runner\.js$/, [[/getCoreModule = \(name\) => fetchCompile\(new URL\(`\.\/\$\{name\}`, import\.meta\.url\)\);/, 'getCoreModule = (name) => { throw new Error("runner: missing core module " + name); };']]],
    [/engine[\\/]dist[\\/]runner[\\/]runner-host\.mjs$/, [[/new URL\(name, import\.meta\.url\)/, "new URL(name, self.location.href)"]]],
    [/engine[\\/]dist[\\/]compiler[\\/]javac-host\.mjs$/, [[/new URL\('\.\/javac\.wasm-runtime\.js', import\.meta\.url\)\.href/, "'./javac.wasm-runtime.js'"]]],
  ];
  return {
    name: "skip-engine-self-loading",
    enforce: "pre",
    transform(code, id) {
      const match = edits.find(([file]) => file.test(id));
      if (!match) return null;
      for (const [pattern, replacement] of match[1]) {
        if (!pattern.test(code)) throw new Error(`skip-engine-self-loading: ${id} changed; update vite.config.ts`);
        code = code.replace(pattern, replacement);
      }
      return code;
    },
  };
}

// A Content-Security-Policy in every built page: scripts, styles, images and requests come from this
// site only, so nothing a shared program draws, and no script added on the way (such as a CDN's
// analytics), can load from or send to anywhere else. A meta tag, because GitHub Pages sets no
// headers; the workers, which run the engine, aren't covered by a page's meta tag (the run worker takes
// the network and storage away from itself instead: src/engine/shut-off.ts). Not on the dev server, whose
// pages have scripts of its own. The inline script (the saved theme) is allowed by its hash.
// 'wasm-unsafe-eval' allows WebAssembly and not eval(): the compile worker hands the page compiled
// WebAssembly modules (src/engine/client.ts), which Firefox refuses to take in without it.
function contentSecurityPolicy(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
        const policy = [
          "default-src 'self'",
          ["script-src 'self' 'wasm-unsafe-eval'", ...inline].join(" "),
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self' data:",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join("; ");
        const charset = '<meta charset="UTF-8" />';
        if (!html.includes(charset)) throw new Error("content-security-policy: a page has lost its charset tag");
        return html.replace(charset, () => `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
      },
    },
  };
}

// Pages live at real paths so each can be indexed. CI sets BASE_PATH to /<repo>/ when
// publishing to a github.io project page.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  // Where "Report a problem" goes (src/lib/site.ts): REPORT_URL, for a copy hosted by someone else.
  define: { __REPORT_URL__: JSON.stringify(process.env.REPORT_URL || null) },
  plugins: [skipEngineSelfLoading(), react(), proTrack(import.meta.dirname), contentSecurityPolicy()],
  worker: { format: "es", plugins: () => [skipEngineSelfLoading()] },
  build: {
    target: "es2022",
    // The lesson page's chunk holds the code editor (CodeMirror), about 530 kB before compression.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        bench: resolve(import.meta.dirname, "bench/index.html"),
        harness: resolve(import.meta.dirname, "harness/index.html"),
      },
    },
  },
  server: { fs: { allow: ["."] } },
});
