// The question before code first runs: a dialog that sums up the terms, with "I agree" and "Not now".
// Two places use it:
// - the functions that run a program (src/engine/client.ts, src/grader/grade.ts) call requireAgreement,
//   so no button, old or new, can start a program without it;
// - the interface asks first (askToRun), before it shows "Running" or takes anything as a try.
// Plain DOM, not React: the engine test page (/bench/) shows the same dialog. Its styles are .agree in
// src/styles.css and src/pages/base.css.
import { hasAgreed, saveAgreement } from "./agreement.ts";

export { hasAgreed } from "./agreement.ts";

/** The run was not started because the visitor didn't accept the terms: not an error to show, and nothing to count. */
export class RunDeclined extends Error {
  constructor() {
    super("The program was not run: the terms were not accepted.");
    this.name = "RunDeclined";
  }
}

/** For the engine: goes on once the terms are accepted (at once when they were before), and throws RunDeclined when they aren't. */
export async function requireAgreement(): Promise<void> {
  if (!hasAgreed() && !(await askToRun())) throw new RunDeclined();
}

/** The `catch` of a run: a run that wasn't started leaves no trace; anything else is still an error. */
export function ignoreDeclined(e: unknown): void {
  if (!(e instanceof RunDeclined)) throw e;
}

let shown: HTMLDialogElement | null = null;
let shownAt = 0;
let shownBefore = 0;

/** Whether the dialog is open. */
export const isAsking = () => shown !== null;

/** A clock in milliseconds, like performance.now(), that stands still while the dialog is open. */
export const playClock = () => (shown ? shownAt : performance.now()) - shownBefore;

/**
 * Shows the dialog and resolves with the answer. Callers check hasAgreed first. While it is open, a
 * second request gets "no" at once: the run it was opened for is the only one that goes on.
 */
export async function askToRun(): Promise<boolean> {
  // No page to ask in (the unit tests): nobody agreed.
  if (shown || typeof document === "undefined") return false;
  const dialog = document.createElement("dialog");
  dialog.className = "agree";
  dialog.setAttribute("aria-labelledby", "agree-h");
  dialog.setAttribute("aria-describedby", "agree-text");
  dialog.innerHTML = `
    <h2 id="agree-h" tabindex="-1">Before you run code</h2>
    <div id="agree-text">
      <ul>
        <li>You are responsible for the code you run and for what it does.</li>
        <li>Don't use Java Arena to attack, harm or deceive anyone, or to break the law.</li>
        <li>Java Arena comes without warranty, and its author's liability is limited as far as the law allows.</li>
      </ul>
      <p>By choosing "I agree", you accept the <a href="${import.meta.env.BASE_URL}terms/" target="_blank" rel="noopener noreferrer">Terms<span class="visually-hidden"> (opens in a new tab)</span></a>.</p>
    </div>
    <div class="agree-actions">
      <button type="button" class="btn btn-primary primary" id="agree-yes">I agree</button>
      <button type="button" class="btn" id="agree-no">Not now</button>
    </div>`;
  document.body.append(dialog);
  shown = dialog;
  shownAt = performance.now();
  // The page's own shortcuts wait: Escape here must not also leave a Deathmatch run or close the full window.
  const keepKeys = (e: KeyboardEvent) => e.stopPropagation();
  return new Promise((resolve) => {
    const finish = (agreed: boolean) => {
      if (shown !== dialog) return;
      window.removeEventListener("keydown", keepKeys, true);
      window.removeEventListener("popstate", no);
      if (agreed) saveAgreement();
      // Closing gives the focus back to where it was.
      dialog.close();
      dialog.remove();
      shownBefore += performance.now() - shownAt;
      shown = null;
      resolve(agreed);
    };
    const no = () => finish(false);
    window.addEventListener("keydown", keepKeys, true);
    // Back or Forward, or another shared program's link: the page the run was asked for on is gone.
    window.addEventListener("popstate", no);
    // Escape, or a phone's back gesture.
    dialog.addEventListener("close", no);
    // The second click of a double click on Run isn't an answer: a button or the link may have come up under the pointer.
    const skipSecondClick = (e: MouseEvent) => {
      if (e.detail < 2) return;
      e.preventDefault();
      e.stopPropagation();
    };
    dialog.addEventListener("click", skipSecondClick, true);
    dialog.querySelector<HTMLElement>("#agree-yes")!.onclick = () => finish(true);
    dialog.querySelector<HTMLElement>("#agree-no")!.onclick = no;
    dialog.showModal();
    // On the title, not on a button: it is read out first, and an Enter still held down from Ctrl+Enter answers nothing.
    dialog.querySelector<HTMLElement>("#agree-h")!.focus();
  });
}
