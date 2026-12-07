// Tests of the placement quiz's result (src/lib/placement.ts) and of how the progress store keeps it
// (src/state/store.ts): the first miss sets the start, the result is saved when the quiz ends and is
// still there after a reload, with the earlier modules skipped and "Continue" at the placed module,
// a later quiz replaces it, and another open tab's older progress doesn't take it away. The course
// is a small made-up one and the browser's storage a stand-in, so no build output and no browser
// are needed. Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { nextStepIn, placementResult, savedPlacement, withPlacement } from "../src/lib/placement.ts";

const KEY = "java-arena-v1";
const T = Date.UTC(2026, 11, 5, 12);

const step = (id) => ({ id, slug: id, title: id });
const mod = (id, number, steps) => ({ id, number, title: `Title ${id}`, steps: steps.map(step) });
const modules = [mod("printing", 1, ["p1", "p2"]), mod("lists", 2, ["l1"]), mod("list-methods", 3, ["m1", "m2"]), mod("arrays", 4, ["a1"])];
const questions = modules.map((m, i) => ({ id: `placement-${i + 1}`, module: m.id }));
/** The answers of a quiz whose first `right` questions were answered right and the rest missed. */
const answers = (right) => questions.map((_, i) => ({ ok: i < right, given: "" }));

// ------------------------------------------------------------------ the browser, as far as the store uses it
/** localStorage: what one browser keeps, shared by its tabs and still there after a reload. */
const saved = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: (k) => (saved.has(k) ? saved.get(k) : null), setItem: (k, v) => void saved.set(k, String(v)), removeItem: (k) => void saved.delete(k) },
});
const stored = () => JSON.parse(saved.get(KEY) ?? "null");

let pages = 0;
const windows = new WeakMap();
/**
 * A page load: the store module run from the start, so its state is read from localStorage again.
 * Each page has a window of its own, where the store listens for "pagehide".
 */
async function openPage() {
  const window = new EventTarget();
  globalThis.window = window;
  const store = await import(`../src/state/store.ts?page=${++pages}`);
  windows.set(store, window);
  return store;
}
/** The page goes (it is closed, reloaded or left): the store saves at once what it hasn't saved yet. */
const leave = (store) => windows.get(store).dispatchEvent(new Event("pagehide"));
/** A reload: the open page goes and a new one loads. */
function reload(store) {
  leave(store);
  return openPage();
}
/** The quiz's last question answered, as src/pages/Placement.tsx does it. */
const finishQuiz = (store, right, now = T) => store.update((s) => withPlacement(s, placementResult(modules, questions, answers(right)).skip, now));

test("the first question missed sets the start, and the modules before it are the ones skipped", () => {
  const r = placementResult(modules, questions, answers(2));
  assert.equal(r.start.id, "list-methods");
  assert.deepEqual(r.skip, ["printing", "lists"]);
  // A right answer after the first miss doesn't count.
  const later = [{ ok: true }, { ok: false }, { ok: true }, { ok: true }];
  assert.deepEqual(placementResult(modules, questions, later), { start: modules[1], skip: ["printing"] });
  // The first question missed: start at module 1, nothing skipped.
  assert.deepEqual(placementResult(modules, questions, answers(0)), { start: modules[0], skip: [] });
  // Every question right: past every module.
  assert.deepEqual(placementResult(modules, questions, answers(4)), { start: null, skip: ["printing", "lists", "list-methods", "arrays"] });
});

test("the saved progress says where the learner starts and what is skipped", () => {
  assert.equal(savedPlacement(modules, []), null);
  const p = savedPlacement(modules, ["printing", "lists"]);
  assert.equal(p.start.id, "list-methods");
  assert.deepEqual(p.skipped.map((m) => m.id), ["printing", "lists"]);
  assert.deepEqual(savedPlacement(modules, modules.map((m) => m.id)).start, null);
  // A module that is no longer in the course doesn't count.
  assert.equal(savedPlacement(modules, ["gone"]), null);
});

