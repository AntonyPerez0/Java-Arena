// Tests of the typing ramp check (scripts/content/ramp.mjs). No content is read: the steps here
// are written for the test. Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { codeLines, fromScratch, newLines, rampProblems } from "./ramp.mjs";

const FRAME = (body = "") => `public class Main {\n    public static void main(String[] args) {\n${body}    }\n}\n`;
const prints = (n) => Array.from({ length: n }, (_, i) => `        System.out.println("line ${i + 1}");\n`).join("");
/** A code challenge whose solution adds n print statements to the frame. */
const adds = (n) => ({ kind: "code", seed: FRAME("        // Write here.\n\n"), solution: FRAME(prints(n)) });
const fill = { kind: "fill", seed: FRAME("        System.out.[[println]](1);\n"), solution: FRAME("        System.out.println(1);\n") };
const predict = { kind: "predict", seed: FRAME(prints(2)), solution: FRAME(prints(2)) };
const whole = (n) => ({ kind: "code", seed: "// Write the whole program below this line.\n", solution: "// Write the whole program below this line.\n" + FRAME(prints(n)) });
const step = (title, first, second, third) => ({ title, ...first, more: [second, third] });
const problems = (number, part, ...steps) => rampProblems("content/modules/x.yaml", { number, part }, steps);

test("lines of code leave out empty lines and comments", () => {
  assert.deepEqual(codeLines("  // a note\n\n  int a = 1;  \n}\n"), ["int a = 1;", "}"]);
});

test("new lines are the solution's lines that the starter code doesn't have", () => {
  assert.equal(newLines(adds(3)), 3);
  assert.equal(newLines(fill), 0);
  assert.equal(newLines(predict), 0);
  // A changed line counts once, and a line that is there twice must be given twice.
  assert.equal(newLines({ kind: "code", seed: FRAME("        int points = 10;\n        int points = 25;\n"), solution: FRAME("        int points = 10;\n        points = 25;\n") }), 1);
  assert.equal(newLines({ kind: "code", seed: FRAME("        int a = 1;\n"), solution: FRAME("        int a = 1;\n        int a = 1;\n") }), 1);
  // A new block's closing brace is a new line too.
  assert.equal(newLines({ kind: "code", seed: FRAME(), solution: FRAME("        if (true) {\n        }\n") }), 2);
});

test("from scratch means starter code without any code", () => {
  assert.equal(fromScratch(whole(2)), true);
  assert.equal(fromScratch(adds(2)), false);
  assert.equal(fromScratch({ kind: "code", seed: "public class Main {\n\n}\n", solution: FRAME() }), false);
  assert.equal(fromScratch(fill), false);
});

test("modules 1 to 3: each challenge of a step has its own limit", () => {
  assert.deepEqual(problems(2, 1, step("Fine", adds(3), adds(4), adds(6))), []);
  const found = problems(2, 1, step("Heavy", adds(4), adds(5), adds(7)), step("Last", fill, fill, fill));
  assert.equal(found.length, 3);
  assert.match(found[0], /step 1 \(Heavy\) challenge 1: asks for 4 new lines, and in modules 1 to 3 challenge 1 of a step asks for 3 at most/);
  assert.match(found[1], /challenge 2: asks for 5 new lines.*asks for 4 at most/);
  assert.match(found[2], /challenge 3: asks for 7 new lines.*asks for 6 at most/);
});

test("the rest of part 1: only the first challenge of a step has a limit", () => {
  assert.deepEqual(problems(5, 1, step("Fine", adds(5), adds(9), adds(19))), []);
  const found = problems(5, 1, step("Heavy start", adds(6), fill, fill));
  assert.equal(found.length, 1);
  assert.match(found[0], /asks for 6 new lines, and in part 1 the first challenge of a step asks for 5 at most/);
});

test("after part 1, and in the extra modules, the amount of typing is free", () => {
  assert.deepEqual(problems(8, 2, step("Loops", adds(11), adds(10), adds(15))), []);
  assert.deepEqual(problems(55, null, step("Extra", adds(20), adds(20), adds(20))), []);
});

test("an empty editor: only a module's last challenge, in parts 1 and 2", () => {
  assert.deepEqual(problems(1, 1, step("First", fill, fill, adds(1)), step("Last", adds(2), adds(4), whole(2))), []);
  const early = problems(1, 1, step("First", fill, fill, whole(1)), step("Last", fill, fill, fill));
  assert.equal(early.length, 1);
  assert.match(early[0], /step 1 \(First\) challenge 3: starts from an empty editor, and in parts 1 and 2 only the last challenge of a module does/);
  // Not the last challenge of the last step either.
  assert.equal(problems(9, 2, step("Only", fill, whole(3), fill)).length, 1);
  // From part 3 on, an empty editor is the author's choice.
  assert.deepEqual(problems(13, 3, step("Lists", whole(20), fill, fill)), []);
});

test("modules 1 to 3: a whole program stays short", () => {
  assert.deepEqual(problems(3, 1, step("Last", fill, fill, whole(8))), []);
  const found = problems(3, 1, step("Last", fill, fill, whole(9)));
  assert.equal(found.length, 1);
  assert.match(found[0], /a whole program of 13 lines, and in modules 1 to 3 one written from an empty editor has 12 at most/);
  // Later the size is free.
  assert.deepEqual(problems(7, 2, step("Last", fill, fill, whole(30))), []);
});
