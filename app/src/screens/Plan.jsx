import React, { useState } from "react";
import { WEEKDAYS, attempt, dateOf, durationLabel, friendlyDate, go, page, useFairerMoves, useFamily } from "../store.js";
import { Bell, Calendar, Check, ChevronRight, List, Plus, Scale } from "../components/Icons.jsx";
import { FAIR_JOB, giveJob } from "../crew.js";
import Face from "../components/Face.jsx";
import Load from "../components/Load.jsx";
import TaskSheet from "../components/TaskSheet.jsx";
import { TaskGlyph, useToast } from "../components/ui.jsx";

export default function Plan({ onAdd }) {
  const family = useFamily();
  const { today, tasks, covered, assignments, fairness, decision, me } = family;
  const fairer = useFairerMoves();
  const [scope, setScope] = useState("all");
  const [layout, setLayout] = useState("list");
  const [open, setOpen] = useState(null);
  const [earlierShown, setEarlierShown] = useState(false);
  const [toast, say] = useToast();

  const mine = tasks.filter((t) => !covered[t.id] && assignments[t.id] === me);
  const shown = scope === "mine" ? mine : tasks;
  const earlier = byDay(shown.filter((t) => t.on_date < today));
  const ahead = byDay(shown.filter((t) => t.on_date >= today));
  const left = mine.filter((t) => t.on_date >= today && !family.isDone(t.id)).length;
  const row = { family, scope, onOpen: setOpen, say };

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

      <div className="list-toolbar">
        <div className="segmented" role="group" aria-label="Whose tasks">
          <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>
            Everyone
          </button>
          <button type="button" aria-pressed={scope === "mine"} onClick={() => setScope("mine")}>
            Mine
          </button>
        </div>
        <div className="segmented" role="group" aria-label="Layout">
          <button type="button" aria-pressed={layout === "list"} onClick={() => setLayout("list")}>
            <List size={15} /> List
          </button>
          <button type="button" aria-pressed={layout === "calendar"} onClick={() => setLayout("calendar")}>
            <Calendar size={15} /> Calendar
          </button>
        </div>
      </div>

      {layout === "calendar" ? (
        <MonthCalendar family={family} tasks={shown} onOpen={setOpen} />
      ) : (
        <>
          {earlier.length > 0 && (
            <button type="button" className="link toggle-earlier" aria-expanded={earlierShown} onClick={() => setEarlierShown(!earlierShown)}>
              {earlierShown ? "Hide earlier tasks" : "Show earlier tasks"}
            </button>
          )}
          {earlierShown && earlier.map(([day, items]) => <DayGroup key={day} day={day} items={items} {...row} />)}
          {ahead.map(([day, items]) => (
            <DayGroup key={day} day={day} items={items} {...row} />
          ))}
          {!ahead.length && (
            <div className="empty">
              <h2>{tasks.length ? "Nothing coming up" : "What needs doing?"}</h2>
              <p>It goes to whoever has room.</p>
              <button type="button" className="btn btn-primary" onClick={onAdd}>
                <Plus size={16} /> Add a task
              </button>
            </div>
          )}
        </>
      )}

      {open && <TaskSheet taskId={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function byDay(list) {
  const days = new Map();
  for (const task of list) days.set(task.on_date, [...(days.get(task.on_date) || []), task]);
  return [...days];
}

function DayGroup({ day, items, family, scope, onOpen, say }) {
  return (
    <section className="day-group" aria-label={friendlyDate(day, family.today)}>
      <h3 className="day-title">{friendlyDate(day, family.today)}</h3>
      {items.map((task) => {
        const done = family.isDone(task.id);
        const holder = family.holder(task.id);
        return (
          <div key={task.id} className={`task-row ${done ? "is-done" : ""}`}>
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
                      <Face person={holder} size={22} />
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
      })}
    </section>
  );
}

const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function MonthCalendar({ family, tasks, onOpen }) {
  const [offset, setOffset] = useState(0);
  const now = dateOf(family.today);
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1, 12);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
  const name = first.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const cells = [];
  const day = new Date(first);
  day.setDate(1 - ((first.getDay() + 6) % 7));
  while (day <= last || cells.length % 7) {
    cells.push(new Date(day));
    day.setDate(day.getDate() + 1);
  }
  return (
    <section aria-label={name}>
      <div className="calendar-nav">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOffset(offset - 1)}>
          Earlier
        </button>
        <h3>{name}</h3>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOffset(offset + 1)}>
          Later
        </button>
      </div>
      <div className="calendar">
        <div className="calendar-head">
          {WEEKDAYS.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="calendar-week">
          {cells.map((date) => {
            const key = isoOf(date);
            return (
              <div key={key} className={`calendar-cell ${date.getMonth() !== first.getMonth() ? "is-outside" : ""} ${key === family.today ? "is-today" : ""}`}>
                <span className="calendar-date">{date.getDate()}</span>
                {tasks
                  .filter((t) => t.on_date === key)
                  .map((task) => {
                    const holder = family.holder(task.id);
                    const label = `${task.title}, ${holder?.shortName || "nobody yet"}`;
                    return (
                      <button
                        type="button"
                        key={task.id}
                        className={`calendar-task ${family.isDone(task.id) ? "is-done" : ""}`}
                        style={{ borderLeftColor: holder?.color }}
                        onClick={() => onOpen(task.id)}
                        title={label}
                        aria-label={label}
                      >
                        {task.title}
                      </button>
                    );
                  })}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
