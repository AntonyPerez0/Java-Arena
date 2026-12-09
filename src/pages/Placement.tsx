// The placement quiz: one question per module, in course order. The first question missed shows
// where to start, and the modules before it are skipped, which also unlocks their drills. The result
// is saved with the progress as soon as the last question is answered (src/lib/placement.ts), so
// it is still there after a reload; the page then shows it above the quiz.
import { useEffect, useLayoutEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, X } from "lucide-react";
import { moduleById, modules, modulePath, plan, stepPath } from "../content";
import { useDrills } from "../content/drills";
import { update, useStore } from "../state/store";
import { placementResult, savedPlacement, withPlacement } from "../lib/placement";
import { Rep } from "../practice/Reps";
import { useTitle } from "../lib/title";
import ExtraTag from "../components/ExtraTag";

type Answer = { ok: boolean; given: string };

const nModules = (n: number) => `${n} ${n === 1 ? "module" : "modules"}`;

export default function Placement() {
  useTitle("Placement quiz");
  const set = useDrills();
  const placed = useStore((s) => s.placed);
  const [phase, setPhase] = useState<"intro" | "quiz" | "done">("intro");
  const [answers, setAnswers] = useState<Answer[]>([]);
  const questions = set && set !== "error" ? set.placement : [];
  const first = modules[0];
  const i = answers.length;

  // An answer counts for the question it was given on: a second tap before the next question
  // shows is ignored instead of replacing an answer.
  const record = (index: number, a: Answer) => {
    setAnswers((prev) => (prev.length === index ? [...prev, a] : prev));
  };
  // After each answer the focus moves to the next question's heading (or the result's), so screen
  // readers say which question it is. In the same commit as the new question, after its answer box
  // took the focus (autoFocus), so nothing typed into the new box can be cut off by it: a frame later,
  // it could land between a fast learner's (or a test's) typing and their Enter, and lose the answer.
  useLayoutEffect(() => {
    if (phase === "quiz" && i > 0) document.getElementById("quiz-h")?.focus();
  }, [i, phase]);
  // The result is saved here, when the last question is answered, and not by a button on the
  // result page: a learner who reloads, or goes straight to the module, has it all the same.
  useEffect(() => {
    if (phase !== "quiz" || !questions.length || answers.length < questions.length) return;
    const { skip } = placementResult(modules, questions, answers);
    update((s) => withPlacement(s, skip, Date.now()));
    setPhase("done");
  }, [answers.length, questions.length, phase]);

  if (set === undefined) return <Intro loading />;
  if (set === "error" || !questions.length)
    return (
      <div className="narrow">
        <h1>Placement quiz</h1>
        <p className="banner banner-fail" role="alert">
          The questions couldn't be loaded. Check the connection and reload the page.
        </p>
      </div>
    );

  if (phase === "intro") {
    const saved = savedPlacement(modules, placed);
    return (
      <Intro count={questions.length}>
        {saved && (
          <div className="card placement-saved">
            <h2 className="h3">Your starting point</h2>
            <p>
              {saved.start ? (
                <>
                  Your last quiz put your start at <b>{saved.start.title}</b>
                  <ExtraTag module={saved.start} />, and the {nModules(saved.skipped.length)} before it {saved.skipped.length === 1 ? "is" : "are"} marked as skipped.
                </>
              ) : (
                <>Your last quiz skipped all {nModules(saved.skipped.length)}.</>
              )}{" "}
              Skipped modules stay open on the course page, and their drills are in Deathmatch.
            </p>
            <div className="actions">
              {saved.start ? (
                <Link className="btn btn-primary btn-lg" to={modulePath(saved.start)}>
                  Go to {saved.start.title}
                </Link>
              ) : (
                <Link className="btn btn-primary btn-lg" to="/deathmatch/">
                  Go to Deathmatch
                </Link>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => update((s) => withPlacement(s, [], Date.now()))}>
                Stop skipping them
              </button>
            </div>
          </div>
        )}
        <div className="actions">
          <button type="button" className={"btn btn-lg" + (saved ? "" : " btn-primary")} onClick={() => setPhase("quiz")}>
            {saved ? "Take the quiz again" : "Start the quiz"}
          </button>
          {first && !saved && (
            <Link className="btn btn-lg" to={stepPath(first, first.steps[0])}>
              I'm new: start with lesson 1
            </Link>
          )}
        </div>
      </Intro>
    );
  }

  if (phase === "quiz" && i < questions.length) {
    const q = questions[i];
    return (
      <div className="narrow">
        <h1 className="h2" id="quiz-h" tabIndex={-1}>
          Question {i + 1} of {questions.length}
        </h1>
        <div className="bar" aria-hidden="true">
          <div style={{ width: `${(i / questions.length) * 100}%` }} />
        </div>
        <p className="muted small">
          Topic: {moduleById.get(q.module)?.title}
          <ExtraTag module={moduleById.get(q.module)} />
        </p>
        <Rep key={q.id} drill={q} onAnswer={(given, ok) => record(i, { ok, given })} />
        <div className="actions">
          <button type="button" className="btn btn-ghost" onClick={() => record(i, { ok: false, given: "(skipped)" })}>
            I don't know this yet
          </button>
        </div>
      </div>
    );
  }

  const r = placementResult(modules, questions, answers);
  const right = answers.filter((a) => a.ok).length;
  // Saved already (see the effect above); the learner can still take the skips back, and set them again.
  const skipping = r.skip.length > 0 && r.skip.every((id) => placed.includes(id));
  return (
    <div className="narrow">
      <div className="page-head">
        <h1 id="quiz-h" tabIndex={-1}>
          Your starting point
        </h1>
        <p>
          You got {right} of {questions.length} right.{" "}
          {r.start ? (
            <>
              Start at <b>{r.start.title}</b>
              <ExtraTag module={r.start} />
              {r.skip.length ? `, skipping the ${nModules(r.skip.length)} before it.` : "."}
            </>
          ) : (
            modules.length === plan.length
              ? "You know everything the site teaches. Deathmatch has drills for every module."
              : "You know everything the site teaches so far. The next modules come in later updates; until then, Deathmatch has drills for every module."
          )}
        </p>
      </div>
      <ol className="placement-results">
        {questions.map((q, k) => (
          <li key={q.id} className={answers[k]?.ok ? "ok" : "miss"}>
            <span className="res-icon">{answers[k]?.ok ? <Check className="icon" aria-hidden="true" /> : <X className="icon" aria-hidden="true" />}</span> {moduleById.get(q.module)?.title}
            <ExtraTag module={moduleById.get(q.module)} />
            <span className="visually-hidden">{answers[k]?.ok ? ": right" : ": missed"}</span>
          </li>
        ))}
      </ol>
      <div className="actions">
        {r.start ? (
          <Link className="btn btn-primary btn-lg" to={modulePath(r.start)}>
            Go to {r.start.title}
          </Link>
        ) : (
          <Link className="btn btn-primary btn-lg" to="/deathmatch/">
            Go to Deathmatch
          </Link>
        )}
        {r.skip.length > 0 &&
          (skipping ? (
            <button type="button" className="btn btn-lg" onClick={() => update((s) => withPlacement(s, [], Date.now()))}>
              Don't skip {r.skip.length === 1 ? "it" : "them"}
            </button>
          ) : (
            <button type="button" className="btn btn-lg" onClick={() => update((s) => withPlacement(s, r.skip, Date.now()))}>
              Skip {nModules(r.skip.length)} and unlock their drills
            </button>
          ))}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setAnswers([]);
            setPhase("quiz");
          }}
        >
          Take it again
        </button>
      </div>
      <p role="status">
        {skipping
          ? "Saved. The skipped modules stay open on the course page if you want to review them, and their drills are now in Deathmatch."
          : r.skip.length
            ? "Saved. No module is skipped now."
            : ""}
      </p>
    </div>
  );
}

function Intro({ count, loading, children }: { count?: number; loading?: boolean; children?: React.ReactNode }) {
  return (
    <div className="narrow">
      <div className="page-head">
        <h1>Placement quiz</h1>
        <p>Already know some Java? {loading ? "Answer a few quick questions" : `Answer ${count} quick questions`}, one for each module{modules.length === plan.length ? "" : " written so far"}. The first one you miss shows where to start, and the modules before it are marked as skipped, which you can undo.</p>
        <p className="muted small">Take your time and don't guess: a wrong answer only means starting a little earlier, while a lucky guess could skip something you need. You can take it again at any time.</p>
      </div>
      {loading ? <p className="muted">Loading the questions…</p> : children}
    </div>
  );
}
