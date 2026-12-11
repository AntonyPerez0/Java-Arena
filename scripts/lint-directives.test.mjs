// A rule, not a test of a feature: this repository does not run ESLint (the checks are `tsc --noEmit`,
// the unit tests and the build's own checks), so an `eslint-disable` comment suppresses nothing. It only
// claims that a linter vouched for the line below it. Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SELF = path.relative(root, fileURLToPath(import.meta.url));
const DIRECTIVE = /eslint-(?:disable|enable)/;

function* sources(dir) {
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) yield* sources(file);
    else if (/\.(?:[cm]?[jt]sx?)$/.test(name)) yield file;
  }
}

test("no eslint-disable comments: ESLint is not part of this repository", () => {
  const found = [];
  for (const top of ["src", "scripts"]) {
    for (const file of sources(path.join(root, top))) {
      const rel = path.relative(root, file);
      if (rel === SELF) continue;
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        if (DIRECTIVE.test(line)) found.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
    }
  }
  assert.deepEqual(
    found,
    [],
    "These comments switch off a linter that never runs. Delete the directive; if the line needs an explanation, write one in plain words. " +
      "(If ESLint is added to the project, delete this test with it.)\n" + found.join("\n"),
  );
});
