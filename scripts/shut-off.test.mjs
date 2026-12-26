// Tests of what the run worker takes away before a program runs (src/engine/shut-off.ts). That the
// engine still works without it is tested in a browser (scripts/e2e.mjs). Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHUT_OFF, shutOff } from "../src/engine/shut-off.ts";

/** A worker's global scope as browsers build it: classes on the scope itself, fetch, caches and navigator on its prototypes. */
function fakeScope() {
  class WorkerGlobalScope {
    fetch() {}
    importScripts() {}
    get caches() {
      return {};
    }
    get indexedDB() {
      return {};
    }
    get navigator() {
      return {};
    }
  }
  class DedicatedWorkerGlobalScope extends WorkerGlobalScope {
    postMessage() {}
    webkitRequestFileSystem() {}
  }
  const scope = new DedicatedWorkerGlobalScope();
  for (const name of ["Worker", "WebSocket", "XMLHttpRequest", "EventSource", "BroadcastChannel", "TextDecoder"]) Object.defineProperty(scope, name, { value: class {}, writable: true, configurable: true });
  return scope;
}

test("the network, storage and worker APIs are gone from the scope and its prototypes; the rest stays", () => {
  const scope = fakeScope();
  assert.ok("fetch" in scope && "caches" in scope && "Worker" in scope);
  shutOff(scope);
  assert.deepEqual(SHUT_OFF.filter((name) => name in scope), []);
  assert.ok("postMessage" in scope && "TextDecoder" in scope);
});

test("a property that can't be removed doesn't stop the others from going, or the run", () => {
  const scope = fakeScope();
  Object.defineProperty(scope, "fetch", { value: () => {}, configurable: false });
  shutOff(scope);
  assert.deepEqual(SHUT_OFF.filter((name) => name in scope), ["fetch"]);
});

test("the run worker shuts them off once everything is loaded and before the first program runs", () => {
  const source = readFileSync(new URL("../src/engine/run.worker.ts", import.meta.url), "utf8");
  const at = source.indexOf("shutOff(self)");
  assert.ok(at > source.indexOf("await library("), "after the libraries are loaded");
  assert.ok(at > 0 && at < source.indexOf("runner.run("), "before a program runs");
});
