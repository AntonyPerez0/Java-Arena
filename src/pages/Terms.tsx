// /terms/: the terms and privacy page, linked in the footer of every page. Its text is in
// src/lib/terms.ts, which the pre-rendered page (scripts/prerender.mjs) shows too.
import { useMemo } from "react";
import { CONTACT, REPORT_ON_GITHUB, REPORT_URL, REPO_URL } from "../lib/site";
import { TERMS_LEAD, TERMS_TITLE, termsHtml } from "../lib/terms";
import { useTitle } from "../lib/title";

export default function Terms() {
  useTitle(TERMS_TITLE);
  const html = useMemo(() => termsHtml({ base: import.meta.env.BASE_URL, report: REPORT_URL, reportOnGitHub: REPORT_ON_GITHUB, contact: CONTACT, repo: REPO_URL }), []);
  return (
    <div className="narrow about md">
      <div className="page-head">
        <h1>{TERMS_TITLE}</h1>
        <p className="lead">{TERMS_LEAD}</p>
      </div>
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
