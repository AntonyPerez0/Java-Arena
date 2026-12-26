import { Link } from "react-router-dom";
import { course } from "../content";
import { MOOC_LICENSE_URL, MOOC_URL, REPO_URL, REPORT_ON_GITHUB, REPORT_URL } from "../lib/site";
import { useTitle } from "../lib/title";

const ext = <span className="visually-hidden"> (opens in a new tab)</span>;
const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
    {ext}
  </a>
);

export default function About() {
  useTitle("About and credits");
  return (
    <div className="narrow about md">
      <div className="page-head">
        <h1>About and credits</h1>
        <p className="lead">Java Arena is a free, non-commercial site for learning Java, with real compiling and running in the browser.</p>
      </div>

      <h2>The course it follows</h2>
      <p>
        The modules of Java Programming I and II follow the order and topics of <A href={MOOC_URL}>Java Programming</A>, a free online course (MOOC) by Arto Hellas, Matti Luukkainen and contributors, made by the Agile Education Research group at the University of Helsinki. Its material is licensed under <A href={MOOC_LICENSE_URL}>Creative Commons BY-NC-SA 4.0</A>. The course's <A href={`${MOOC_URL}/credits`}>credits page</A> names everyone who made it, including its contributors and translators. Every lesson page of those modules names the MOOC sections it follows and links to them. The extra modules after them (marked Extra) are Java Arena's own: they cover newer Java features and topics the MOOC doesn't, and they are not part of the MOOC.
      </p>
      <p>
        Java Arena's explanations and exercises are written for this site; no exercise templates, tests or images are copied from the MOOC. Because the lessons follow the MOOC's structure, the lesson content is shared under the same license, CC BY-NC-SA 4.0. Java Arena is an independent project: it is not affiliated with, sponsored or endorsed by the University of Helsinki or MOOC.fi, and completing modules here doesn't earn MOOC credits.
      </p>
      <p>
        <Link to="/projects/">Projects</Link> are Java Arena's own too: larger programs built over several milestones, each starting from your code of the one before, and each checked on the reference JDK when the site is built, like the lessons.
      </p>
      <p>
        The <Link to="/pro/">Pro Track</Link> is three projects for after the course, built on your own computer with a JDK 21, Maven and JUnit 5. Java Arena doesn't grade them and can't see your code or your test results: the tests run on your computer, or with GitHub Actions in your own GitHub repository, where only you (and whoever can see your repository) see them. The checklist on each project's page is your own ticks.
      </p>
      <p>
        <Link to="/topics/">Topics A to Z</Link> lists Java keywords, classes, methods and ideas, each with one line and links to the lesson steps that teach it. It points into the lessons; it isn't complete Java documentation, which is Oracle's.
      </p>

      <h2>How the Java engine works</h2>
      <p>
        When you press Check, your program is compiled by OpenJDK's javac 21, compiled to WebAssembly with <A href="https://github.com/konsoletyper/teavm-javac">teavm-javac</A> and TeaVM, and run by a patched copy of <A href="https://github.com/theseus-rs/ristretto">Ristretto</A>, a Java virtual machine written in Rust, with the OpenJDK 21 class library. Both run on your device; your code isn't sent anywhere.
      </p>
      <p>
        The expected outputs come from a real JDK ({course.jdk}) at build time, and every lesson program is run through the browser engine too, to check that both give the same result.
      </p>
      <p>
        The lessons on graphical user interfaces use Java Arena's practice version of JavaFX, a small one made for this site (a few of its classes contain code from OpenJFX). It has only the classes and methods those lessons use. The page draws your window approximately, and each click, bit of typing, slider move, use of the mouse, key tap or run of frames runs your program again from the start with everything done before it. A game doesn't run live: in a free run you choose the keys to hold and run some frames, and the page plays the recorded frames back as an animation. A check, <code>npm run fx-check</code>, runs every model solution and example on real OpenJFX 21 too and confirms that they show the same window contents and print the same output. For a game, the window is compared after each event line, each key and frames line included, and at the end; the frames inside one frames line are compared only through what the program prints. On your own computer, the same code runs with real JavaFX once JavaFX is installed, which the MOOC explains.
      </p>

      <h2>How the site is checked</h2>
      <p>
        Before an update goes live, the build runs every lesson, drill and project program on the reference JDK and replays them in the browser engine; a suite of test programs and compile errors must give the same results in both; every JavaFX program is also run on real OpenJFX 21; the Pro Track's starter code must fail its tests and its model solutions pass them with real Maven; every link inside the site must lead to a page or file that exists, and links to other sites may go only to a short list of trusted hosts; and browser tests go through the pages, including an accessibility check (axe, WCAG 2.2 AA) of every kind of page on phone widths in both themes. Tests can still miss things: if something is wrong, please report it.
      </p>
      <p>Java Arena was built with AI assistance (Claude); every solution, example and drill is compiled and run on a real JDK before the site is published.</p>

      <h2>Privacy</h2>
      <p>No account, no ads, no analytics: Java Arena doesn't collect anything about you. Your progress and code are saved in this browser's storage only. The Java engine is kept in the browser's cache so it works offline.</p>
      <p>
        The site is hosted on GitHub Pages and delivered through Cloudflare. As with any website, they receive your IP address and your browser's name and version when it loads a page, and use them to deliver and protect the site: see <A href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub's</A> and <A href="https://www.cloudflare.com/privacypolicy/">Cloudflare's</A> privacy statements. Java Arena's own pages don't collect or store them.
      </p>
      {REPORT_ON_GITHUB && (
        <p>
          "Report a problem" opens GitHub with your code, your last result and your browser's version filled in, so GitHub receives them when you open the link. A report you submit there is public: take out anything personal first.
        </p>
      )}
      <p>
        To continue on another device, <Link to="/settings/">Settings</Link> makes a transfer link, a QR code or a progress file that carries your progress (and your code if you choose) to the other browser, which shows what would change before anything is imported; Java Arena has no server and doesn't keep a copy.
      </p>
      <p>
        <Link to="/record/">Your record</Link> lists the modules and projects finished in this browser, with their dates, and prints or saves as a PDF. It is made from this browser's progress only, and nobody checks it.
      </p>

      <h2 id="rules">Rules and disclaimer</h2>
      <p>
        A Playground link carries its program inside the link itself. Java Arena doesn't receive, store, check or endorse the programs people share, and whoever makes a link is responsible for what is in it. Don't type passwords or personal details into a program someone sent you.
      </p>
      <p>
        Don't use Java Arena, or links to it, to deceive or harass anyone, to collect passwords or personal details, to attack other people's computers or sites, or to break the law or someone's copyright. If you see a link that does, please <A href={REPORT_URL}>report it</A>, without posting anyone's personal details.
      </p>
      <p>
        Java Arena is a free learning site. It is provided as is, without warranty of any kind, and as far as the law allows its author isn't liable for damage from using it or from programs that other people wrote. It isn't a qualification or professional advice.
      </p>

      <h2>Licenses</h2>
      <ul>
        <li>Lesson content (the files in <code>content/</code>): CC BY-NC-SA 4.0.</li>
        <li>
          The site's own code: MIT (<A href={`${REPO_URL}/blob/main/LICENSE`}>LICENSE</A>). It uses React, React Router, CodeMirror, marked, Lucide icons and uqr for QR codes (MIT and ISC licenses) and the Inter and JetBrains Mono fonts (SIL Open Font License); <a href={import.meta.env.BASE_URL + "licenses/npm-packages.txt"}>their license texts</a>.
        </li>
        <li>
          The Java engine includes OpenJDK code under GPL 2.0 with the Classpath Exception, and other open-source parts under their own licenses. Details, sources and the written offer: <A href={`${REPO_URL}/blob/main/THIRD_PARTY_NOTICES.md`}>third-party notices</A> and <A href={`${REPO_URL}/blob/main/engine/SOURCES.md`}>engine sources</A>. The license texts are also published with the engine files, for example <a href={import.meta.env.BASE_URL + "engine/licenses/compiler/OpenJDK-LICENSE.txt"}>OpenJDK's license</a> and <a href={import.meta.env.BASE_URL + "engine/licenses/runner/THIRD_PARTY_LICENSES.txt"}>the runner's third-party licenses</a>.
        </li>
        <li>
          The practice version of JavaFX is MIT-licensed, except a few classes that contain <A href="https://github.com/openjdk/jfx">OpenJFX</A> code, under GPL 2.0 with the Classpath Exception (<a href={import.meta.env.BASE_URL + "engine/licenses/libraries/OpenJFX-LICENSE.txt"}>license</a>); <A href={`${REPO_URL}/blob/main/engine/SOURCES.md`}>engine sources</A> lists them.
        </li>
        <li>
          The Pro Track's projects are MIT-licensed like the site's code. The libraries they use (JUnit 5 under the Eclipse Public License 2.0, H2 under the MPL 2.0 or EPL 1.0, OpenJFX under GPL 2.0 with the Classpath Exception) are downloaded by Maven from Maven Central on your computer; they aren't part of Java Arena's download.
        </li>
        <li>
          The unit testing lessons run <A href="https://github.com/junit-team/junit4">JUnit</A> 4.13.2 (Eclipse Public License 1.0, <a href={import.meta.env.BASE_URL + "engine/licenses/libraries/JUnit-4.13.2-LICENSE.txt"}>license</a>; its source code is at the JUnit link) with <A href="https://github.com/hamcrest/JavaHamcrest">Hamcrest</A> Core 1.3 (BSD, <a href={import.meta.env.BASE_URL + "engine/licenses/libraries/Hamcrest-Core-1.3-LICENSE.txt"}>license</a>), unchanged. They're downloaded only when a program uses JUnit.
        </li>
      </ul>
      <p>Java, JavaFX and OpenJDK are trademarks or registered trademarks of Oracle and/or its affiliates.</p>

      <h2>Source and problems</h2>
      <p>
        The source is on <A href={REPO_URL}>GitHub</A>. Found a mistake? Every challenge has a "Report a problem" link, or <A href={REPORT_URL}>{REPORT_ON_GITHUB ? "open an issue" : "send a report"}</A>. Settings for the theme, text size and the engine download are on the <Link to="/settings/">settings page</Link>.
      </p>
    </div>
  );
}
