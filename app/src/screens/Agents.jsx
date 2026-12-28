import React, { useLayoutEffect, useRef, useState } from "react";
import { go, useFairerMoves, useFamily } from "../store.js";
import { FAIR_JOB, giveJob, useCrew } from "../crew.js";
import Crew from "../components/Crew.jsx";
import FairerSplit from "../components/FairerSplit.jsx";
import Load from "../components/Load.jsx";
import { Bell, Plus, Scale } from "../components/Icons.jsx";
import { useToast } from "../components/ui.jsx";

const JOBS = [
  { icon: Bell, label: "What's left to decide?", words: "What does our family need to decide?" },
  { icon: Plus, label: "Add a pharmacy run", words: "Add a pharmacy run for tomorrow and give it to whoever has the most room." },
];

/** Where the agents work: the plan they change, what each is doing, and a way to give them a job. */
export default function Agents() {
  const family = useFamily();
  const crew = useCrew();
  const fairer = useFairerMoves();
  const desk = useRef(null);
  const [byHand, setByHand] = useState(false);
  const [toast, say] = useToast();
  const { decision } = family;

  // The runtime's own controls live outside React, so they are borrowed, never redrawn.
  useLayoutEffect(() => {
    const controls = document.querySelector("#assistant");
    desk.current.append(controls);
    controls.hidden = false;
    return () => {
      controls.hidden = true;
      document.body.append(controls);
    };
  }, []);

  const connect = () => {
    const settings = document.querySelector("#assistant-settings");
    settings.open = true;
    settings.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const stuck = crew.status === "failed" || crew.status === "needs-key" || crew.error;

  return (
    <div className={`page agents ${crew.job ? "has-job" : ""}`}>
      {toast}
      <h1>{crew.running ? "Agents at work" : "Give the agents a job"}</h1>

      <div className="agents-floor">
        <Load />
        <Crew />
      </div>

      <div className="jobs" hidden={crew.running}>
        {fairer && (
          <button type="button" className="job is-main" onClick={() => giveJob(FAIR_JOB)}>
            <Scale size={20} /> Make it fair
          </button>
        )}
        {JOBS.map(({ icon: Icon, label, words }) => (
          <button type="button" key={label} className="job" onClick={() => giveJob(words)}>
            <Icon size={18} /> {label}
          </button>
        ))}
      </div>

      {stuck && (
        <div className="callout" role="status">
          <p>
            <strong>{crew.status === "needs-key" ? "The agents need an AI model." : "The agents can't work right now."}</strong>{" "}
            {fairer && "The site can still find the fairest moves itself."}
          </p>
          <div className="row-actions">
            {fairer && (
              <button type="button" className="btn btn-primary" onClick={() => setByHand(true)}>
                Do it without AI
              </button>
            )}
            {crew.status !== "failed" && (
              <button type="button" className="btn btn-secondary" onClick={connect}>
                Use my own key
              </button>
            )}
          </div>
        </div>
      )}

      {!crew.running && decision && !fairer && (
        <button type="button" className="next-step" onClick={() => go("decide")}>
          <Bell size={20} />
          <strong>The rest is your family's call</strong>
          <span className="btn btn-primary">Decide</span>
        </button>
      )}

      <div ref={desk} className="agents-desk" />
      {byHand && <FairerSplit onClose={() => setByHand(false)} say={say} />}
    </div>
  );
}
