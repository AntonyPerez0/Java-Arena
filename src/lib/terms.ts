// The "Terms and privacy" page's text (/terms/): the same in the app (src/pages/Terms.tsx) and in the
// pre-rendered page (scripts/prerender.mjs), so the two never differ. The About page has a short
// version with a link here. Change TERMS_UPDATED whenever the text changes; for a change that
// matters to people, also raise TERMS_VERSION (./agreement.ts), which asks everyone to accept them again.

export const TERMS_TITLE = "Terms and privacy";
export const TERMS_LEAD = "The rules for using Java Arena, and what happens to your data.";
export const TERMS_UPDATED = "27 December 2026";

export type TermsLinks = {
  /** The site's base path (import.meta.env.BASE_URL, BASE_PATH). */
  base: string;
  /** Where "Report a problem" goes, and whether that is a GitHub issue (src/lib/site.ts). */
  report: string;
  reportOnGitHub: boolean;
  /** The author's email address; null in a copy with its own REPORT_URL (contactFor in src/lib/site.ts). */
  contact: string | null;
  repo: string;
};

const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const ext = (href: string, text: string) => `<a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer">${text}<span class="visually-hidden"> (opens in a new tab)</span></a>`;

/** The page's text after its heading. Headings start at h2; #rules, #report and #privacy are there to link to. */
export function termsHtml({ base, report, reportOnGitHub, contact, repo }: TermsLinks): string {
  const page = (path: string, text: string) => `<a href="${escAttr(base + path)}">${text}</a>`;
  const email = contact && `<a href="mailto:${escAttr(contact)}">${contact}</a>`;
  const cantDelete = "Java Arena can't delete a shared program, because it lives inside its link, so please also report it wherever the link was posted.";
  const security = ext(`${repo}/security/advisories/new`, "privately on GitHub");
  return `<p>Last updated: ${TERMS_UPDATED}.</p>
<p>Java Arena is a free learning site run by one person, Antony Perez. By using it you agree to these terms. Before your first run of code here, the site also asks you to accept them. If you don't agree with them, please don't use the site.</p>

<h2 id="rules">Use it lawfully</h2>
<p>Java Arena is for learning to program. Don't use it, or links to it, to:</p>
<ul>
<li>attack, damage, overload or break into any computer, account, network or website;</li>
<li>make or spread malware;</li>
<li>deceive, threaten or harass anyone, or collect passwords or personal details;</li>
<li>break the law, or someone's copyright or other rights.</li>
</ul>
<p>Only test security on systems you own or have clear permission to test.</p>

<h2>You are responsible for your code</h2>
<p>You are responsible for the code you write, run, copy or share, and for what it does, here or anywhere else.</p>
<p>Java programs run inside your own browser, on your own device. Java Arena has no server that runs them, and it doesn't receive or review them, unless you send one in a report. The Pro Track's projects run on your own computer.</p>

<h2>Programs other people share</h2>
<p>A Playground link carries its program inside the link itself. Java Arena doesn't receive, store or check the programs people share, unless someone reports one, and it doesn't endorse them. Whoever makes a link is responsible for what is in it. Read a shared program before you run it, and don't type passwords or personal details into it.</p>

<h2>No warranty</h2>
<p>Java Arena is provided as is, without warranty of any kind. Lessons, checks and explanations can contain mistakes, and the site can change or stop at any time. It isn't professional advice, and ${page("record/", "the record")} you can print here is not a certificate or a recognized qualification and is not verified by anyone.</p>

<h2>Limits of liability</h2>
<p>As far as the law allows, the author of Java Arena isn't liable for any loss or damage that comes from using the site, from not being able to use it, or from code that you or other people write, run or share. Nothing here limits liability that the law doesn't allow to be limited. If part of these terms doesn't apply where you live, the rest still does.</p>

<h2 id="report">Report misuse</h2>
${
  email
    ? `<p>If you see a link or program that breaks these rules, or something here that you believe infringes your copyright, please email ${email}. Say what it does and where you found it, and include the link. Your email is private, unlike a GitHub issue. ${cantDelete}</p>
<p>For a mistake in a lesson, use ${ext(report, "Report a problem")}. Those reports are public.</p>
<p>Found a security problem in the site itself? Report it ${security} or by email.</p>`
    : `<p>If you see a link or program that breaks these rules, or something here that you believe infringes your copyright, please ${ext(report, "report it")}. ${reportOnGitHub ? "Reports are public: leave out personal details and the working link, and" : "Leave out personal details, and"} say what it does. You'll be asked for more if it's needed. ${cantDelete}</p>
<p>Found a security problem in Java Arena's code? Report it to its author ${security}.</p>`
}

<h2>Licenses</h2>
<p>These terms don't take away any rights that the licenses of the site's code or lessons give you: ${ext(`${repo}/blob/main/LICENSE`, "the code's license")} (MIT), ${ext(`${repo}/blob/main/content/LICENSE`, "the lessons' license")} (CC BY-NC-SA 4.0) and ${ext(`${repo}/blob/main/THIRD_PARTY_NOTICES.md`, "third-party notices")}.</p>

<h2 id="privacy">Privacy</h2>
<p>No account, no ads, no analytics: the site doesn't collect anything about you. Your progress, your settings, the code you write, and whether you accepted the terms, and when, are saved in this browser's storage only. The site's pages and the Java engine are kept in the browser's cache, so they work offline. Deleting this site's data in your browser's settings deletes all of it.</p>
<p>The site is hosted on GitHub Pages and delivered through Cloudflare. As with any website, they receive your IP address and your browser's name and version when it loads a page, and use them to deliver and protect the site: see ${ext("https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement", "GitHub's")} and ${ext("https://www.cloudflare.com/privacypolicy/", "Cloudflare's")} privacy statements. Java Arena's own pages don't collect or store them.</p>
${
  reportOnGitHub
    ? `<p>On an exercise or a drill, "Report a problem" opens GitHub with the name of what you were on, your code, your last result and your browser's name and version filled in, so GitHub receives them when you open the link. Elsewhere it opens an empty report. A report you submit there is public: take out anything personal first.</p>
`
    : ""
}<p>To continue on another device, ${page("settings/", "Settings")} makes a transfer link, a QR code or a progress file that carries your progress (and your code if you choose) to the other browser, which shows what would change before anything is imported. Java Arena has no server and doesn't keep a copy.</p>
<p>${page("record/", "Your record")} lists the modules and projects finished in this browser, with their dates, and prints or saves as a PDF. It is made from this browser's progress only. You can type a name on it if you like: the name stays in this browser and isn't put in transfer links or files.</p>
<p>Java Arena isn't aimed at children under 13. Apart from that optional name, it doesn't ask anyone for personal details.</p>
${
  email
    ? `<p>If you email ${email}, the author receives your address and what you write. Cloudflare forwards the message to the author's inbox. What you send is used only to answer you and deal with your report. The legal basis is the author's legitimate interest in running the site safely and answering people. Emails are deleted within 12 months after the matter is closed, unless the law or an ongoing dispute requires keeping them longer. You can ask to see or delete your emails at any time. If you live in the EU, the EEA or the UK, you can also complain to your data protection authority.</p>
<p>Questions about privacy: email ${email}.</p>`
    : `<p>Questions about privacy: use ${ext(report, "the same report link")}${reportOnGitHub ? " (what you write there is public)" : ""}.</p>`
}

<h2>Changes to these terms</h2>
<p>These terms can change. Changes apply from the "Last updated" date at the top, not to anything before it. The laws of the State of California, United States, apply to these terms, except where consumer protection laws of the place you live must apply instead.</p>`;
}
