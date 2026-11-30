// The typing ramp check of the content build (scripts/build-content.mjs): how much a challenge at
// the start of the course asks the learner to type. A beginner who has to type a whole program
// before knowing its parts spends the challenge on the frame, not on the step's idea, so the first
// modules grow the amount of typing slowly, and a program from an empty editor comes only where a
// module has practiced each of its parts: as the module's last challenge.

/** Modules 1 to FIRST_MODULES: the most new lines challenges 1, 2 and 3 of a step may ask for. */
export const FIRST_MODULES = 3;
export const FIRST_LIMITS = [3, 4, 6];
/** In those modules, the most lines a program written from an empty editor may have. */
export const FIRST_WHOLE_PROGRAM = 12;
/** Part 1: the most new lines the first challenge of a step may ask for. */
export const PART_ONE_FIRST = 5;
/** Up to this part, only a module's last challenge may start from an empty editor. */
export const EMPTY_EDITOR_PARTS = 2;

/** A program's lines of code: trimmed, without empty lines and lines that are only a comment. */
export function codeLines(source) {
  return String(source ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("//"));
}

/**
 * How many lines of the model solution aren't in the starter code: the lines the learner types or
 * changes (a line that is in both any number of times counts for the difference). A fill-in asks
 * for words, not lines, and a predict challenge for no code at all: both count as 0.
 */
export function newLines(challenge) {
  if (challenge.kind !== "code") return 0;
  const given = new Map();
  for (const l of codeLines(challenge.seed)) given.set(l, (given.get(l) ?? 0) + 1);
  let count = 0;
  for (const l of codeLines(challenge.solution)) {
    const left = given.get(l) ?? 0;
    if (left) given.set(l, left - 1);
    else count++;
  }
  return count;
}

/** Whether the learner writes the whole program: the starter code has no code, only comments. */
export function fromScratch(challenge) {
  return challenge.kind === "code" && codeLines(challenge.seed).length === 0;
}

/**
 * The problems of a module's challenges with the ramp, as error messages, or []. `module` has the
 * module's number and its part of the course (null for an extra module); `steps` are its steps as
 * the build made them, each with its own challenge and two more under `more`.
 */
export function rampProblems(file, module, steps) {
  const problems = [];
  const part = module.part ?? Infinity;
  steps.forEach((step, i) => {
    const challenges = [step, ...(step.more ?? [])];
    challenges.forEach((c, k) => {
      const where = `${file} step ${i + 1} (${step.title}) challenge ${k + 1}`;
      const last = i === steps.length - 1 && k === challenges.length - 1;
      const lines = newLines(c);
      if (fromScratch(c)) {
        if (part <= EMPTY_EDITOR_PARTS && !last)
          problems.push(`${where}: starts from an empty editor, and in parts 1 and ${EMPTY_EDITOR_PARTS} only the last challenge of a module does: give the class and the main method in the starter code`);
        else if (module.number <= FIRST_MODULES && lines > FIRST_WHOLE_PROGRAM)
          problems.push(`${where}: a whole program of ${lines} lines, and in modules 1 to ${FIRST_MODULES} one written from an empty editor has ${FIRST_WHOLE_PROGRAM} at most`);
        return;
      }
      const limit = module.number <= FIRST_MODULES ? FIRST_LIMITS[k] : part === 1 && k === 0 ? PART_ONE_FIRST : null;
      if (limit != null && lines > limit) {
        const rule = module.number <= FIRST_MODULES ? `in modules 1 to ${FIRST_MODULES} challenge ${k + 1} of a step asks for ${limit} at most` : `in part 1 the first challenge of a step asks for ${limit} at most`;
        problems.push(`${where}: asks for ${lines} new lines, and ${rule}: give more of the program in the starter code, or make it a fill-in`);
      }
    });
  });
  return problems;
}
