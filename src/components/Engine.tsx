// The Java engine's status in the header, and the card that asks before downloading it.
import { useEffect, useState, useSyncExternalStore } from "react";
import { CircleCheck, Download, TriangleAlert } from "lucide-react";
import { downloadMegabytes, engineCached, engineSupported, ensureEngine, getEngineStatus, mayAutoDownload, mobileData, subscribeEngine, type EngineStatus } from "../engine/client";
import { getState, patchSettings, useStore } from "../state/store";

export function useEngineStatus(): EngineStatus {
  return useSyncExternalStore(subscribeEngine, getEngineStatus, getEngineStatus);
}

const percent = (s: Extract<EngineStatus, { state: "loading" }>) => Math.round((s.loaded / Math.max(s.total, 1)) * 100);

/** A small status pill: shown once the engine starts loading. */
export function EngineBadge() {
  const s = useEngineStatus();
  if (s.state === "idle") return null;
  if (s.state === "ready")
    return (
      <span className="pill pill-ready" title="The Java compiler and virtual machine are running in this browser">
        <span className="live-dot" aria-hidden="true" /> Java ready
      </span>
    );
  if (s.state === "error")
    return (
      <span className="pill pill-error" title={s.message}>
        <TriangleAlert className="icon" aria-hidden="true" /> Java engine error
      </span>
    );
  const p = s.stage === "start" ? 100 : percent(s);
  return (
    <span className="pill pill-loading">
      <span className="pill-bar" style={{ width: `${p}%` }} aria-hidden="true" />
      <span className="pill-text">{s.stage === "start" ? "Starting Java" : `Loading Java ${p}%`}</span>
    </span>
  );
}

/** Resolves once the page has loaded and the browser is idle, so starting the engine doesn't slow the page down. */
function afterLoad(): Promise<void> {
  return new Promise((resolve) => {
    const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(() => resolve(), { timeout: 2000 }) : setTimeout(resolve, 200));
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  });
}

/**
 * The engine is downloaded only when it's needed (about 15 MB, which would otherwise slow every
 * lesson's first load): on the first Check or Run (they start it themselves, through compile), or
 * as soon as the learner starts working in the editor (engineIntent, so the download runs while
 * they type). An engine already saved in this browser costs no data, so it starts after the page
 * has loaded, and works offline. Returns true while the page should ask first instead, when the
 * download could cost mobile data and the learner hasn't allowed it.
 */
export function useEngineAutoload(): boolean {
  const allow = useStore((s) => s.settings.mobileData);
  const status = useEngineStatus();
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (status.state !== "idle") {
      setAsk(false);
      return;
    }
    let live = true;
    afterLoad()
      .then(async () => {
        if (!engineSupported()) return "none" as const;
        if (await engineCached()) return "start" as const;
        return (await mayAutoDownload(allow)) ? ("none" as const) : ("ask" as const);
      })
      .then((what) => {
        if (!live) return;
        if (what === "start") ensureEngine();
        setAsk(what === "ask");
      });
    return () => {
      live = false;
    };
  }, [allow, status.state]);
  return ask;
}

/**
 * The learner started working in the editor (a tap or the focus inside it): start the download
 * now, unless it could cost mobile data they haven't allowed (then the page asks, and Check still
 * starts it).
 */
export function engineIntent() {
  if (getEngineStatus().state !== "idle" || !engineSupported()) return;
  void mayAutoDownload(getState().settings.mobileData).then((ok) => {
    if (ok && getEngineStatus().state === "idle") ensureEngine();
  });
}

/** Starts the engine and moves focus to the Check button, since the pressed button goes away. */
function startAndFocusCheck() {
  ensureEngine();
  requestAnimationFrame(() => document.getElementById("check")?.focus());
}

/** Asks before the one-time download when the learner may be on mobile data. */
export function DownloadCard({ what, now = "read the lesson now", button = "Check" }: { what: string; now?: string; button?: string }) {
  const allow = useStore((s) => s.settings.mobileData);
  const [mb, setMb] = useState<number | null>(null);
  useEffect(() => {
    downloadMegabytes().then(setMb);
  }, []);
  const size = mb ? `${mb} MB` : "about 15 MB";
  const data = mobileData();
  return (
    <section className="card data-card" aria-labelledby="dl-h">
      <h2 id="dl-h" className="h3">
        <Download className="icon" aria-hidden="true" /> Download the Java engine?
      </h2>
      <p>
        {what} needs the Java compiler and virtual machine, which run on your device: a one-time download of {size}. After that they're saved in this browser and work offline.
      </p>
      <p className="muted small">{data === "yes" ? "Your browser says you're on mobile data." : "Your browser can't tell whether you're on Wi-Fi or mobile data."} You can {now} and download on Wi-Fi later; pressing {button} also starts the download.</p>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={startAndFocusCheck}>
          Download now ({size})
        </button>
        <label className="inline-check small">
          <input type="checkbox" checked={allow} onChange={(e) => patchSettings({ mobileData: e.target.checked })} /> Always download without asking
        </label>
      </div>
    </section>
  );
}

/** Shown instead of the editor's buttons when this browser can't run the engine. */
export function UnsupportedCard() {
  return (
    <section className="card data-card" aria-labelledby="unsup-h">
      <h2 id="unsup-h" className="h3">
        <TriangleAlert className="icon" aria-hidden="true" /> This browser can't run the Java engine
      </h2>
      <p>The engine needs WebAssembly features that recent versions of Chrome, Edge, Firefox and Safari have (garbage collection and exception handling). Updating the browser, or opening this page in another one, should fix it. You can still read every lesson here.</p>
    </section>
  );
}

export function EngineErrorCard({ message }: { message: string }) {
  return (
    <div className="banner banner-fail" role="alert">
      <span>The Java engine couldn't start: {message}.</span>
      <button type="button" className="btn" onClick={startAndFocusCheck}>
        Try again
      </button>
    </div>
  );
}

export function EngineReadyNote() {
  return (
    <span className="muted small">
      <CircleCheck className="icon ic-good" aria-hidden="true" /> Java is ready
    </span>
  );
}
