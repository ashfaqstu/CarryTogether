import React, { useState } from "react";
import { PAID, TYPE_META, attempt, durationLabel, friendlyDate, longDate, page, useFamily } from "../store.js";
import { Check, CheckCircle, Trash2 } from "./Icons.jsx";
import Face from "./Face.jsx";
import { CloseButton, Dialog, ErrorLine, TaskGlyph } from "./ui.jsx";

/** One task, opened. The list stays a glance; the detail lives here. */
export default function TaskSheet({ taskId, onClose }) {
  const family = useFamily();
  const task = family.tasks.find((t) => t.id === taskId);
  const logged = family.task_notes[taskId];
  const [note, setNote] = useState(logged?.text || "");
  const [giving, setGiving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  if (!task) return null;

  const holder = family.holder(task.id);
  const done = family.isDone(task.id);
  const eligible = new Set(family.eligible[task.id] || []);
  const run = (change, after) => {
    const problem = attempt(change);
    setError(problem);
    if (!problem) after?.();
  };
  const noteChanged = note.trim() !== (logged?.text || "");

  return (
    <Dialog label={task.title} side onClose={onClose}>
      <div className="overlay-head">
        <div>
          <span className="task-who sheet-kind">
            <TaskGlyph type={task.type} size={15} />
            {TYPE_META[task.type].label}
          </span>
          <h2 className="sheet-title">{task.title}</h2>
          <p className="drawer-meta">
            {friendlyDate(task.on_date, family.today)}, {longDate(task.on_date)}. {task.time ? `${task.time}. ` : ""}
            {durationLabel(task.duration_min)}.
          </p>
        </div>
        <CloseButton onClose={onClose} />
      </div>

      <div className="drawer-block">
        <div className="drawer-holder">
          {holder ? <Face person={holder} size={36} /> : <span className="glyph" />}
          <div>
            <strong>{!holder ? "Nobody can take this yet" : holder.isMe ? "You are doing this" : `${holder.shortName} is doing this`}</strong>
            <p className="muted small">{family.why[task.id]}</p>
          </div>
        </div>
      </div>

      <div className="drawer-block stack">
        <button type="button" className="btn btn-primary btn-block" onClick={() => run(() => page.setDone(task.id, !done, noteChanged ? note : ""), done ? undefined : onClose)}>
          {done ? <CheckCircle size={17} /> : <Check size={17} />}
          {done ? "Mark as not done" : "Mark done"}
        </button>
        {!done && (
          <button type="button" className="btn btn-secondary btn-block" aria-expanded={giving} onClick={() => setGiving(!giving)}>
            Give this to someone else
          </button>
        )}
        {giving && !done && (
          <div className="handover">
            {[...family.people, PAID].map((person) => {
              const has = holder?.id === person.id;
              const allowed = person === PAID || eligible.has(person.id);
              return (
                <button
                  type="button"
                  key={person.id}
                  className="handover-pick"
                  disabled={has || !allowed}
                  onClick={() => run(() => page.assignTask(task.id, person.id), () => setGiving(false))}
                >
                  <Face person={person} size={24} />
                  {person.isMe ? "Me" : person.shortName}
                  {has ? <small>Has it now</small> : !allowed && <small>Not available for this</small>}
                </button>
              );
            })}
          </div>
        )}
        <ErrorLine error={error} />
      </div>

      <div className="drawer-block field">
        <label className="field-label" htmlFor="task-note">
          Note for the family
        </label>
        <textarea id="task-note" className="textarea" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        {logged && !noteChanged && <span className="field-hint">From {family.person(logged.by)?.shortName || "someone"}</span>}
        {noteChanged && (
          <div className="row-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => run(() => page.setNote(task.id, note))}>
              Save note
            </button>
          </div>
        )}
      </div>

      <div className="drawer-block">
        {removing ? (
          <div className="stack">
            <p>Remove {task.title} from the plan for everyone?</p>
            <div className="row-actions">
              <button type="button" className="btn btn-danger-solid btn-sm" onClick={() => run(() => page.removeTask(task.id), onClose)}>
                Remove task
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemoving(false)}>
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setRemoving(true)}>
            <Trash2 size={14} /> Remove task
          </button>
        )}
      </div>
    </Dialog>
  );
}
