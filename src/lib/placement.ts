// The placement quiz's result and what the saved progress says about it: where the learner starts
// and which modules are skipped. Pure functions of their arguments (the course's modules are passed
// in), so the unit tests run without the built course.
import type { State } from "../state/store";

/** Where to start (null: past every written module) and which modules are skipped. */
export function placementResult<M extends { id: string }>(modules: M[], questions: { module: string }[], answers: { ok: boolean }[]): { start: M | null; skip: string[] } {
  const order = modules.map((m) => m.id);
  const firstWrong = answers.findIndex((a) => !a.ok);
  const at = firstWrong >= 0 ? order.indexOf(questions[firstWrong].module) : order.indexOf(questions[questions.length - 1].module) + 1;
  return { start: modules[at] ?? null, skip: order.slice(0, at) };
}

/**
 * The progress with a quiz's result in it. The quiz saves it as soon as its last question is
 * answered, so the result is there after a reload. It replaces an earlier quiz's skips: the latest
 * quiz says where to start.
 */
export function withPlacement(s: State, skip: string[], now: number): State {
  return { ...s, placed: skip, placedAt: now };
}

/**
 * What the saved progress says about the placement quiz: the modules it skips and the module the
 * learner starts at, the first one that isn't skipped (null: every module is). Null when it skips
 * none, which is also what a quiz whose first question was missed leaves.
 */
export function savedPlacement<M extends { id: string }>(modules: M[], placed: string[]): { start: M | null; skipped: M[] } | null {
  const skipped = modules.filter((m) => placed.includes(m.id));
  if (!skipped.length) return null;
  return { start: modules.find((m) => !placed.includes(m.id)) ?? null, skipped };
}

/**
 * The first step (in course order) that isn't done, for "Continue" links. Modules the placement quiz
 * said the learner knows are passed over, unless every other step is done.
 */
export function nextStepIn<S extends { id: string }, M extends { id: string; steps: S[] }>(modules: M[], s: Pick<State, "steps" | "placed">): { module: M; step: S } | null {
  for (const skip of [true, false])
    for (const m of modules) {
      if (skip && s.placed.includes(m.id)) continue;
      for (const step of m.steps) if (!s.steps[step.id]?.done) return { module: m, step };
    }
  return null;
}
