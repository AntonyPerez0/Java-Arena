import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Maximize2, Minimize2, Play } from "lucide-react";
import type { Exercise } from "../content/types";
import { grade, runOnly, type FreeRun, type GradeResult } from "../grader/grade";
import { blankMatches, fillTemplate, parseTemplate } from "../grader/assemble.js";
import type { ChallengeProgress } from "../state/store";
import type { ReportInfo } from "../lib/site";
import FilesEditor from "./FilesEditor";
import FillCode from "./FillCode";
import Results, { DiagnosticList, WrittenFiles } from "./Results";
import { CodeView } from "./highlight";
import SymbolBar from "./SymbolBar";
import HintsPanel from "./HintsPanel";
import { DownloadCard, EngineErrorCard, UnsupportedCard, engineIntent, useEngineAutoload, useEngineStatus } from "./Engine";
import { WindowPanel, useWindowSession } from "./WindowView";
import { engineSupported } from "../engine/client";
import { askToRun, hasAgreed, ignoreDeclined } from "../lib/may-run";
import { readStored, writeStored } from "../lib/storage";

type Props = {
  ex: Exercise;
  progress?: ChallengeProgress;
  onChange: (patch: Partial<ChallengeProgress>) => void;
  /** Called when a check passes, with the source that was graded (not what the editor holds by then). */
  onPass: (info: { hintsUsed: number; sawSolution: boolean; code: string }) => void;
  /** What a "Report a problem" issue says (the code and last result are added). */
  report: Omit<ReportInfo, "code" | "result">;
  /** The task card to show in the "Full window", which covers the page's own. */
  task?: ReactNode;
};

/** Whether the task shows in the "Full window": "open" or "closed". Without a choice it shows where it fits beside the editor. */
const WIDE_TASK_KEY = "java-arena-full-task";
/** From this width the task sits beside the editor in the "Full window" (the same number as in styles.css). */
const TASK_BESIDE = "(min-width: 1100px)";

function readTaskOpen(): boolean {
  const choice = readStored(WIDE_TASK_KEY);
  if (choice) return choice === "open";
  return typeof matchMedia === "function" && matchMedia(TASK_BESIDE).matches;
}

/** A short summary of a result for screen readers; the results panel has the details. */
function announce(r: GradeResult): string {
  if (r.status === "pass") return "All tests passed.";
  if (r.status === "compile-error") return "It didn't compile. The errors are listed below the editor.";
  if (r.status === "call-error") return "The check couldn't call your code. What to change is explained below the editor.";
  if (r.status === "internal-error") return r.assetError ?? "The Java engine couldn't check this. Try again.";
  const failed = r.tests.filter((t) => !t.pass).length;
  const rules = r.ruleProblems.length ? ` ${r.ruleProblems.length} rule${r.ruleProblems.length > 1 ? "s" : ""} not met.` : "";
  const style = r.styleProblems.length ? " The indentation doesn't match the braces." : "";
  return `${failed ? `${failed} of ${r.tests.length} tests failed.` : "All tests passed."}${rules}${style} Details are below the editor.`;
}

function announceRun(r: FreeRun): string {
  if (r.status === "compile-error") return "It didn't compile. The errors are listed below the input box.";
  if (r.status === "internal-error") return r.assetError ?? "The Java engine couldn't run this. Try again.";
  const files = r.written?.length ? ` and the ${r.written.length === 1 ? "file" : "files"} it wrote` : "";
  if (!r.note) return `The program finished. Its output${files} ${files ? "are" : "is"} below the input box.`;
  // It ended normally but printed an error (an event handler's exception, or on System.err).
  if (r.run && r.run.exitCode === 0 && !r.run.timedOut && !r.run.truncated) return `The program finished but printed an error. The output${files} and an explanation are below the input box.`;
  return `The program ran and stopped with a problem. The output${files} and an explanation are below the input box.`;
}

