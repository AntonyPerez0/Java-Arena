# Development

Running Java Arena on your own computer, every npm script, and what CI does on each pull request. For how the site and the engine work, see [Architecture](architecture.md).

Paths written as code (such as `engine/compiler/README.md`) are relative to the root of the repository.

## Run locally

Needs Node 22.18 or newer (the build scripts import `src/grader/window.ts`, `src/grader/assets.ts` and `src/components/window-drawing.ts` as they are, which Node runs by stripping their types). The reference JDK (Eclipse Temurin 21.0.10+7) is fetched by `scripts/get-jdk.sh` when a script needs it; set `JAVA_HOME` to use another JDK 21.

```bash
npm install        # also copies the built engine into public/engine
npm run dev        # checks the lessons, then serves http://localhost:5173/
```

| Script | What it does |
|---|---|
| `npm run content` | Checks every lesson on the reference JDK and writes `src/generated/` and the lesson files in `public/lessons/` (one per step, loaded when the step is opened) |
| `npm run build` | Checks the lessons, type-checks and builds `dist/` (pre-rendered pages, service worker, sitemap) |
| `npm run content:browser` | Replays every lesson program in the built site's engine in headless Chromium and compares with the JDK |
| `npm run fidelity:jdk` | Runs the fidelity suite on the local JDK (`fidelity/out/jdk.json`) |
| `npm run fidelity:browser` | Runs the suite through the built site's engine in headless Chromium and compares (`fidelity/out/report.md`) |
| `npm run fx-check` | Runs every program that uses JavaFX on real OpenJFX 21 (headless) and on Java Arena's JavaFX and compares the output and the windows (after `npm run content`, which lists the lesson programs; downloads the pinned jars once) |
| `npm run pro-track-check` | The Pro Track's projects with real Maven (on the PATH, or `MVN`) and a JDK 21: each starter in `pro-track/` compiles and fails its tests, and with its model solution from `pro-track-solutions/` every test passes. `-- <id>` checks one; see [`pro-track/README.md`](../pro-track/README.md) |
| `npm run check-links` | After a build: every internal link in the pre-rendered pages, the sitemap, the manifest and the lesson files resolves (a #fragment to an id on its page, a link to this repository's files to a file that is in it), and every external link there and in `content/` and `pro-track/` goes to a host on the list in [`scripts/check-links.mjs`](../scripts/check-links.mjs) (the MOOC, Oracle, OpenJDK, GitHub, Maven Central, OpenJFX, Adoptium and the like; never a link shortener). Every email link in the pages is between `<!--email_off-->` comments, or Cloudflare would rewrite it |
| `npm run test:e2e` | Browser tests of the built site: pre-rendered pages, lessons (fill-ins, code, hidden tests, rules, hints, progress), the engine, errors and crashes, endless loops, the mobile-data question, offline, moving progress between two phone-sized browsers, projects, the record page, the Pro Track and the topics reference, the question before code first runs, and the phone pass: every page type at 320, 360, 390 and 412 px in both themes with axe (WCAG 2.2 AA), no sideways scrolling, tap targets of at least 24 x 24 px and a visible focus on everything the Tab key reaches. `-- --shots dir` saves screenshots |
| `node scripts/assets/make-images.mjs` | Draws the lessons' images into `content/assets/` (`--check` only checks that they're up to date) |
| `npm run test:unit` | Unit tests without a browser (`scripts/**/*.test.mjs`): the class diagrams drawn from lesson text, the check of the files a program writes, the lessons' images (the script makes exactly the committed bytes), and the plain-English explanations of mistakes with exceptions, packages and files and in JavaFX programs (with a check that their list of the practice version's classes and methods matches its class files) and of mistakes in a program's frame, the check that the first modules ask for little typing at first, and moving progress (transfer links and progress files, every merging rule, and QR codes read back by a QR decoder), and the personal record (modules and parts finished, dates, totals, the notice it shows), and the Pro Track's tools (the zip gives the same bytes for the same files, the pom.xml, README and folder rules, Surefire's reports, the site's data), the topics reference's check and search, the link check, the terms being accepted before a program runs (the saved answer, and that every function that runs a program refuses without it), and the placement quiz's result (the start it sets, and that the saved progress still has it after a reload, with the modules before it skipped) |

