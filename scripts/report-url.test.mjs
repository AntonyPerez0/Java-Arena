// Tests of where "Report a problem" goes (src/lib/site.ts): by default this repository's issues, and
// for a copy hosted by someone else (REPORT_URL) a GitHub issue, an email or another address. Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { CONTACT, CONTACT_EMAIL, REPORT_ON_GITHUB, REPORT_URL, REPO_URL, contactFor, reportAddress, reportProgramUrl } from "../src/lib/site.ts";

test("by default reports go to this repository's issues, and the source stays the repository", () => {
  assert.equal(REPORT_URL, "https://github.com/AntonyPerez0/Java-Arena/issues/new");
  assert.equal(REPO_URL, "https://github.com/AntonyPerez0/Java-Arena");
  assert.equal(REPORT_ON_GITHUB, true);
});

test("a GitHub issue gets the title and body filled in", () => {
  const href = reportAddress("https://github.com/someone/their-copy/issues/new", "[Lesson step] Printing", "**ID:** `a`\nmy code");
  const u = new URL(href);
  assert.equal(u.origin + u.pathname, "https://github.com/someone/their-copy/issues/new");
  assert.equal(u.searchParams.get("title"), "[Lesson step] Printing");
  assert.equal(u.searchParams.get("body"), "**ID:** `a`\nmy code");
});

test("an email address gets the subject and body, with spaces that stay spaces", () => {
  const href = reportAddress("mailto:java-arena@example.edu", "[Lesson step] Printing", "line one\nline two");
  assert.equal(href, "mailto:java-arena@example.edu?subject=%5BLesson%20step%5D%20Printing&body=line%20one%0Aline%20two");
});

test("any other address is used as it is", () => {
  assert.equal(reportAddress("https://forms.example.edu/java-arena", "t", "b"), "https://forms.example.edu/java-arena");
  assert.equal(reportAddress("mailto:a@example.edu?subject=Java%20Arena", "t", "b"), "mailto:a@example.edu?subject=Java%20Arena");
  assert.equal(reportAddress("https://github.com/someone/their-copy/issues", "t", "b"), "https://github.com/someone/their-copy/issues");
});

test("the author's address is shown only where reports go to this repository", () => {
  assert.equal(CONTACT_EMAIL, "contact@javaarena.com");
  assert.equal(CONTACT, CONTACT_EMAIL);
  for (const report of ["https://github.com/someone/their-copy/issues/new", "mailto:java-arena@example.edu", "https://forms.example.edu/java-arena"]) assert.equal(contactFor(report), null);
});

test("a shared program is reported by email with its link, which is left out when the address would be too long", () => {
  const read = (href) => {
    const u = new URL(href);
    assert.equal(u.protocol + u.pathname, `mailto:${CONTACT_EMAIL}`);
    assert.doesNotMatch(href, /[\s+"<>]/);
    assert.equal(u.searchParams.get("subject"), "Report a shared program on Java Arena");
    return u.searchParams.get("body");
  };
  const link = "https://javaarena.com/playground/#code=ab_c-9";
  const body = "What does this program do that it shouldn't?\n\nWhere did you find the link?\n\nThe link:\n";
  assert.equal(read(reportProgramUrl(link)), `${body}${link}\n`);
  assert.ok(reportProgramUrl(link).includes("%23code%3Dab_c-9"));
  const room = 1899 - reportProgramUrl(link).length;
  const longest = reportProgramUrl(link + "x".repeat(room));
  assert.equal(longest.length, 1899);
  assert.ok(read(longest).endsWith("x\n"));
  assert.equal(read(reportProgramUrl(link + "x".repeat(room + 1))), `${body}(please paste it here)\n`);
});

test("in a copy a shared program is reported at its REPORT_URL, never to the author; a public issue leaves the link out", () => {
  const link = "https://copy.example.edu/playground/#code=abc";
  const mail = reportProgramUrl(link, "mailto:java-arena@example.edu");
  assert.ok(mail.startsWith("mailto:java-arena@example.edu?subject=") && mail.includes(encodeURIComponent(link)));
  const issue = reportProgramUrl(link, "https://github.com/someone/their-copy/issues/new");
  assert.ok(issue.startsWith("https://github.com/someone/their-copy/issues/new?"));
  assert.match(new URL(issue).searchParams.get("body"), /public: leave out the working link/);
  assert.doesNotMatch(issue, /abc/);
  assert.equal(reportProgramUrl(link, "https://forms.example.edu/java-arena"), "https://forms.example.edu/java-arena");
});
