import React, { useState } from "react";
import { attempt, go, page } from "../store.js";
import { ChevronRight, FileText, Plus } from "../components/Icons.jsx";
import Face from "../components/Face.jsx";
import ProfileFields, { EMPTY_PROFILE, toProfile } from "../components/ProfileFields.jsx";
import { ErrorLine } from "../components/ui.jsx";
import { RecipientFields } from "./You.jsx";

/** Your own family: start one in two short steps, or open the file a sibling sent. */
export default function Start() {
  const [step, setStep] = useState("choose");
  const [recipient, setRecipient] = useState({ name: "", relation: "Mum" });
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [plan, setPlan] = useState(null);
  const [replacing, setReplacing] = useState(false);
  const [error, setError] = useState("");

  const show = (next) => {
    setError("");
    setReplacing(false);
    setStep(next);
    window.scrollTo(0, 0);
  };
  const finish = (change) => {
    const problem = attempt(change);
    setError(problem);
    if (!problem) go("plan");
  };
  const openFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const json = await file.text();
    const problem = attempt(() => setPlan(page.readPlan(json)));
    if (problem) setError(problem);
    else show("who");
  };
  const back = (to) => (
    <button type="button" className="btn btn-ghost" onClick={() => show(to)}>
      Back
    </button>
  );
  const replaceNote = (
    <label className="switch notice">
      <input type="checkbox" checked={replacing} onChange={(e) => setReplacing(e.target.checked)} />
      <span>Replace the family already on this device. Save its plan file first if you want to keep it.</span>
    </label>
  );

  return (
    <div className="page start">
      {step === "choose" && (
        <>
          <h1>Start with your own family</h1>
          <p className="start-lede">No account. The plan stays in this browser until you send it to someone.</p>
          <div className="choices">
            <button type="button" className="choice is-primary" onClick={() => show("them")}>
              <span className="choice-icon" aria-hidden="true">
                <Plus size={20} />
              </span>
              <span className="choice-text">
                <strong>Start a family</strong>
                <span>Say who you care for and what you can carry. About a minute.</span>
              </span>
              <ChevronRight size={20} />
            </button>
            <label className="choice">
              <span className="choice-icon" aria-hidden="true">
                <FileText size={20} />
              </span>
              <span className="choice-text">
                <strong>Open a plan file</strong>
                <span>A sibling sent you one. Add yourself, or pick up where you left off.</span>
              </span>
              <ChevronRight size={20} />
              <input type="file" accept="application/json,.json" className="sr-only" onChange={openFile} />
            </label>
          </div>
          <ErrorLine error={error} />
        </>
      )}

      {step === "them" && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            show("me");
          }}
        >
          <header>
            <p className="auth-step">Step 1 of 2</p>
            <h1>Who are you caring for?</h1>
          </header>
          <RecipientFields values={recipient} onChange={setRecipient} />
          <div className="auth-actions">
            {back("choose")}
            <button type="submit" className="btn btn-primary" disabled={!recipient.name.trim()}>
              Next
            </button>
          </div>
        </form>
      )}

      {step === "me" && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            finish(() => page.startFamily(recipient, toProfile(profile)));
          }}
        >
          <header>
            <p className="auth-step">Step 2 of 2</p>
            <h1>About you</h1>
          </header>
          <ProfileFields values={profile} onChange={setProfile} />
          {page.hasOwn() && replaceNote}
          <ErrorLine error={error} />
          <div className="auth-actions">
            {back("them")}
            <button type="submit" className="btn btn-primary" disabled={!profile.name.trim() || (page.hasOwn() && !replacing)}>
              Start
            </button>
          </div>
        </form>
      )}

      {step === "who" && (
        <div className="form">
          <header>
            <h1>Caring for {plan.state.recipient.name}. Who are you?</h1>
          </header>
          {plan.replaces && replaceNote}
          <div className="handover">
            {plan.state.members.map((m) => (
              <button type="button" key={m.id} className="handover-pick" disabled={plan.replaces && !replacing} onClick={() => finish(() => page.openPlan(plan, m.id))}>
                <Face person={{ ...m, initials: m.name[0].toUpperCase() }} size={28} />
                {m.name}
                {plan.me === m.id && <small>You, on this device</small>}
              </button>
            ))}
            <button type="button" className="handover-pick" disabled={plan.replaces && !replacing} onClick={() => show("join")}>
              <span className="glyph">
                <Plus size={16} />
              </span>
              I am new here
            </button>
          </div>
          <ErrorLine error={error} />
          <div>{back("choose")}</div>
        </div>
      )}

      {step === "join" && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            finish(() => page.openPlan(plan, toProfile(profile)));
          }}
        >
          <header>
            <h1>About you</h1>
            <p className="start-lede">The open tasks are shared out again once you join.</p>
          </header>
          <ProfileFields values={profile} onChange={setProfile} />
          <ErrorLine error={error} />
          <div className="auth-actions">
            {back("who")}
            <button type="submit" className="btn btn-primary" disabled={!profile.name.trim()}>
              Join
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
