import React, { useEffect, useState } from "react";
import { useFamily } from "../store.js";
import Face from "./Face.jsx";
import { TaskGlyph } from "./ui.jsx";

const FAIR = 0.15;
// The last split anyone saw, so a change made on another screen still plays out here.
let lastSeen = null;

/** Each person's load against what they said they can carry. 1 is an even share. */
function pillars(burdens) {
  const mean = burdens.reduce((sum, b) => sum + b.adjusted_share, 0) / (burdens.length || 1);
  return burdens.map((b) => ({ id: b.principal_id, level: mean > 0 ? b.adjusted_share / mean : 0, share: Math.round(b.percent_of_total) }));
}

const stateOf = (level) => (level > 1 + FAIR ? "over" : level < 1 - FAIR ? "under" : "even");
const WORDS = { over: "Too much", under: "Has room", even: "Fair" };

/** The family's load as people standing on what they carry. Moved tasks fly across. */
export default function Load() {
  const family = useFamily();
  const { fairness, assignments, tasks, members, recipient } = family;
  const now = { key: `${recipient.name}|${members.map((m) => m.id).join()}`, assignments, burdens: fairness.burdens };
  const [shown, setShown] = useState(() => (lastSeen?.key === now.key ? lastSeen : now));
  const [flying, setFlying] = useState([]);

  useEffect(() => {
    if (shown.key !== now.key) {
      setShown(now);
      return undefined;
    }
    if (shown.assignments === assignments && shown.burdens === fairness.burdens) return undefined;
    const timer = setTimeout(() => {
      const column = (id) => fairness.burdens.findIndex((b) => b.principal_id === id);
      const moved = tasks.filter((t) => shown.assignments[t.id] && shown.assignments[t.id] !== assignments[t.id]);
      setFlying(moved.slice(0, 6).map((t) => ({ id: t.id, title: t.title, type: t.type, from: column(shown.assignments[t.id]), to: column(assignments[t.id]) })));
      setShown(now);
    }, 350);
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    lastSeen = shown;
  }, [shown]);
  useEffect(() => {
    if (!flying.length) return undefined;
    const timer = setTimeout(() => setFlying([]), 1500 + flying.length * 250);
    return () => clearTimeout(timer);
  }, [flying]);

  const people = pillars(shown.burdens);
  const shared = people.some((p) => p.level > 0);
  const top = Math.max(1.5, ...people.map((p) => p.level));
  const at = (level) => `${(level / top) * 100}%`;
  const most = people.reduce((a, b) => (b.level > a.level ? b : a), people[0]);
  const least = people.reduce((a, b) => (b.level < a.level ? b : a), people[0]);
  const name = (p) => family.person(p.id)?.shortName;
  const title = !shared
    ? "Nothing to share yet"
    : fairness.proportional
      ? "Shared fairly"
      : stateOf(most.level) === "over"
        ? `${name(most)} carries too much`
        : `Fairer, but ${name(least)} has room`;

  return (
    <section className="load" aria-labelledby="fair-title">
      <div className="load-head">
        <h2 id="fair-title">{title}</h2>
        {shared && (
          <span className={`fair-spread ${fairness.proportional ? "is-even" : "is-uneven"}`} title={`Your family allows ${fairness.tolerance_pct}%`}>
            {fairness.spread_pct}% gap
          </span>
        )}
      </div>
      <div className="load-stage" style={{ "--people": people.length }}>
        <div className="load-zone" style={{ bottom: at(1 - FAIR), height: at(2 * FAIR) }}>
          <span>Fair</span>
        </div>
        {people.map((p) => {
          const person = family.person(p.id);
          if (!person) return null;
          return (
            <div key={p.id} className={`load-person is-${stateOf(p.level)}`}>
              <div className="load-pillar" style={{ height: at(p.level), background: person.color }}>
                <Face person={person} size={64} />
                {p.share >= 12 && <span className="load-share">{p.share}%</span>}
              </div>
            </div>
          );
        })}
        {flying.map((f, i) => (
          <span
            key={f.id}
            className={`load-flight ${f.to < 0 ? "is-leaving" : ""}`}
            style={{ "--from": f.from, "--to": f.to < 0 ? f.from : f.to, animationDelay: `${i * 0.25}s` }}
            aria-hidden="true"
          >
            <TaskGlyph type={f.type} size={13} />
            {f.title}
          </span>
        ))}
      </div>
      <ul className="load-names" style={{ "--people": people.length }}>
        {people.map((p) => {
          const person = family.person(p.id);
          return person ? (
            <li key={p.id} className={`is-${stateOf(p.level)}`}>
              <strong>{person.shortName}</strong>
              {shared && <span>{WORDS[stateOf(p.level)]}</span>}
            </li>
          ) : null;
        })}
      </ul>
    </section>
  );
}

/** The same picture at thumbnail size, for comparing choices. */
export function MiniLoad({ burdens }) {
  const family = useFamily();
  const people = pillars(burdens);
  const top = Math.max(1.5, ...people.map((p) => p.level));
  return (
    <span className="mini-load" aria-hidden="true">
      <i className="mini-zone" style={{ bottom: `${((1 - FAIR) / top) * 100}%`, height: `${((2 * FAIR) / top) * 100}%` }} />
      {people.map((p) => (
        <b key={p.id} style={{ height: `${(p.level / top) * 100}%`, background: family.person(p.id)?.color }} />
      ))}
    </span>
  );
}
