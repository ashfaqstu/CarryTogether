import React, { useState } from "react";
import { WEEKDAYS, attempt, dateOf, durationLabel, friendlyDate, go, page, useFamily } from "../store.js";
import { Bell, Calendar, Check, ChevronRight, List, Plus, Scale } from "../components/Icons.jsx";
import Face from "../components/Face.jsx";
import FairerSplit from "../components/FairerSplit.jsx";
import TaskSheet from "../components/TaskSheet.jsx";
import { FairnessBar, TaskGlyph, useToast } from "../components/ui.jsx";

export default function Plan({ onAdd }) {
  const family = useFamily();
  const { today, tasks, covered, assignments, fairness, decision, me } = family;
  const [scope, setScope] = useState("all");
  const [layout, setLayout] = useState("list");
  const [open, setOpen] = useState(null);
  const [earlierShown, setEarlierShown] = useState(false);
  const [fairer, setFairer] = useState(false);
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
          <p>{left ? `You have ${left} task${left === 1 ? "" : "s"} coming up.` : "Nothing coming up for you."}</p>
        </div>
      </header>

      <Fairness family={family} onFairer={() => setFairer(true)} />

      {decision && (
        <button type="button" className="glance-item is-alert" onClick={() => go("decide")}>
          <span className="glyph">
            <Bell size={16} />
          </span>
          <span className="glance-text">
            <small>Your family has a decision to make</small>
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
              <p>{tasks.length ? "Add the next thing, and it goes to whoever has room for it." : "Add the first task. It goes to whoever has room for it, inside everyone's limits."}</p>
              <button type="button" className="btn btn-primary" onClick={onAdd}>
                <Plus size={16} /> Add a task
              </button>
            </div>
          )}
        </>
      )}

      {open && <TaskSheet taskId={open} onClose={() => setOpen(null)} />}
      {fairer && <FairerSplit onClose={() => setFairer(false)} say={say} />}
    </div>
  );
}

function byDay(list) {
  const days = new Map();
  for (const task of list) days.set(task.on_date, [...(days.get(task.on_date) || []), task]);
  return [...days];
}

function Fairness({ family, onFairer }) {
  const { fairness, voices } = family;
  const shared = fairness.burdens.some((b) => b.task_count > 0);
  const objecting = voices.filter((v) => v.objects);
  return (
    <section className="fair" aria-labelledby="fair-title">
      <div className="fair-status">
        <h2 id="fair-title">{shared ? fairness.headline : "Nothing is shared out yet"}</h2>
        {shared && (
          <span className={`fair-spread ${fairness.proportional ? "is-even" : "is-uneven"}`}>
            {fairness.proportional ? `Fair, within ${fairness.tolerance_pct}%` : `${fairness.spread_pct}% apart, ${fairness.tolerance_pct}% is allowed`}
          </span>
        )}
      </div>
      <FairnessBar burdens={fairness.burdens} />
      <ul className="fair-legend">
        {fairness.burdens.map((b) => {
          const person = family.person(b.principal_id);
          return (
            <li key={b.principal_id}>
              <i className="fair-dot" style={{ background: person.color }} />
              <Face person={person} size={32} />
              <div>
                <strong>
                  {person.shortName}
                  {person.isMe ? " (you)" : ""}
                </strong>
                <span>
                  {Math.round(b.percent_of_total)}%, {b.task_count} task{b.task_count === 1 ? "" : "s"}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {shared && <p className="fair-how">Counts effort, nights and travel, not just the number of tasks.</p>}
      {objecting.length > 0 && (
        <ul className="voices">
          {objecting.map((v) => (
            <li key={v.id} className="is-objecting">
              <strong>{v.name}'s agent</strong> {v.says}
            </li>
          ))}
        </ul>
      )}
      {shared && !fairness.proportional && (
        <button type="button" className="btn btn-primary fair-action" onClick={onFairer}>
          <Scale size={16} /> Find a fairer split
        </button>
      )}
      {fairness.paid_count > 0 && (
        <p className="muted small fair-paid">
          Paid help covers {fairness.paid_count} more task{fairness.paid_count === 1 ? "" : "s"}. That is not counted as anyone's load.
        </p>
      )}
    </section>
  );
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
