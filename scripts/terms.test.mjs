// Tests of the terms and privacy page's text (src/lib/terms.ts), which the app and the pre-rendered
// page share, and of the links to it. Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { externalProblem, htmlIds, htmlLinks } from "./check-links.mjs";
import { CONTACT, CONTACT_EMAIL, REPO_URL, REPORT_URL } from "../src/lib/site.ts";
import { TERMS_UPDATED, termsHtml } from "../src/lib/terms.ts";

const html = termsHtml({ base: "/", report: REPORT_URL, reportOnGitHub: true, contact: CONTACT, repo: REPO_URL });
const text = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
const source = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("the page has its date, the rules, the liability and the privacy sections, and the ids that are linked to", () => {
  assert.match(TERMS_UPDATED, /^\d{1,2} [A-Z][a-z]+ \d{4}$/);
  assert.ok(html.includes(`Last updated: ${TERMS_UPDATED}.`));
  for (const heading of ["Use it lawfully", "You are responsible for your code", "Programs other people share", "No warranty", "Limits of liability", "Report misuse", "Licenses", "Privacy", "Changes to these terms"]) assert.match(html, new RegExp(`<h2[^>]*>${heading}</h2>`));
  for (const id of ["rules", "report", "privacy"]) assert.ok(htmlIds(html).has(id), id);
});

test("every link goes to an allowed host or a page of the site, under its base path, or writes to the contact address, the only one on it", () => {
  const links = htmlLinks(termsHtml({ base: "/copy/", report: REPORT_URL, reportOnGitHub: true, contact: CONTACT, repo: REPO_URL })).map((l) => l.href);
  assert.ok(links.includes(REPORT_URL));
  for (const href of links) {
    if (href.startsWith("https://")) assert.equal(externalProblem(href), null);
    else if (href !== `mailto:${CONTACT_EMAIL}`) assert.match(href, /^\/copy\/(settings|record)\/$/);
  }
  assert.deepEqual(new Set(html.match(/[\w.]+@[\w.]*\w/g)), new Set([CONTACT_EMAIL]));
});

test("misuse and privacy questions go to the contact address, lesson mistakes to a public report, security problems to a private one", () => {
  const section = (id) => html.slice(html.indexOf(`<h2 id="${id}">`)).split(/(?=<h2)/)[0];
  const mail = `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`;
  const report = section("report");
  assert.ok(report.includes(`please email ${mail}.`) && report.includes("Your email is private, unlike a GitHub issue.") && report.includes("can't delete a shared program"));
  assert.match(text(report), /For a mistake in a lesson, use Report a problem \(opens in a new tab\)\. Those reports are public\./);
  assert.ok(report.includes(`href="${REPO_URL}/security/advisories/new"`));
  assert.ok(section("privacy").includes(`<p>If you email ${mail}, the author receives your address`) && section("privacy").includes(`<p>Questions about privacy: email ${mail}.</p>`));
});

test("the privacy section says why emails are used, how long they are kept, and what their senders can ask for", () => {
  const paragraph = text(html).match(/If you email .*? data protection authority\./)?.[0] ?? "";
  assert.ok(paragraph.includes("used only to answer you and deal with your report. The legal basis is the author's legitimate interest"));
  assert.ok(paragraph.includes("Emails are deleted within 12 months after the matter is closed, unless the law or an ongoing dispute requires keeping them longer."));
  assert.ok(paragraph.includes("You can ask to see or delete your emails at any time."));
  // A copy with its own REPORT_URL has no address to email, so it makes no promises about emails.
  assert.doesNotMatch(termsHtml({ base: "/", report: "https://forms.example.edu/", reportOnGitHub: false, contact: null, repo: REPO_URL }), /12 months|legal basis/);
});

test("a copy whose reports go elsewhere doesn't say they open on GitHub or are public, and doesn't name the author's address", () => {
  const written = termsHtml({ base: "/", report: 'https://forms.example.edu/a?b="1"&c', reportOnGitHub: false, contact: null, repo: REPO_URL });
  const copy = text(written);
  assert.doesNotMatch(copy, /opens GitHub|public/);
  assert.doesNotMatch(written, /mailto:|@/);
  assert.match(copy, /please report it.*can't delete a shared program/);
  assert.match(text(termsHtml({ base: "/", report: "https://github.com/someone/their-copy/issues/new", reportOnGitHub: true, contact: null, repo: REPO_URL })), /Reports are public: leave out personal details and the working link/);
  assert.ok(written.includes('href="https://forms.example.edu/a?b=&quot;1&quot;&amp;c"'));
});

test("the footer of the app and of the pre-rendered pages, the About page and the Playground's notice link to it", () => {
  assert.match(source("src/App.tsx"), /<Link to="\/terms\/">Terms and privacy<\/Link>/);
  assert.ok(source("scripts/prerender.mjs").includes('<li><a href="${link("/terms")}">Terms and privacy</a></li>'));
  for (const file of ["src/pages/About.tsx", "src/pages/Playground.tsx"]) assert.ok(source(file).includes('<Link to="/terms/">Terms and privacy</Link>'), file);
  // Next to them, the contact address.
  for (const file of ["src/App.tsx", "src/pages/About.tsx"]) assert.ok(source(file).includes("<a href={`mailto:${CONTACT}`}>"), file);
  // Links to the short rules on the About page from before keep working.
  assert.ok(source("src/pages/About.tsx").includes('<h2 id="rules">'));
});

test("changes to the terms apply from their date on, and the page says which law applies", () => {
  const changes = text(html.slice(html.indexOf("<h2>Changes to these terms</h2>")));
  assert.ok(changes.includes('Changes apply from the "Last updated" date at the top, not to anything before it.'));
  assert.ok(changes.includes("The laws of the State of California, United States, apply to these terms, except where consumer protection laws of the place you live must apply instead."));
});
