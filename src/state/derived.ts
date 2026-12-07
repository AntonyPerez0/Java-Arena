// Progress figures worked out from the saved state and the course index.
import { modules } from "../content";
import type { ModuleSummary, StepSummary } from "../content/types";
import type { State, StepProgress } from "./store";
import { nextStepIn } from "../lib/placement";

export function challengeDone(p: StepProgress | undefined, k: number): boolean {
  return !!p?.challenges[k]?.done;
}

export function moduleProgress(s: State, m: ModuleSummary) {
  const done = m.steps.filter((st) => s.steps[st.id]?.done).length;
  return { done, total: m.steps.length };
}

/** The step "Continue" links open (nextStepIn, src/lib/placement.ts), in this course. */
export function nextStep(s: State): { module: ModuleSummary; step: StepSummary } | null {
  return nextStepIn(modules, s);
}

export function stepsDone(s: State) {
  return modules.reduce((a, m) => a + m.steps.filter((st) => s.steps[st.id]?.done).length, 0);
}

export function challengesDone(s: State) {
  return modules.reduce((a, m) => a + m.steps.reduce((b, st) => b + [...Array(st.challenges).keys()].filter((k) => challengeDone(s.steps[st.id], k)).length, 0), 0);
}