test("Continue passes over the skipped modules, and comes back to them when everything else is done", () => {
  const done = { done: true, challenges: {} };
  const s = { steps: {}, placed: ["printing", "lists"] };
  assert.deepEqual(nextStepIn(modules, s), { module: modules[2], step: modules[2].steps[0] });
  assert.equal(nextStepIn(modules, { ...s, steps: { m1: done } }).step.id, "m2");
  assert.equal(nextStepIn(modules, { ...s, steps: { m1: done, m2: done, a1: done } }).step.id, "p1");
  assert.equal(nextStepIn(modules, { steps: {}, placed: [] }).step.id, "p1");
  const all = Object.fromEntries(modules.flatMap((m) => m.steps.map((st) => [st.id, done])));
  assert.equal(nextStepIn(modules, { steps: all, placed: [] }), null);
});

test("issue #36: a placement is still there after a reload, with the earlier modules skipped and Continue at the placed module", async () => {
  saved.clear();
  const first = await openPage();
  assert.deepEqual(first.getState().placed, [], "a new learner has no placement");
  assert.equal(savedPlacement(modules, first.getState().placed), null);

  // The quiz ends with the first two modules right and the third missed. Nothing else is pressed.
  finishQuiz(first, 2);
  const second = await reload(first);

  assert.deepEqual(stored().placed, ["printing", "lists"], "the placement is in localStorage");
  assert.equal(stored().placedAt, T);
  const s = second.getState();
  assert.deepEqual(s.placed, ["printing", "lists"], "the reloaded page reads it back");
  const p = savedPlacement(modules, s.placed);
  assert.equal(p.start.id, "list-methods", "the learner starts at the placed module");
  assert.deepEqual(p.skipped.map((m) => m.id), ["printing", "lists"], "the modules before it are skipped");
  assert.equal(nextStepIn(modules, s).module.id, "list-methods", "Continue opens the placed module");

  // And after one more reload, with nothing changed in between.
  const third = await reload(second);
  assert.deepEqual(third.getState().placed, ["printing", "lists"]);
});

test("a placement is saved shortly after the quiz ends, also when the page stays open", async () => {
  saved.clear();
  const store = await openPage();
  finishQuiz(store, 3);
  assert.equal(stored(), null, "the store saves a moment after a change");
  await new Promise((r) => setTimeout(r, 400));
  assert.deepEqual(stored().placed, ["printing", "lists", "list-methods"]);
});

test("a later quiz replaces the placement, and taking the skips back lasts over a reload too", async () => {
  saved.clear();
  let store = await openPage();
  finishQuiz(store, 3, T);
  store = await reload(store);
  // Taken again with a lower result: the start moves back, as the result page says.
  finishQuiz(store, 1, T + 1000);
  store = await reload(store);
  assert.deepEqual(store.getState().placed, ["printing"]);
  assert.equal(savedPlacement(modules, store.getState().placed).start.id, "lists");
  // "Stop skipping them".
  store.update((s) => withPlacement(s, [], T + 2000));
  store = await reload(store);
  assert.deepEqual(store.getState().placed, []);
  assert.equal(savedPlacement(modules, store.getState().placed), null);
  assert.equal(nextStepIn(modules, store.getState()).module.id, "printing");
});

test("another tab that was open before the quiz doesn't take the placement away when it saves", async () => {
  saved.clear();
  const other = await openPage();
  const quiz = await openPage();
  finishQuiz(quiz, 2);
  leave(quiz);
  // The other tab, which loaded before the placement, saves a step of its own.
  other.patchStep("p1", { done: true, doneAt: T + 5000 });
  leave(other);
  assert.deepEqual(stored().placed, ["printing", "lists"], "the placement is still saved");
  assert.equal(stored().steps.p1.done, true, "and so is the other tab's step");
  assert.deepEqual(other.getState().placed, ["printing", "lists"], "the other tab has taken it in");
  const again = await reload(other);
  assert.deepEqual(again.getState().placed, ["printing", "lists"]);
});
