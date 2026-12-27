// A browser whose visitor already accepted the terms (src/lib/agreement.ts), for the scripts and tests
// that run programs: without this, the first run waits for "I agree". The browser tests of that
// question itself (scripts/e2e.mjs) open pages without it.
import { AGREEMENT_KEY, TERMS_VERSION } from '../src/lib/agreement.ts';

/** What a visitor who accepted has saved: the storage key and its value. */
export const AGREED = [AGREEMENT_KEY, JSON.stringify({ version: TERMS_VERSION, date: '2026-12-27T12:00:00.000Z' })];

/** Saves the answer in every page the Playwright context (or page) opens, before the page's own code runs. */
export const seedAgreement = (context) => context.addInitScript(([key, value]) => localStorage.setItem(key, value), AGREED);
