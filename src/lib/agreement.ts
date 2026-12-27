// Whether the visitor accepted the terms (/terms/, src/lib/terms.ts), which the site asks once, before
// it runs any code (the question is in ./may-run.ts). The answer is kept in this browser only, under a
// key of its own: it is not part of the progress, so it never goes into a transfer link, a progress
// file or a report. Only a yes is saved: "Not now" leaves nothing, and the next run asks again.
import { readStored, writeStored } from "./storage.ts";

/**
 * The version of the terms a visitor accepts. Raising it asks everyone again, so raise it only for
 * changes that matter to people (a new rule, less responsibility for the author, more data kept),
 * not for a clearer sentence or a new date.
 */
export const TERMS_VERSION = 1;

export const AGREEMENT_KEY = "java-arena-agreement";

/** What is saved: the version of the terms that was accepted, and when (ISO 8601). */
export type Agreement = { version: number; date: string };

/** The saved answer, or null when there is none, it is damaged, or it is for an earlier version of the terms. */
export function readAgreement(raw: string | null): Agreement | null {
  try {
    const a = JSON.parse(raw ?? "null");
    if (!Number.isInteger(a?.version) || a.version < TERMS_VERSION || typeof a.date !== "string" || Number.isNaN(Date.parse(a.date))) return null;
    return { version: a.version, date: a.date };
  } catch {
    return null;
  }
}

/** The answer when the browser didn't keep it (storage blocked or full): it holds until the page closes. */
let unsaved: Agreement | null = null;

/** Whether the terms, as they are now, were accepted in this browser (in this tab or another one). */
export function hasAgreed(): boolean {
  return (readAgreement(readStored(AGREEMENT_KEY)) ?? unsaved) !== null;
}

export function saveAgreement(now = new Date()): void {
  const agreement: Agreement = { version: TERMS_VERSION, date: now.toISOString() };
  writeStored(AGREEMENT_KEY, JSON.stringify(agreement));
  unsaved = readAgreement(readStored(AGREEMENT_KEY)) ? null : agreement;
}
