import React, { useState } from "react";
import { attempt, go, page, useFamily } from "../store.js";
import { CheckCircle, Heart, Users, X } from "../components/Icons.jsx";
import { MiniLoad } from "../components/Load.jsx";
import { ErrorLine } from "../components/ui.jsx";

const CARDS = {
  paid_help: { title: "Get paid help", icon: Heart },
  remove_tasks: { title: "Drop it", icon: X },
  accept_split: { title: "Keep it", icon: CheckCircle },
  none: { title: "Talk first", icon: Users },
};

/** The only place anything is asked of anyone, and what was agreed before. */
export default function Decide() {
  const family = useFamily();
  const { decision, precedents, ledger } = family;
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{decision ? "Your family decides" : "Nothing to decide"}</h1>
        </div>
        {!decision && (
          <button type="button" className="btn btn-primary" onClick={() => go("plan")}>
            Back to the plan
          </button>
        )}
      </header>

      {decision && <Decision key={decision.id + decision.headline} decision={decision} family={family} />}

      <section className="section" aria-labelledby="agreed-title">
        <div className="section-head">
          <h2 id="agreed-title">Agreed so far</h2>
        </div>
        {precedents.length ? (
          <ul className="plain-list">
            {precedents.map((p) => (
              <li key={p.id}>
                <p className="agreed-rule">{p.text}</p>
                <p className="agreed-from">{p.provenance}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing yet.</p>
        )}
      </section>

      {ledger.length > 0 && (
        <details className="more section">
          <summary>Everything that changed</summary>
          <ul className="plain-list">
            {ledger.slice(0, 50).map((entry) => (
              <li key={entry.id}>
                <p className="agreed-rule">{entry.summary}</p>
                <p className="agreed-from">
                  {entry.who === "assistant" ? "By the agents. " : ""}
                  {entry.detail}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Decision({ decision, family }) {
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState("");
  const now = family.fairness;

  const choose = () => {
    const problem = attempt(() => page.decide(decision.id, picked + 1));
    setError(problem);
    // The plan is where the change can be seen.
    if (!problem) go("plan");
  };

  return (
    <article className="decision" aria-labelledby="decision-title">
      <h2 id="decision-title" className="decision-headline">
        {decision.headline}
      </h2>
      <p className="decision-lede">{decision.why}</p>

      <fieldset className="picks" style={{ "--picks": decision.options.length }}>
        <legend className="sr-only">Choose what to do</legend>
        {decision.options.map((option, index) => {
          const { title, icon: Icon } = CARDS[option.effect.kind];
          const after = decision.previews[index];
          const changes = after.spread_pct !== now.spread_pct;
          return (
            <label key={option.label} className="pick">
              <input type="radio" name="decision" checked={picked === index} onChange={() => setPicked(index)} />
              <span className="crew-icon">
                <Icon size={24} />
              </span>
              <strong>{title}</strong>
              <span className="pick-change">
                <MiniLoad burdens={now.burdens} />
                {changes && (
                  <>
                    <span aria-hidden="true">→</span>
                    <MiniLoad burdens={after.burdens} />
                  </>
                )}
              </span>
              <span className={`pick-gap ${after.spread_pct < now.spread_pct ? "is-better" : ""}`}>
                {changes ? `${now.spread_pct}% to ${after.spread_pct}% gap` : `${now.spread_pct}% gap, no change`}
              </span>
              <small>
                {option.effect.task_ids.length ? `${option.label}.` : option.consequence}
              </small>
            </label>
          );
        })}
      </fieldset>

      <ErrorLine error={error} />
      <div className="decision-actions">
        <button type="button" className="btn btn-primary" disabled={picked === null} onClick={choose}>
          {picked === null ? "Pick one" : CARDS[decision.options[picked].effect.kind].title}
        </button>
      </div>
    </article>
  );
}