/** The editor (or the fill-in code), Check, Run with my input, results, hints and the solution. */
export default function Workbench({ ex, progress, onChange, onPass, report, task }: Props) {
  const isFill = ex.kind === "fill";
  const blanksOf = parseTemplate(ex.seed).blanks as { answer: string; accept: string[] }[];
  const [code, setCode] = useState(progress?.code ?? ex.seed);
  const [blanks, setBlanks] = useState<string[]>(progress?.blanks ?? blanksOf.map(() => ""));
  const [busy, setBusy] = useState<"check" | "run" | null>(null);
  // Check or Run pressed while the window ran the program again for a click: done once that run ends.
  const [queued, setQueued] = useState<"check" | "run" | null>(null);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [stdin, setStdin] = useState(ex.tests[0]?.stdin ?? "");
  const [freeRun, setFreeRun] = useState<FreeRun | null>(null);
  const [showConsole, setShowConsole] = useState(false);
  // Counts finished checks (the browser tests wait on it).
  const [checks, setChecks] = useState(0);
  const status = useEngineStatus();
  const askFirst = useEngineAutoload();
  const busyRef = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const hintsUsed = progress?.hintsUsed ?? 0;
  const attempts = progress?.attempts ?? 0;
  const sawSolution = !!progress?.sawSolution;

  const source = isFill ? fillTemplate(ex.seed, blanks) : code;
  // A challenge whose program reads files: "Run with my input" gets the same files as the first test.
  const inputFiles = ex.tests.find((t) => t.files)?.files;
  // Its checks give main command-line arguments, but "Run with my input" doesn't (so it shows what
  // the program does without them, as the lesson on them says): the run box says so.
  const checksGiveArgs = ex.tests.some((t) => t.args?.length);
  // A challenge about JUnit tests has no input to type: its run button runs the learner's tests.
  const testsOnly = ex.tests.some((t) => t.junit);
  // A JavaFX program's window: each click in it runs the program again (the output below is the latest run's).
  const showReplay = useCallback((r: FreeRun) => {
    setFreeRun(r);
    setChecks((n) => n + 1);
  }, []);
  const { session: windowSession, replaying, replay, eventsFor, took } = useWindowSession(busyRef, showReplay);
  /** A press while busy: while the window runs the program for a click, it waits for that run. */
  const wait = (what: "check" | "run") => {
    if (replaying) setQueued((q) => q ?? what);
  };

  const check = useCallback(async () => {
    if (busyRef.current) {
      if (replaying) setQueued((q) => q ?? "check");
      return;
    }
    busyRef.current = true;
    try {
      if (!hasAgreed() && !(await askToRun())) return;
      setBusy("check");
      // The window's clicks and typing are kept: the next Run of the same code starts with them.
      setFreeRun(null);
      const r = await grade(ex, source);
      setResult(r);
      setChecks((n) => n + 1);
      if (r.status !== "internal-error") onChange({ attempts: attempts + 1 });
      // On a desktop the editor fills the window, so bring the results into view.
      requestAnimationFrame(() =>
        boxRef.current?.querySelector(".results")?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }),
      );
      if (r.status === "pass") onPass({ hintsUsed, sawSolution, code: source });
    } catch (e) {
      ignoreDeclined(e);
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }, [ex, source, onPass, onChange, hintsUsed, sawSolution, attempts, replaying]);

  const runFree = async () => {
    if (busyRef.current) return wait("run");
    busyRef.current = true;
    try {
      if (!hasAgreed() && !(await askToRun())) return;
      setBusy("run");
      // "Run my tests" shows its output where "Run with my input" does.
      if (testsOnly) setShowConsole(true);
      // A JavaFX program keeps its clicks and typing while its code stays the same.
      const r = await runOnly(source, stdin, inputFiles, { events: eventsFor(source) });
      took(source, r);
      setFreeRun(r);
      setChecks((n) => n + 1);
    } catch (e) {
      ignoreDeclined(e);
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  // A press that waited: once the window's run is drawn (and no click of it took the lock again).
  useEffect(() => {
    if (!queued || replaying || busyRef.current) return;
    setQueued(null);
    void (queued === "check" ? check() : runFree());
  });

  const reset = () => {
    if (!confirm("Reset this challenge to its starting code? Your changes will be lost.")) return;
    setCode(ex.seed);
    setBlanks(blanksOf.map(() => ""));
    setResult(null);
    onChange({ code: ex.seed, blanks: blanksOf.map(() => "") });
  };

  // "Full window": the editor, its buttons and the results fill the window, for long programs (issue #27).
  const [wide, setWide] = useState(false);
  const expandRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!wide) return;
    const box = boxRef.current;
    // Everything else on the page can't be reached while the work fills the window.
    const behind: HTMLElement[] = [];
    for (let el: HTMLElement | null = box; el && el !== document.body; el = el.parentElement)
      for (const sib of el.parentElement?.children ?? [])
        if (sib !== el && sib instanceof HTMLElement && !sib.inert) {
          sib.inert = true;
          behind.push(sib);
        }
    box?.querySelector<HTMLElement>(".cm-content")?.focus();
    // Escape in the editor only lets the next Tab leave it, so there it doesn't close the window.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof Element && e.target.closest(".cm-editor"))) setWide(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      behind.forEach((el) => (el.inert = false));
      expandRef.current?.focus();
    };
  }, [wide]);

  // The task in the full window (issue #27): beside the editor on a wide screen, above it on a
  // narrow one, where the editor gives up the room it takes (--task-h). It can be hidden, and the
  // choice is remembered.
  const [taskOpen, setTaskOpen] = useState(readTaskOpen);
  const taskRef = useRef<HTMLDivElement>(null);
  const toggleTask = () => {
    setTaskOpen(!taskOpen);
    writeStored(WIDE_TASK_KEY, taskOpen ? "closed" : "open");
  };
  // Measured as soon as the task opens or hides, in the same step, so the editor is never laid out
  // at its old height with Check pushed off the screen; the observer follows what changes the
  // task's height later, such as a narrower window or an image that loads.
  useLayoutEffect(() => {
    const box = boxRef.current;
    const el = taskRef.current;
    if (!wide || !box || !el) return;
    const measure = () => box.style.setProperty("--task-h", `${el.offsetHeight + parseFloat(getComputedStyle(el).marginBottom || "0")}px`);
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => {
      seen.disconnect();
      box.style.removeProperty("--task-h");
    };
  }, [wide, taskOpen]);

  const wrongBlanks = isFill && result && result.status !== "pass" ? blanksOf.map((b, i) => !blankMatches(b, blanks[i])) : [];
  const waiting = status.state !== "ready";
  const unsupported = !engineSupported();
  const busyLabel = waiting ? (status.state === "loading" && status.stage !== "start" ? `Loading Java ${Math.round((status.loaded / Math.max(status.total, 1)) * 100)}%…` : "Starting Java…") : busy === "run" ? "Running…" : "Checking…";

  return (
    <div className={"workbench" + (wide ? " workbench-wide" : "") + (wide && task && taskOpen ? " task-beside" : "")} ref={boxRef} data-checks={checks} role={wide ? "dialog" : undefined} aria-modal={wide || undefined} aria-label={wide ? "Your code, full window" : undefined}
      // Filling in a blank starts the Java engine's download (the code editor does it itself).
      onFocus={(e) => e.target instanceof HTMLInputElement && e.target.classList.contains("blank") && engineIntent()}
      onPointerDown={(e) => e.target instanceof Element && e.target.closest("input.blank") && engineIntent()}
    >
      {wide && task && (
        <div className="wide-task" ref={taskRef}>
          <button type="button" className="linkish wide-task-toggle" aria-expanded={taskOpen} aria-controls="wide-task-body" onClick={toggleTask}>
            <ChevronDown className="icon" aria-hidden="true" /> {taskOpen ? "Hide the task" : "Show the task"}
          </button>
          <div id="wide-task-body" className="wide-task-body" hidden={!taskOpen}>
            {task}
          </div>
        </div>
      )}
      {unsupported ? <UnsupportedCard /> : askFirst && <DownloadCard what="Checking your code" />}
      {status.state === "error" && !unsupported && <EngineErrorCard message={status.message} />}
      {isFill ? (
        <FillCode
          template={ex.seed}
          values={blanks}
          wrong={wrongBlanks}
          autoFocus={false}
          onChange={(v) => {
            setBlanks(v);
            onChange({ blanks: v });
          }}
          onSubmit={check}
        />
      ) : (
        <FilesEditor
          value={code}
          onChange={(v) => {
            setCode(v);
            onChange({ code: v });
          }}
          onRun={check}
          diagnostics={result?.status === "compile-error" ? result.diagnostics : undefined}
        />
      )}
      <SymbolBar container={boxRef} />

      <div className="actions">
        <button type="button" className="btn btn-primary" id="check" onClick={check} aria-busy={busy === "check" || queued === "check" || undefined} aria-keyshortcuts="Control+Enter Meta+Enter" disabled={unsupported}>
          {busy === "check" ? (
            busyLabel
          ) : queued === "check" ? (
            "Waiting…"
          ) : (
            <>
              Check <kbd aria-hidden="true">Ctrl ↵</kbd>
            </>
          )}
        </button>
        {!isFill &&
          (testsOnly ? (
            <button
              type="button"
              className="btn"
              onClick={runFree}
              aria-busy={busy === "run" || queued === "run" || undefined}
              disabled={unsupported}
            >
              <Play className="icon" aria-hidden="true" /> {busy === "run" ? busyLabel : queued === "run" ? "Waiting…" : "Run my tests"}
            </button>
          ) : (
            <button type="button" className="btn" aria-expanded={showConsole} onClick={() => setShowConsole(!showConsole)} disabled={unsupported}>
              {showConsole ? "Hide my input" : "Run with my input"}
            </button>
          ))}
        <button type="button" className="btn btn-ghost" onClick={reset}>
          Reset
        </button>
        {!isFill && (
          <button type="button" className="btn btn-ghost expand-btn" ref={expandRef} onClick={() => setWide(!wide)}>
            {wide ? <Minimize2 className="icon" aria-hidden="true" /> : <Maximize2 className="icon" aria-hidden="true" />} {wide ? "Close full window" : "Full window"}
          </button>
        )}
      </div>

      {showConsole && (
        <div className="freerun">
          {!testsOnly && (
            <>
              <label className="lbl" htmlFor="stdin">
                Input (what the program reads)
              </label>
              <textarea id="stdin" className="stdin" rows={3} value={stdin} onChange={(e) => setStdin(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" />
              {inputFiles && <p className="muted small">The program can also read {Object.keys(inputFiles).join(" and ")}, as in the task.</p>}
              {checksGiveArgs && <p className="muted small">Run starts your program without command-line arguments: only the checks give it the arguments of the task.</p>}
              <button type="button" className="btn" onClick={runFree} aria-busy={busy === "run" || queued === "run" || undefined}>
                <Play className="icon" aria-hidden="true" /> {busy === "run" ? busyLabel : queued === "run" ? "Waiting…" : "Run"}
              </button>
            </>
          )}
          {freeRun && (
            <div className="results">
              {freeRun.status === "internal-error" ? (
                <div className="banner banner-fail">{freeRun.assetError ?? `The Java engine couldn't run this (${freeRun.internalError}). Try again.`}</div>
              ) : freeRun.status === "compile-error" ? (
                <DiagnosticList diagnostics={freeRun.diagnostics} raw={freeRun.javacOutput} multiFile={freeRun.multiFile} />
              ) : null}
              {windowSession && <WindowPanel session={windowSession} replaying={replaying} replay={replay} codeChanged={windowSession.code !== source} />}
              {freeRun.status === "ran" && (
                <>
                  <span className="lbl">Output</span>
                  {/* What the program printed and its error messages, in the order it wrote them. */}
                  <pre tabIndex={0} className="console">
                    {freeRun.run?.output || "(no output)"}
                  </pre>
                  {freeRun.note && <div className="t-note">{freeRun.note}</div>}
                  <WrittenFiles files={freeRun.written} />
                </>
              )}
            </div>
          )}
        </div>
      )}

      <p className="visually-hidden" role="status" aria-live="polite">
        {busy === "check" ? "Checking your code." : busy === "run" ? "Running your program." : queued ? `${queued === "check" ? "Your code is checked" : "Your program runs"} once the window's run for your click finishes.` : freeRun ? announceRun(freeRun) : result ? announce(result) : ""}
      </p>
      {result && <Results result={result} />}

      <HintsPanel
        hints={ex.hints}
        hintsUsed={hintsUsed}
        attempts={attempts}
        failing={!!result && result.status !== "pass"}
        onHint={(n) => onChange({ hintsUsed: n })}
        onShowSolution={() => onChange({ sawSolution: true })}
        solution={
          <>
            <div className="lbl">A solution (typing it in yourself helps it stick)</div>
            <CodeView code={ex.solution} label="Solution" />
            {isFill && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const answers = blanksOf.map((b) => b.answer);
                  setBlanks(answers);
                  onChange({ blanks: answers });
                }}
              >
                Fill the blanks for me
              </button>
            )}
          </>
        }
        report={() => ({ ...report, code: source, result: result ? announce(result) : undefined })}
      />
    </div>
  );
}