The scripts that run programs in a browser (`content:browser`, `fidelity:browser` and `test:e2e`) save a visitor's "I agree" first ([`scripts/agreed.mjs`](../scripts/agreed.mjs)), or their first run would wait for it. In `scripts/e2e.mjs`, `newPage({ agreed: false })` opens a page without it.

Rebuilding the engine itself is only needed when changing it: see `engine/compiler/README.md` and `engine/runner/README.md`.

## CI and deploy

`.github/workflows/deploy.yml` builds and tests every pull request, and publishes to GitHub Pages when a pull request merges into `main`. Its jobs:

| Job | What it does | Runs |
|---|---|---|
| `build` | `npm ci`, the unit tests, the fidelity suite on the reference JDK, then `npm run build` (every lesson program checked on the JDK, tsc, the site build, the pre-rendered pages) and the link check (`npm run check-links`); uploads `dist`, `src/generated`, `public/lessons`, `public/images` and `fidelity/out` (with the content check list) as the artifact `site-build`, and on `main` `dist` as the Pages artifact | first |
| `fx-check` | every JavaFX program on real OpenJFX 21, compared with Java Arena's JavaFX (starts no browser: it installs only Chromium's system libraries, for real JavaFX's fonts and text) | after `build` |
| `fidelity-browser` | the fidelity suite in the browser engine, compared with the JDK; report in the artifact `fidelity-report` | after `build` |
| `content-replay` | every lesson program replayed in the browser engine and compared with the JDK, in 3 shards side by side (`CONTENT_SHARD=k/3`: each program in exactly one shard) | after `build` |
| `e2e` | the browser tests, with screenshots in the artifact `screenshots` (one job: its tests depend on each other), except the phone pass | after `build` |
| `phone-pass` | the browser tests of the phone pass (every page type at 320, 360, 390 and 412 px in both themes), which need nothing from the others, with screenshots in `phone-pass-screenshots` | after `build` |
| `pro-track` | `npm run pro-track-check` with a JDK 21 and the runner's Maven, Maven's repository cached; needs nothing from the build | first, beside `build` |
| `lighthouse` | Lighthouse scores against `lighthouserc.cjs` | pull requests, after `build` |
| `deploy` | publishes exactly the `dist` the build job made | `main`, after all of the above |

Every action is pinned to the commit of the release named beside it, the checkouts keep no token, and only the `deploy` job may publish. Dependabot (`.github/dependabot.yml`) opens a pull request each month with newer actions and npm packages; the same checks run on it.

The check jobs run side by side, so a run takes about as long as the build job plus the longest check, the browser tests. From the step times of the last runs before the split (one job: 52 minutes on `main`, 67 on a pull request), that is about 34 minutes for a pull request and 29 on `main`: the build about 22 (the content build about 20 of them), then the browser tests about 11 with their setup, while each content shard takes about 9. In the repository's **Settings > Pages**, set **Source** to **GitHub Actions** once. The site is then at `https://<owner>.github.io/<repo>/`; set `CUSTOM_DOMAIN` in the workflow to use your own domain instead.

## Hosting your own copy

The site's code is MIT and the lessons are CC BY-NC-SA 4.0, so you may run your own copy, for example for a class or a study. Fork the repository, make the changes below, and the workflow builds, checks and publishes it as it does for javaarena.com. Your copy is yours: its learners, its reports and any data it keeps are yours to look after, not Java Arena's.

**The site's address.** The build reads `SITE_URL` (the address the site is served at, for canonical links, the sitemap and robots.txt; default `https://javaarena.com`) and `BASE_PATH` (the path it is served under, such as `/java-arena/`; default `/`). On GitHub Pages the workflow sets both from `CUSTOM_DOMAIN` in `.github/workflows/deploy.yml`: set it to your own domain, or to `""` to publish at `https://<owner>.github.io/<repo>/`. Don't leave it at `javaarena.com`. Elsewhere, set the two yourself before `npm run build`.

