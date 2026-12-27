// Tests of the terms being accepted before code first runs: the saved answer (src/lib/agreement.ts),
// that nothing but this browser gets it, and that every function that runs a program
// (src/engine/client.ts, src/grader/grade.ts) refuses, before a worker is even started, while it is
// missing. The dialog itself (src/lib/may-run.ts) is tested in a browser (scripts/e2e.mjs, "The
// question before code first runs"). Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { AGREED } from "./agreed.mjs";
import { AGREEMENT_KEY, TERMS_VERSION, readAgreement } from "../src/lib/agreement.ts";
import { termsHtml } from "../src/lib/terms.ts";
import { fileText, makeTransfer, encodeTransfer, decodeTransfer } from "../src/lib/transfer.ts";

const root = new URL("..", import.meta.url).pathname;

// ------------------------------------------------------------------ the browser's storage, a stand-in
const saved = new Map();
/** "ok"; "blocked": every call throws; "full": what is there can be read, but nothing can be saved. */
let storage = "ok";
const refuse = () => {
  throw new Error("storage refused");
};
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k) => (storage === "blocked" ? refuse() : (saved.get(k) ?? null)),
    setItem: (k, v) => (storage === "ok" ? void saved.set(k, String(v)) : refuse()),
    removeItem: (k) => (storage === "blocked" ? refuse() : void saved.delete(k)),
  },
});
let pages = 0;
/** A page load: the module run from the start, so only what the browser kept is left. */
const openPage = () => import(`../src/lib/agreement.ts?page=${++pages}`);
function fresh(state = "ok") {
  saved.clear();
  storage = state;
}

test("accepting saves the version of the terms and the date, and a reload or another tab doesn't ask again", async () => {
  fresh();
  const page = await openPage();
  const tab = await openPage();
  assert.equal(page.hasAgreed(), false);
  page.saveAgreement(new Date("2026-12-27T10:11:12Z"));
  assert.deepEqual([...saved], [[AGREEMENT_KEY, JSON.stringify({ version: TERMS_VERSION, date: "2026-12-27T10:11:12.000Z" })]]);
  assert.ok(page.hasAgreed() && tab.hasAgreed() && (await openPage()).hasAgreed());
  // Cleared in the browser's settings: the open page asks again too.
  saved.clear();
  assert.equal(page.hasAgreed(), false);
});

test("an answer to an earlier version of the terms, or a damaged one, asks again", () => {
  const answer = (over) => JSON.stringify({ version: TERMS_VERSION, date: "2026-12-27T10:11:12.000Z", ...over });
  assert.equal(readAgreement(answer({})).version, TERMS_VERSION);
  // A tab that still runs an older copy of the site takes an answer to newer terms.
  assert.equal(readAgreement(answer({ version: TERMS_VERSION + 1 })).version, TERMS_VERSION + 1);
  assert.equal(readAgreement(answer({ version: TERMS_VERSION - 1 })), null);
  for (const raw of [null, "", "null", "true", "1", "[]", "{}", "{not json", '"yes"', answer({ version: "1" }), answer({ version: 1.5 }), answer({ version: null }), answer({ date: undefined }), answer({ date: 5 }), answer({ date: "soon" })]) assert.equal(readAgreement(raw), null, String(raw));
});

