import React, { useState } from "react";
import { attempt, go, page, useFamily } from "../store.js";
import { ErrorLine, FairnessBar, useToast } from "../components/ui.jsx";

/** The only place anything is asked of anyone, and what was agreed before. */
export default function Decide() {
  const family = useFamily();
  const { decision, precedents, ledger } = family;
  const [toast, say] = useToast();
  return (
    <div className="page page-narrow">
      {toast}
      <header className="page-head">
        <div>
          <h1>{decision ? "Needs you" : "Nothing needs you"}</h1>
          <p>{decision ? "One decision for your family." : "If the plan needs a choice only your family can make, it shows up here."}</p>
        </div>
        {!decision && (
          <button type="button" className="btn btn-primary" onClick={() => go("plan")}>
            Back to the plan
          </button>
        )}
      </header>

      {decision && <Decision key={decision.id + decision.headline} decision={decision} family={family} say={say} />}

      <section className="section" aria-labelledby="agreed-title">
        <div className="section-head">
          <h2 id="agreed-title">What you have agreed</h2>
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
          <p className="muted">Nothing yet. Your family's decisions are kept here, with who made them and when.</p>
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
                  {entry.who === "assistant" ? "Through the assistant. " : ""}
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

function Decision({ decision, family, say }) {
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState("");
  const now = family.fairness;
  const after = picked === null ? null : decision.previews[picked];

  const choose = () => {
    const { label } = decision.options[picked];
    const problem = attempt(() => page.decide(decision.id, picked + 1));
    setError(problem);
    if (!problem) say(`Decided: ${label}`);
  };

  return (
    <article className="decision" aria-labelledby="decision-title">
      <h2 id="decision-title" className="decision-headline">
        {decision.headline}
      </h2>
      <p className="decision-lede">{decision.why}</p>

      <fieldset className="options">
        <legend className="sr-only">Choose what to do</legend>
        {decision.options.map((option, index) => {
          const spread = decision.previews[index].spread_pct;
          return (
            <label key={option.label} className="option">
              <input type="radio" name="decision" checked={picked === index} onChange={() => setPicked(index)} />
              <span>
                <strong>{option.label}</strong>
                <small>{option.consequence}</small>
              </span>
              {spread < now.spread_pct && (
                <span className="option-effect is-better">
                  {now.spread_pct}% to {spread}% apart
                </span>
              )}
            </label>
          );
        })}
      </fieldset>

      <div className="compare" aria-live="polite">
        <CompareRow title="Now" fairness={now} />
        {after && <CompareRow title="After this" fairness={after} />}
      </div>

      <ErrorLine error={error} />
      <div className="decision-actions">
        <button type="button" className="btn btn-primary" disabled={picked === null} onClick={choose}>
          Choose this
        </button>
        {picked === null && <span className="muted small">Pick an option to see what it would change.</span>}
      </div>
    </article>
  );
}

function CompareRow({ title, fairness }) {
  return (
    <div className="compare-row">
      <span>{title}</span>
      <FairnessBar burdens={fairness.burdens} height={14} />
      <span className={`compare-spread ${fairness.proportional ? "is-even" : ""}`}>{fairness.spread_pct}% apart</span>
    </div>
  );
}
