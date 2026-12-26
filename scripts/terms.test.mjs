// Tests of the terms and privacy page's text (src/lib/terms.ts), which the app and the pre-rendered
// page share, and of the links to it. Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { externalProblem, htmlIds, htmlLinks } from "./check-links.mjs";
import { REPO_URL, REPORT_URL } from "../src/lib/site.ts";
import { TERMS_UPDATED, termsHtml } from "../src/lib/terms.ts";

const html = termsHtml({ base: "/", report: REPORT_URL, reportOnGitHub: true, repo: REPO_URL });
const text = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
const source = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("the page has its date, the rules, the liability and the privacy sections, and the ids that are linked to", () => {
  assert.match(TERMS_UPDATED, /^\d{1,2} [A-Z][a-z]+ \d{4}$/);
  assert.ok(html.includes(`Last updated: ${TERMS_UPDATED}.`));
  for (const heading of ["Use it lawfully", "You are responsible for your code", "Programs other people share", "No warranty", "Limits of liability", "Report misuse", "Licenses", "Privacy", "Changes to these terms"]) assert.match(html, new RegExp(`<h2[^>]*>${heading}</h2>`));
  assert.ok(htmlIds(html).has("rules") && htmlIds(html).has("privacy"));
});

test("every link goes to an allowed host or a page of the site, under its base path; no email address", () => {
  const links = htmlLinks(termsHtml({ base: "/copy/", report: REPORT_URL, reportOnGitHub: true, repo: REPO_URL })).map((l) => l.href);
  assert.ok(links.includes(REPORT_URL));
  for (const href of links) {
    if (href.startsWith("https://")) assert.equal(externalProblem(href), null);
    else assert.match(href, /^\/copy\/(settings|record)\/$/);
  }
  assert.doesNotMatch(html, /mailto:|[\w.]+@[\w.]+/);
});

test("a copy whose reports go elsewhere doesn't say they open on GitHub or are public", () => {
  const copy = text(termsHtml({ base: "/", report: 'https://forms.example.edu/a?b="1"&c', reportOnGitHub: false, repo: REPO_URL }));
  assert.doesNotMatch(copy, /opens GitHub|public/);
  assert.match(text(html), /Reports are public: leave out personal details/);
  assert.ok(termsHtml({ base: "/", report: 'https://forms.example.edu/a?b="1"&c', reportOnGitHub: false, repo: REPO_URL }).includes('href="https://forms.example.edu/a?b=&quot;1&quot;&amp;c"'));
});

test("the footer of the app and of the pre-rendered pages, the About page and the Playground's notice link to it", () => {
  assert.match(source("src/App.tsx"), /<Link to="\/terms\/">Terms and privacy<\/Link>/);
  assert.ok(source("scripts/prerender.mjs").includes('<li><a href="${link("/terms")}">Terms and privacy</a></li>'));
  for (const file of ["src/pages/About.tsx", "src/pages/Playground.tsx"]) assert.ok(source(file).includes('<Link to="/terms/">Terms and privacy</Link>'), file);
  // Links to the short rules on the About page from before keep working.
  assert.ok(source("src/pages/About.tsx").includes('<h2 id="rules">'));
});