**Where reports go.** Every challenge, project milestone and drill review, and the footer, the About page and the terms page, have a "Report a problem" link. By default it opens an issue in this repository; set `REPORT_URL` in `.github/workflows/deploy.yml` (or in the environment of `npm run build`, `npm run check-links` and `npm run test:e2e`) to send reports to you instead:

| `REPORT_URL` | What the link opens |
|---|---|
| empty (the default) | A new issue in this repository, with the step, the learner's code and the last result filled in |
| `https://github.com/<owner>/<repo>/issues/new` | A new issue in that repository, filled in the same way |
| `mailto:<address>` | An email with the same subject and text |
| any other `https://` address (a form, a page) | That address, as it is; the link check allows its host |

With the default, the site also shows the author's contact address (`CONTACT_EMAIL` in `src/lib/site.ts`): in the footer, on the About and terms pages, and behind "Report this program" on a shared program's notice in the Playground. A copy that sets `REPORT_URL` doesn't show it, and "Report this program" goes to its `REPORT_URL`, so set it: your visitors' reports are yours to answer.

The source, license and third-party notice links still go to this repository, where the code and the notices are.

**The privacy text.** The site says it keeps nothing: on the Terms and privacy page (`src/lib/terms.ts`, which the app and the pre-rendered page both show: "No account, no ads, no analytics" and "Java Arena has no server and doesn't keep a copy"), in short on the About page (`src/pages/About.tsx`, the Privacy section), in the footer ("No account, no ads, no tracking", in `src/App.tsx` and in `FOOTER` in `scripts/prerender.mjs`), on the home page (`src/pages/Home.tsx`, "No account, no ads" and "your progress isn't sent to a server") and next to the transfer link (`src/components/Transfer.tsx`, "Java Arena has no server"). That is true of this code as published. If your copy adds accounts, a server, logging or anything that records what learners do, change these to say what your copy collects, why, who can see it and how long it is kept, and follow your institution's rules for research with people (consent and ethics approval) before anyone uses it.

The terms page also names who runs the site (Antony Perez) and who hosts and delivers javaarena.com (GitHub Pages and Cloudflare): name yourself and your own. The built pages carry a Content-Security-Policy (`contentSecurityPolicy` in `vite.config.ts`) that lets them load from their own site only; a copy that needs another host, such as an analytics service, adds it there. The terms page's rules, warranty, liability and changes sections speak for Java Arena's author: check that they suit you, and change the date at the top (`TERMS_UPDATED`) whenever the text changes. The dialog before code first runs (`src/lib/may-run.ts`) sums them up: keep it in step, and raise `TERMS_VERSION` (`src/lib/agreement.ts`), which asks everyone again, only for changes that matter to people.

**Who runs it.** Add a line that learners can see, saying who operates your copy and that it isn't javaarena.com, for example "This copy of Java Arena is run by <name>, <institution>, for <purpose>. It is not javaarena.com, and Java Arena's author doesn't operate it or see its data." Put it in the footer (`footer-bottom` in `src/App.tsx`, and the same text in `FOOTER` in `scripts/prerender.mjs`, so the page doesn't change when it starts) and at the top of the About page and the terms page.

**What must stay.** Keep the license and attribution notices: the site's MIT notice ([`LICENSE`](../LICENSE)), the lessons' CC BY-NC-SA 4.0 license ([`content/LICENSE`](../content/LICENSE)) and its credit to the University of Helsinki's Java Programming MOOC (on the About page, in the footer and on each lesson page), [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md), [`engine/SOURCES.md`](../engine/SOURCES.md) with its source offer for the GPL parts, and the license files published with the engine (`engine/dist/*/licenses/`, which `npm install` copies into `public/engine/licenses/`) and the npm packages' licenses the build writes to `licenses/npm-packages.txt`. Lessons you change or add are shared under CC BY-NC-SA 4.0 too. No ads, paid features, sponsorship or affiliate links: the lessons are licensed for non-commercial use only.
