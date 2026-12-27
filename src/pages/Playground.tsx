import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Link2, Play, RotateCcw } from "lucide-react";
import FilesEditor from "../components/FilesEditor";
import SymbolBar from "../components/SymbolBar";
import { DiagnosticList, WrittenFiles } from "../components/Results";
import { DownloadCard, EngineErrorCard, UnsupportedCard, useEngineAutoload, useEngineStatus } from "../components/Engine";
import { engineSupported } from "../engine/client";
import { runOnly, type FreeRun } from "../grader/grade";
import { WindowPanel, useWindowSession } from "../components/WindowView";
import SampleImages, { sampleAssets, sampleFiles } from "../components/SampleImages";
import { askToRun, hasAgreed, ignoreDeclined } from "../lib/may-run";
import { decodeShare, encodeShare } from "../lib/share";
import { CONTACT, reportProgramUrl } from "../lib/site";
import { useTitle } from "../lib/title";
import { PLAYGROUND_KEY as KEY } from "../state/store";
import { readStored, writeStored } from "../lib/storage";

const EXAMPLE = `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        System.out.println("What is your name?");
        String name = scanner.nextLine();
        System.out.println("Hello, " + name + "!");
    }
}
`;

/** `samples`: the sample images (content/assets) in the program's folder, by name. */
type Saved = { code: string; stdin: string; samples: string[] };

/** The names of known sample images, from saved or shared data. */
const knownSamples = (v: unknown) => (Array.isArray(v) ? v.filter((n): n is string => typeof n === "string" && sampleAssets.has(n)) : []);

function loadSaved(): Saved {
  try {
    const s = JSON.parse(readStored(KEY) ?? "null");
    if (s && typeof s.code === "string") return { code: s.code, stdin: typeof s.stdin === "string" ? s.stdin : "", samples: knownSamples(s.samples) };
  } catch {
    /* ignore */
  }
  return { code: EXAMPLE, stdin: "Ada\n", samples: [] };
}

function save(s: Saved) {
  // savedAt: a transfer keeps the program saved later (src/lib/transfer.ts).
  writeStored(KEY, JSON.stringify({ ...s, savedAt: Date.now() }));
}

const playgroundUrl = () => new URL(location.pathname, location.origin).href;

function announce(r: FreeRun): string {
  if (r.status === "compile-error") return "It didn't compile. The errors are listed below.";
  if (r.status === "internal-error") return r.assetError ?? "The Java engine couldn't run this. Try again.";
  const files = r.written?.length ? ` and the ${r.written.length === 1 ? "file" : "files"} it wrote` : "";
  if (!r.note) return `The program finished. Its output${files} ${files ? "are" : "is"} below.`;
  // It ended normally but printed an error (an event handler's exception, or on System.err).
  if (r.run && r.run.exitCode === 0 && !r.run.timedOut && !r.run.truncated) return `The program finished but printed an error. The output${files} and an explanation are below.`;
  return `The program stopped with a problem. The output${files} and an explanation are below.`;
}

