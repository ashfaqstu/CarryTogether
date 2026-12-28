import React, { useState } from "react";
import { PAID, TASK_TYPES, TYPE_META, go, page, useFamily } from "../store.js";
import Face from "./Face.jsx";
import { CloseButton, Dialog, ErrorLine } from "./ui.jsx";

const LENGTHS = [
  [30, "30 min"], [60, "1 hr"], [90, "1 hr 30 min"], [120, "2 hr"], [180, "3 hr"], [540, "Overnight"],
];

/** Three answers are enough: what, what kind, when. The rest has a sensible default. */
export default function AddTask({ on, onAdded, onClose }) {
  const family = useFamily();
  const [title, setTitle] = useState("");
  const [type, setType] = useState("visit");
  const [date, setDate] = useState(on);
  const [time, setTime] = useState("");
  const [minutes, setMinutes] = useState(90);
  const [who, setWho] = useState("auto");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const submit = (e) => {
    e.preventDefault();
    try {
      setResult(page.addTask({ title, type, on_date: date, time, duration_min: minutes, assignee: who }));
      onAdded(date);
    } catch (err) {
      setError(err.message);
    }
  };

  if (result) {
    const holder = family.holder(result.id);
    return (
      <Dialog label="Task added" onClose={onClose}>
        <div className="overlay-head">
          <h2>Task added</h2>
          <CloseButton onClose={onClose} />
        </div>
        <div className="drawer-holder">
          <Face person={holder} size={40} />
          <div>
            <strong>{!holder ? "Nobody can take it yet" : holder.isMe ? "You will do it" : `${holder.shortName} will do it`}</strong>
            <p className="muted small">{result.why}</p>
          </div>
        </div>
        <div className="row-actions is-end">
          <button
            type="button"
            className="btn btn-primary"
            autoFocus
            onClick={() => {
              onClose();
              go(holder ? "plan" : "decide");
            }}
          >
            {holder ? "Done" : "See what to do"}
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog label="Add a task" onClose={onClose}>
      <div className="overlay-head">
        <h2>Add a task</h2>
        <CloseButton onClose={onClose} />
      </div>
      <form className="form" onSubmit={submit}>
        <div className="field">
          <label className="field-label" htmlFor="task-title">
            What needs doing
          </label>
          <input id="task-title" className="input" value={title} maxLength={120} autoFocus required onChange={(e) => setTitle(e.target.value)} />
        </div>
        <fieldset className="field">
          <legend className="field-label">Kind of task</legend>
          <div className="chips">
            {TASK_TYPES.map((t) => (
              <button
                type="button"
                key={t}
                className="chip"
                aria-pressed={type === t}
                onClick={() => {
                  setType(t);
                  if (t === "night") setMinutes(540);
                  else if (minutes === 540) setMinutes(90);
                }}
              >
                {TYPE_META[t].label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <label className="field-label" htmlFor="task-date">
            Date
          </label>
          <input id="task-date" className="input" type="date" value={date} required onChange={(e) => setDate(e.target.value)} />
        </div>
        <fieldset className="field">
          <legend className="field-label">Who does it</legend>
          <div className="chips">
            {[{ id: "auto", label: "Whoever has room" }, ...family.people.map((p) => ({ id: p.id, label: p.isMe ? "Me" : p.shortName })), { id: PAID.id, label: "Paid help" }].map((o) => (
              <button type="button" key={o.id} className="chip" aria-pressed={who === o.id} onClick={() => setWho(o.id)}>
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>
        <details className="more">
          <summary>Time and length</summary>
          <div className="field-row">
            <div className="field">
              <label className="field-label" htmlFor="task-time">
                Time
              </label>
              <input id="task-time" className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="task-length">
                How long it takes
              </label>
              <select id="task-length" className="select" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                {LENGTHS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </details>
        <ErrorLine error={error} />
        <button type="submit" className="btn btn-primary btn-block" disabled={!title.trim()}>
          Add task
        </button>
      </form>
    </Dialog>
  );
}
