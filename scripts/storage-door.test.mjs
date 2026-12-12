// A rule: one value in the browser's localStorage is read and written through src/lib/storage.ts, which
// holds the try/catch for private mode and a full or blocked store and the key the app and the engine
// test page share. A file that calls localStorage itself brings back its own copy of both (four files
// had: TaskCard, Workbench, Playground and the bench page, with the mobile-data key written out twice).
// src/state/store.ts is the one other file: it saves and merges the whole progress in one step.
// Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED = new Set(["src/lib/storage.ts", "src/state/store.ts"]);

function* sources(dir) {
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) yield* sources(file);
    else if (/\.tsx?$/.test(name)) yield file;
  }
}

test("only src/lib/storage.ts and the progress store touch localStorage", () => {
  const found = [];
  for (const file of sources(path.join(root, "src"))) {
    const rel = path.relative(root, file).split(path.sep).join("/");
    if (ALLOWED.has(rel)) continue;
    readFileSync(file, "utf8").split("\n").forEach((line, i) => {
      if (/\blocalStorage\b/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)) found.push(`${rel}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(
    found,
    [],
    "Use readStored / writeStored / removeStored from src/lib/storage.ts instead of localStorage (they already catch private mode and a full store), " +
      "and import a shared key from there instead of writing it out again.\n" + found.join("\n"),
  );
});