function ReportProgram({ link }: { link: string }) {
  const text = "Report this program";
  if (CONTACT) return <a href={reportProgramUrl(link)}>{text}</a>;
  return (
    <a href={reportProgramUrl(link)} target="_blank" rel="noopener noreferrer">
      {text}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}

/** Write and run any Java program, with your own input; share it as a link. */
export default function Playground() {
  useTitle("Playground");
  const [code, setCode] = useState(() => loadSaved().code);
  const [stdin, setStdin] = useState(() => loadSaved().stdin);
  const [samples, setSamples] = useState(() => loadSaved().samples);
  // Opened from a share link: the learner's own saved program stays untouched until they edit the code.
  const [shared, setShared] = useState(false);
  // The code that came with the link: a window it drew is still the shared program's after an edit, until the next run.
  const [sharedCode, setSharedCode] = useState<string | null>(null);
  // That link's address, for "Report this program" (shown only with the notice).
  const [sharedLink, setSharedLink] = useState("");
  const [shareError, setShareError] = useState("");
  const [result, setResult] = useState<FreeRun | null>(null);
  const [busy, setBusy] = useState(false);
  // Run was pressed while the window ran the program again for a click: it runs once that run ends.
  const [queued, setQueued] = useState(false);
  const [runs, setRuns] = useState(0);
  const [link, setLink] = useState("");
  const [status, setStatus] = useState("");
  // What screen readers hear; the region is always on the page so every change is announced.
  const [live, setLive] = useState("");
  const engine = useEngineStatus();
  const askFirst = useEngineAutoload();
  const { hash, pathname, search } = useLocation();
  const navigate = useNavigate();
  const boxRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const busyRef = useRef(false);
  const sharedRef = useRef(false);
  sharedRef.current = shared;
  // A JavaFX program's window: each click in it runs the program again (the output below is the latest run's).
  const showReplay = useCallback((r: FreeRun) => {
    setResult(r);
    setRuns((n) => n + 1);
  }, []);
  const fx = useWindowSession(busyRef, showReplay);
  const { eventsFor, took, reset: forgetWindow, stamp, isCurrent } = fx;
  // Another program in the editor: its window, and a Run waiting for the window's run, are forgotten.
  const resetWindow = useCallback(() => {
    forgetWindow();
    setQueued(false);
    setStatus("");
  }, [forgetWindow]);

  const showOwn = useCallback(() => {
    const s = loadSaved();
    setCode(s.code);
    setStdin(s.stdin);
    setSamples(s.samples);
    setShared(false);
    setSharedCode(null);
    // What the shared program printed and drew goes with it.
    setResult(null);
    resetWindow();
  }, [resetWindow]);

  // Counts share links opened (and closed): only the latest one's program is shown when it's read.
  const shareGen = useRef(0);
  useEffect(() => () => void shareGen.current++, []);
  const openShare = useCallback(
    (h: string) => {
      const g = ++shareGen.current;
      setShareError("");
      decodeShare(h).then(
        (p) => {
          if (g !== shareGen.current || !p) return;
          setCode(p.code);
          setStdin(p.stdin);
          setSamples(knownSamples(p.samples));
          setShared(true);
          // Only what decodeShare read: base64url text after the page's own address.
          setSharedLink(playgroundUrl() + h);
          setSharedCode(p.code);
          setResult(null);
          resetWindow();
          setLive("You opened a shared program. Java Arena didn't write or check it, so read it before you run it, and don't type passwords or personal details into it. Your own playground program is still saved.");
        },
        () => g === shareGen.current && setShareError("This share link is damaged or too big, so it couldn't be opened. Your own program is shown instead."),
      );
    },
    [resetWindow],
  );

  // A share link can arrive at any time: on load, pasted into this tab, or with Back and Forward.
  // Without one, the learner's own program is shown (for example after "Playground" in the menu).
  useEffect(() => {
    if (!hash || hash === "#") {
      shareGen.current++;
      setShareError("");
      if (sharedRef.current) showOwn();
      return;
    }
    openShare(hash);
  }, [hash, showOwn, openShare]);
  // The browser's own event for a link pasted into this tab (or Back and Forward between links).
  // The router's hash alone can miss one: it updates in a transition, so "Back to my program" (which
  // drops the hash) and the same link pasted right after can reach this page as one render with the
  // hash unchanged, and the effect above wouldn't run again.
  useEffect(() => {
    const onHash = () => {
      if (location.hash && location.hash !== "#") openShare(location.hash);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [openShare]);

  const dropHash = () => navigate({ pathname, search }, { replace: true });

  /** `own`: this is the learner's program now (the Example button), whatever its code. */
  const edit = (next: Partial<Saved>, own = false) => {
    const s = { code, stdin, samples, ...next };
    if (next.code !== undefined) setCode(next.code);
    if (next.stdin !== undefined) setStdin(next.stdin);
    if (next.samples !== undefined) setSamples(next.samples);
    // Changing a shared program's code makes it this learner's own. With only its input or images
    // changed it's still the shared one: the notice stays, and the learner's own program stays saved.
    if (shared) {
      if (!own && (next.code === undefined || next.code === sharedCode)) return;
      setShared(false);
      if (own) setSharedCode(null);
      dropHash();
    }
    save(s);
  };

  const run = useCallback(async () => {
    if (busyRef.current) {
      // The window is running the program again for a click: Run waits for it (the effect below).
      if (fx.replaying && !queued) {
        setQueued(true);
        setStatus("Your program runs once the window's run for your click finishes.");
        setLive("Your program runs once the window's run for your click finishes.");
      }
      return;
    }
    busyRef.current = true;
    const g = stamp();
    try {
      if (!hasAgreed() && !(await askToRun())) return;
      setBusy(true);
      setStatus("");
      setLive("Running your program.");
      // A JavaFX program keeps its clicks and typing while its code stays the same.
      // The sample images in its folder come from the site (the grader fetches them).
      const r = await runOnly(code, stdin, sampleFiles(samples), { events: eventsFor(code) });
      // Example, a share link or "Back to my program" while it ran: this result is the old program's.
      if (!isCurrent(g)) return;
      took(code, r);
      setResult(r);
      setRuns((n) => n + 1);
      setLive(announce(r));
    } catch (e) {
      // Refused after all (the saved answer was cleared while it compiled): nothing ran, so nothing is said.
      setLive("");
      ignoreDeclined(e);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [code, stdin, samples, eventsFor, took, stamp, isCurrent, fx.replaying, queued]);

  // A Run that waited: once the window's run is drawn (and no click of it took the lock again).
  useEffect(() => {
    if (!queued || fx.replaying || busyRef.current) return;
    setQueued(false);
    void run();
  }, [queued, fx.replaying, run]);

  const tell = (msg: string) => {
    setStatus(msg);
    setLive(msg);
  };

  const share = async () => {
    let part: string;
    try {
      part = await encodeShare({ code, stdin, samples });
    } catch {
      setLink("");
      tell("This program and its input are too big for a link.");
      return;
    }
    const url = playgroundUrl() + "#" + part;
    setLink(url);
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: "A Java program", url });
        tell("Shared.");
        return;
      } catch {
        /* cancelled: the link is still shown below */
      }
    }
    const what = samples.length ? "this program, its input and its sample images" : "this program and its input";
    try {
      await navigator.clipboard.writeText(url);
      tell(`Link copied. Anyone who opens it sees ${what}.`);
    } catch {
      tell(`Copy the link below. Anyone who opens it sees ${what}.`);
    }
  };

  const waiting = engine.state !== "ready";
  const unsupported = !engineSupported();
  // What the program printed and its error messages, in the order it wrote them.
  const out = result?.status === "ran" ? (result.run?.output ?? "") : "";

  return (
    <div className="playground">
      <div className="page-head">
        <h1 ref={headingRef} tabIndex={-1}>
          Playground
        </h1>
        <p className="muted">Write any Java program and run it with your own input. It runs on your device with the real javac 21, and it's saved in this browser.</p>
      </div>
      {shared && (
        <div className="banner banner-info">
          <p>
            <strong>You opened a shared program.</strong> Java Arena didn't write or check it, so read it before you run it, and don't type passwords or personal details into it. See <Link to="/terms/">Terms and privacy</Link>. Does it break the rules? <ReportProgram link={sharedLink} />. Your own playground program is still saved; changing this one's code replaces it.
          </p>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              showOwn();
              dropHash();
              // The banner (and this button) goes away: keep the keyboard focus on the page.
              headingRef.current?.focus();
              setLive("Your own program is back in the editor.");
            }}
          >
            Back to my program
          </button>
        </div>
      )}
      {shareError && (
        <p className="banner banner-fail" role="alert">
          {shareError}
        </p>
      )}
      <div className="workbench" ref={boxRef} data-checks={runs}>
        {unsupported ? <UnsupportedCard /> : askFirst && <DownloadCard what="Running programs" now="write your program now" button="Run" />}
        {engine.state === "error" && !unsupported && <EngineErrorCard message={engine.message} />}
        <FilesEditor value={code} onChange={(v) => edit({ code: v })} onRun={run} diagnostics={result?.status === "compile-error" ? result.diagnostics : undefined} minHeight="16rem" label="Java code editor" runAction="runs the program" canAddFiles />
        <SymbolBar container={boxRef} />
        <label className="lbl" htmlFor="pg-stdin">
          Input (what the program reads)
        </label>
        <textarea id="pg-stdin" className="stdin" rows={3} value={stdin} onChange={(e) => edit({ stdin: e.target.value })} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" />
        <SampleImages names={samples} onChange={(names) => edit({ samples: names })} say={setLive} />
        <div className="actions">
          <button type="button" className="btn btn-primary" id="check" onClick={run} aria-busy={busy || queued || undefined} aria-keyshortcuts="Control+Enter Meta+Enter" disabled={unsupported}>
            {queued && !busy ? (
              "Waiting…"
            ) : busy ? (
              waiting ? (
                "Starting Java…"
              ) : (
                "Running…"
              )
            ) : (
              <>
                <Play className="icon" aria-hidden="true" /> Run <kbd aria-hidden="true">Ctrl ↵</kbd>
              </>
            )}
          </button>
          <button type="button" className="btn" onClick={share}>
            <Link2 className="icon" aria-hidden="true" /> Share
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              if (!confirm("Replace your program with the example?")) return;
              edit({ code: EXAMPLE, stdin: "Ada\n" }, true);
              setResult(null);
              resetWindow();
            }}
          >
            <RotateCcw className="icon" aria-hidden="true" /> Example
          </button>
        </div>
        {link && (
          <div className="share-box">
            <label className="lbl" htmlFor="pg-link">
              Share link
            </label>
            <input id="pg-link" className="share-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          </div>
        )}
        <p className="visually-hidden" role="status" aria-live="polite">
          {live}
        </p>
        {status && <p className="small muted">{status}</p>}
        {result && (
          <div className="results">
            {result.status === "internal-error" ? (
              <div className="banner banner-fail">{result.assetError ?? `The Java engine couldn't run this (${result.internalError}). Try again.`}</div>
            ) : result.status === "compile-error" ? (
              <>
                <div className="banner banner-fail">
                  <span>It didn't compile</span>
                </div>
                <DiagnosticList diagnostics={result.diagnostics} raw={result.javacOutput} multiFile={result.multiFile} />
              </>
            ) : null}
            {fx.session && <WindowPanel session={fx.session} replaying={fx.replaying} replay={fx.replay} codeChanged={fx.session.code !== code} shared={fx.session.code === sharedCode} />}
            {result.status === "ran" && (
              <>
                <span className="lbl">Output</span>
                <pre tabIndex={0} className="console">
                  {out || "(no output)"}
                </pre>
                {result.note && <div className="t-note">{result.note}</div>}
                {result.run && <div className="muted small">Exit code {result.run.exitCode ?? "none"}</div>}
                <WrittenFiles files={result.written} />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
