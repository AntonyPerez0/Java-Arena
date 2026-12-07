// The note under a failed test whose output has the right text and the wrong spacing (see grade in
// ./grade.ts): every character that isn't a space, a tab or a line break is the expected one, in
// order. The results list shows the two outputs side by side, where a missing space is easy to
// overlook, so the note says which line differs, what it should be and what is wrong in it.
// Kept apart from grade.ts, which loads the Java engine's client, so the unit tests import it as it is.

const bare = (s: string) => s.replace(/\s+/g, "");
const lines = (n: number) => `${n} ${n === 1 ? "line" : "lines"}`;

/** What is wrong with the spaces of a line that has the expected line's text: the first place where the two differ. */
function spaceDifference(want: string, have: string): string {
  let k = 0;
  while (k < want.length && want[k] === have[k]) k++;
  const run = (s: string) => /^[ \t]*/.exec(s.slice(k))![0];
  const missing = run(want);
  const extra = run(have);
  const word = want.slice(0, k).trimEnd().split(/\s+/).pop() ?? "";
  const where = word ? `after "${word.length > 24 ? `…${word.slice(-20)}` : word}"` : "at the start of the line";
  if (!/\t/.test(missing + extra)) {
    if (missing && !extra) return missing.length === 1 ? `a space is missing ${where}` : `${missing.length} spaces are missing ${where}`;
    if (extra && !missing) return extra.length === 1 ? `there is an extra space ${where}` : `there are ${extra.length} extra spaces ${where}`;
  }
  return `the spacing differs ${where}`;
}

/**
 * The note for an output that differs from the expected one only in its spaces, tabs and line
 * breaks, or undefined when the text itself differs (or nothing does). Both are compared as the
 * grader compares them (normalizeOutput). For a hidden test the note doesn't quote the expected output.
 */
export function spacingNote(expected: string, got: string, hidden = false): string | undefined {
  if (expected === got || !bare(expected) || bare(expected) !== bare(got)) return undefined;
  const want = expected.split("\n");
  const have = got.split("\n");
  // The lines end in the same places: the spaces inside a line differ.
  if (want.length === have.length && want.every((w, i) => bare(w) === bare(have[i]))) {
    const i = want.findIndex((w, k) => w !== have[k]);
    if (hidden) return `The text is right, but the spacing isn't: line ${i + 1} has its spaces in other places than expected. Java prints only the spaces that are in the text itself.`;
    return `The text is right, but the spacing isn't. Line ${i + 1} should be "${want[i]}", and your program printed "${have[i]}": ${spaceDifference(want[i], have[i])}. Java prints only the spaces that are in the text itself.`;
  }
  // The same text, split into lines differently.
  const start = "The text is right, but the line breaks aren't";
  if (hidden) return `${start}: the output is split into lines differently than expected.`;
  const empty = (list: string[]) => list.filter((l) => l === "").length;
  const counted = (list: string[]) => `${lines(list.length)}${empty(list) ? ` (${empty(list)} of them empty)` : ""}`;
  if (want.length !== have.length) return `${start}: the expected output has ${counted(want)}, and your program printed ${counted(have)}. Check where each line ends.`;
  const i = want.findIndex((w, k) => bare(w) !== bare(have[k]));
  return `${start}. Line ${i + 1} should be "${want[i]}", and your program printed "${have[i]}". Check where each line ends.`;
}