test("raising TERMS_VERSION asks everyone again", async () => {
  const source = readFileSync(join(root, "src/lib/agreement.ts"), "utf8");
  const raised = source.replace(`export const TERMS_VERSION = ${TERMS_VERSION};`, `export const TERMS_VERSION = ${TERMS_VERSION + 1};`);
  assert.notEqual(raised, source);
  const out = await build({ stdin: { contents: raised, loader: "ts", resolveDir: join(root, "src/lib") }, bundle: true, format: "esm", write: false });
  const next = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString("base64")}`);
  fresh();
  (await openPage()).saveAgreement();
  assert.equal(next.hasAgreed(), false);
  next.saveAgreement();
  assert.ok(next.hasAgreed());
  assert.equal(JSON.parse(saved.get(AGREEMENT_KEY)).version, TERMS_VERSION + 1);
});

test("with storage blocked or full the answer holds until the page closes", async () => {
  for (const state of ["blocked", "full"]) {
    fresh(state);
    const page = await openPage();
    assert.equal(page.hasAgreed(), false, state);
    page.saveAgreement();
    assert.equal(page.hasAgreed(), true, state);
    assert.equal(saved.size, 0, state);
    assert.equal((await openPage()).hasAgreed(), false, `${state}: the next page load asks again`);
  }
  fresh();
});

test("the answer is not in a transfer link, a progress file or a report, and deleting the progress keeps it", async () => {
  fresh();
  saved.set(...AGREED);
  globalThis.window = new EventTarget();
  const store = await import("../src/state/store.ts?agreement");
  store.patchChallenge("printing-first-program", 0, { attempts: 1, code: "class A {}" });
  const transfer = makeTransfer(store.getState(), null, true, 1_760_000_000_000);
  const carried = [JSON.stringify(store.getState()), JSON.stringify(transfer), fileText(transfer), JSON.stringify(await decodeTransfer("#" + (await encodeTransfer(transfer))))];
  for (const text of carried) assert.ok(text.includes("printing-first-program") && !/agree/i.test(text) && !text.includes(JSON.parse(AGREED[1]).date), text);
  store.resetProgress();
  assert.equal(saved.get(AGREED[0]), AGREED[1]);
  // No other file of the site reads or names it (the reports are made in src/lib/site.ts).
  const naming = readdirSync(join(root, "src"), { recursive: true }).filter((f) => /\.tsx?$/.test(f) && /AGREEMENT_KEY|java-arena-agreement/.test(readFileSync(join(root, "src", f), "utf8")));
  assert.deepEqual(naming, [join("lib", "agreement.ts")]);
});

// ------------------------------------------------------------------ the functions that run a program
const PROGRAM = 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("hi");\n    }\n}\n';
const EXERCISE = { id: "x", task: "", seed: PROGRAM, solution: PROGRAM, tests: [{ name: "one", expect: "hi\n" }] };
const RUNNERS = {
  runClasses: (m) => m.runClasses([], "Main", [{}]),
  compileAndRun: (m) => m.compileAndRun([{ path: "Main.java", text: PROGRAM }], [{}]),
  grade: (m) => m.grade(EXERCISE, PROGRAM),
  "grade (JUnit)": (m) => m.grade({ ...EXERCISE, tests: [{ name: "one", junit: "MainTest" }] }, PROGRAM),
  runOnly: (m) => m.runOnly(PROGRAM, ""),
  rerun: (m) => m.rerun({ classes: [], libraries: [], sources: [], stdin: "" }, []),
};

test("every function that runs a program refuses with RunDeclined, and starts no worker, until the terms are accepted", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "agreement-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const contents = 'export * from "./src/engine/client"; export * from "./src/grader/grade"; export { RunDeclined } from "./src/lib/may-run";';
  const out = await build({ stdin: { contents, loader: "ts", resolveDir: root }, bundle: true, format: "esm", write: false, define: { "import.meta.env": '{"BASE_URL":"/"}' }, logLevel: "silent" });
  const file = join(dir, "engine.mjs");
  writeFileSync(file, out.outputFiles[0].text);
  const m = await import(pathToFileURL(file).href);
  globalThis.location = { origin: "http://localhost" };
  // A worker that says the engine is broken as soon as it is asked for anything: enough to see that it was asked.
  let asked = [];
  globalThis.Worker = class {
    postMessage(msg) {
      asked.push(msg.type);
      queueMicrotask(() => this.onmessage?.({ data: { type: "error", message: "a stand-in" } }));
    }
    terminate() {}
  };
  const validate = WebAssembly.validate;
  WebAssembly.validate = () => true;
  t.after(() => (WebAssembly.validate = validate));
  for (const [name, run] of Object.entries(RUNNERS)) {
    fresh();
    asked = [];
    await assert.rejects(run(m), m.RunDeclined, name);
    assert.deepEqual(asked, [], `${name}: a worker was started`);
    // Accepted: the same call goes on to the engine.
    saved.set(...AGREED);
    await run(m).catch((e) => assert.ok(!(e instanceof m.RunDeclined), name));
    assert.ok(asked.length > 0, `${name}: never reached the engine`);
  }
  // A program is sent to a run worker in one place, which only runClasses calls: a new way to run code passes the question too.
  const client = readFileSync(join(root, "src/engine/client.ts"), "utf8");
  assert.equal(client.match(/type: "run"/g).length, 1);
  assert.equal(client.match(/\brunBatch\(/g).length, 2, "runBatch: its definition and runClasses");
  const workers = readdirSync(join(root, "src"), { recursive: true }).filter((f) => /\.tsx?$/.test(f) && readFileSync(join(root, "src", f), "utf8").includes("run.worker.ts\""));
  assert.deepEqual(workers, [join("engine", "client.ts")]);
});

test("the terms page says the site asks before the first run and what it saves", () => {
  const html = termsHtml({ base: "/", report: "https://github.com/x/y/issues/new", reportOnGitHub: true, contact: null, repo: "https://github.com/x/y" });
  assert.ok(html.includes("By using it you agree to these terms. Before your first run of code here, the site also asks you to accept them. If you don't agree with them, please don't use the site."));
  assert.ok(html.slice(html.indexOf('id="privacy"')).includes("whether you accepted the terms, and when"));
});
