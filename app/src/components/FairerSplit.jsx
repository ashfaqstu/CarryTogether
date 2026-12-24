import React from "react";
import { attempt, go, openChat, page, useFamily } from "../store.js";
import { CloseButton, Dialog } from "./ui.jsx";

/** The best swaps the fairness engine can find by itself, before anyone agrees to them. */
export default function FairerSplit({ onClose, say }) {
  const family = useFamily();
  const { fairness, decision } = family;
  const [{ moves, check, version }] = React.useState(() => {
    const found = page.suggestMoves();
    return { moves: found, check: found.length ? page.checkMoves(found) : null, version: page.agentView().version };
  });

  const apply = () => {
    const problem = attempt(() => page.applyMoves(moves, version));
    say(problem || `Moved ${moves.length} task${moves.length === 1 ? "" : "s"}`);
    onClose();
  };

  return (
    <Dialog label="A fairer split" onClose={onClose}>
      <div className="overlay-head">
        <h2>{check ? "A fairer split" : fairness.proportional ? "This is already fair" : "No swap makes this fairer"}</h2>
        <CloseButton onClose={onClose} />
      </div>
      {check ? (
        <div className="stack">
          <p className="muted">
            Inside everyone's limits, {check.moves.length === 1 ? "this move takes" : "these moves take"} the gap from {check.gap_before_pct}% to{" "}
            {check.gap_after_pct}%.
          </p>
          <ul className="plain-list moves">
            {check.moves.map((m) => (
              <li key={m.task + m.date}>
                <strong>{m.task}</strong>
                <span>
                  {m.from} to {m.to}
                </span>
              </li>
            ))}
          </ul>
          <ul className="voices">
            {check.each_agent_says.map((v) => (
              <li key={v.name} className={v.objects ? "is-objecting" : undefined}>
                <strong>{v.name}'s agent</strong> {v.says}
              </li>
            ))}
          </ul>
          {!check.fair && <p className="notice">It is still over the {fairness.tolerance_pct}% your family allows, so there is also a decision to make.</p>}
          <div className="row-actions is-end">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Leave it
            </button>
            <button type="button" className="btn btn-primary" onClick={apply}>
              Make {moves.length === 1 ? "this move" : "these moves"}
            </button>
          </div>
        </div>
      ) : (
        <div className="stack">
          <p className="muted">
            {fairness.proportional
              ? `Everyone is within ${fairness.tolerance_pct}% of an even share, measured against what they can carry.`
              : "Every swap that respects everyone's limits was tried. What is left is a choice only your family can make."}
          </p>
          <div className="row-actions is-end">
            {decision && !fairness.proportional ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onClose();
                  go("decide");
                }}
              >
                See the options
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  onClose();
                  openChat();
                }}
              >
                Ask the agents
              </button>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
