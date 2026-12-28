import React, { useState } from "react";
import { attempt, durationLabel, friendlyDate, go, longDate, page, useFairerMoves, useFamily } from "../store.js";
import { Bell, Check, ChevronRight, Plus, Scale } from "../components/Icons.jsx";
import { FAIR_JOB, giveJob } from "../crew.js";
import DayStrip from "../components/DayStrip.jsx";
import Face from "../components/Face.jsx";
import Load from "../components/Load.jsx";
import TaskSheet from "../components/TaskSheet.jsx";
import { TaskGlyph, useToast } from "../components/ui.jsx";

export default function Plan({ onAdd, day, onDay }) {
  const family = useFamily();
  const { today, tasks, covered, assignments, fairness, decision, me } = family;
  const fairer = useFairerMoves();
  const [scope, setScope] = useState("all");
  const [open, setOpen] = useState(null);
  const [toast, say] = useToast();

  const mine = tasks.filter((t) => !covered[t.id] && assignments[t.id] === me);
  const shown = scope === "mine" ? mine : tasks;
  const items = shown.filter((t) => t.on_date === day);
  const next = shown.find((t) => t.on_date > day);
  const left = mine.filter((t) => t.on_date >= today && !family.isDone(t.id)).length;

  return (
    <div className="page">
      {toast}
      <header className="page-head">
        <div>
          <h1>Caring for {family.recipient.name}</h1>
          <p>{left ? `${left} task${left === 1 ? "" : "s"} for you` : "Nothing for you right now"}</p>
        </div>
      </header>

      <Load />
      {fairness.paid_count > 0 && (
        <p className="muted small load-paid">
          Paid help covers {fairness.paid_count} more task{fairness.paid_count === 1 ? "" : "s"}.
        </p>
      )}
      {fairer && (
        <button
          type="button"
          className="job is-main"
          onClick={() => {
            go("agents");
            giveJob(FAIR_JOB);
          }}
        >
          <Scale size={20} /> Make it fair
        </button>
      )}

      {decision && !fairer && (
        <button type="button" className="glance-item is-alert" onClick={() => go("decide")}>
          <span className="glyph">
            <Bell size={16} />
          </span>
          <span className="glance-text">
            <small>Your family decides</small>
            <strong>{decision.headline}</strong>
          </span>
          <ChevronRight size={18} />
        </button>
      )}

      <section className="days-card" aria-label="Tasks by day">
        <div className="list-toolbar">
          <h2>{longDate(day)}</h2>
          <div className="row-actions">
            {day !== today && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDay(today)}>
                Today
              </button>
            )}
            <div className="segmented" role="group" aria-label="Whose tasks">
              <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>
                Everyone
              </button>
              <button type="button" aria-pressed={scope === "mine"} onClick={() => setScope("mine")}>
                Mine
              </button>
            </div>
          </div>
        </div>
        <DayStrip family={family} tasks={shown} day={day} onDay={onDay} />
        <div className="day-tasks" aria-live="polite">
          {items.map((task) => (
            <TaskRow key={task.id} task={task} family={family} scope={scope} onOpen={setOpen} say={say} />
          ))}
          {!items.length && (
            <div className="day-free">
              <strong>Nothing on this day</strong>
              <span className="row-actions">
                {next && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onDay(next.on_date)}>
                    Next: {friendlyDate(next.on_date, today)}
                  </button>
                )}
                <button type="button" className="btn btn-primary btn-sm" onClick={onAdd}>
                  <Plus size={15} /> Add a task
                </button>
              </span>
            </div>
          )}
        </div>
      </section>

      {open && <TaskSheet taskId={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function TaskRow({ task, family, scope, onOpen, say }) {
  const done = family.isDone(task.id);
  const holder = family.holder(task.id);
  return (
    <div className={`task-row ${done ? "is-done" : ""}`}>
      <button
        type="button"
        className="tick"
        aria-pressed={done}
        aria-label={`${task.title}, done`}
        onClick={() => say(attempt(() => page.setDone(task.id, !done)) || (done ? "Back on the list" : "Marked done"))}
      >
        {done && <Check size={13} />}
      </button>
      <button type="button" className="task-open" onClick={() => onOpen(task.id)}>
        <TaskGlyph type={task.type} />
        <span className="task-main">
          <span className="task-title">{task.title}</span>
          <span className="task-meta">
            {task.time ? `${task.time}, ` : ""}
            {durationLabel(task.duration_min)}
          </span>
        </span>
        {scope === "all" && (
          <span className="task-who">
            {holder ? (
              <>
                <Face person={holder} size={28} />
                {holder.isMe ? "You" : holder.shortName}
              </>
            ) : (
              <span className="is-warn">Nobody yet</span>
            )}
          </span>
        )}
      </button>
    </div>
  );
}
