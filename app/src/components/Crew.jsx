import React from "react";
import { CREW, useCrew } from "../crew.js";
import { Check, FileText, Scale, Sparkles, X } from "./Icons.jsx";

const ICONS = { care_coordinator: Sparkles, fairness_negotiator: Scale, decision_keeper: FileText };

/** The three agents, lit up by what they are really doing. */
export default function Crew({ still = false }) {
  const live = useCrew();
  const crew = still ? { agents: {}, steps: [], running: false } : live;
  return (
    <section className={`crew ${crew.running ? "is-running" : ""}`} aria-label="The agents">
      <ol className="crew-list">
        {CREW.map(({ id, name, does }) => {
          const Icon = ICONS[id];
          const { status = "idle", doing } = crew.agents[id] || {};
          return (
            <li key={id} className={`crew-agent is-${status}`}>
              <span className="crew-icon">{status === "done" ? <Check size={22} /> : <Icon size={22} />}</span>
              <div>
                <strong>{name}</strong>
                <span>{(crew.running && doing) || (status === "done" ? "Done" : does)}</span>
              </div>
            </li>
          );
        })}
      </ol>
      {crew.steps.length > 0 && (
        <ol className="crew-steps" aria-live="polite" aria-label="What they did">
          {crew.steps.map((s) => (
            <li key={s.id} className={`is-${s.state}`}>
              {s.state === "done" ? <Check size={13} /> : s.state === "no" ? <X size={13} /> : <i className="crew-spin" />}
              {s.text}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
