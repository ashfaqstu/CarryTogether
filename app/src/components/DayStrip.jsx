import React, { useLayoutEffect, useRef } from "react";
import { dateOf, longDate } from "../store.js";
import { ChevronRight } from "./Icons.jsx";

const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The day this many days later. */
export function plus(iso, days) {
  const d = dateOf(iso);
  d.setDate(d.getDate() + days);
  return isoOf(d);
}

/** One line of days, a week at a time. A dot is a task, in the colour of whoever does it. */
export default function DayStrip({ family, tasks, day, picks, onDay }) {
  const { today } = family;
  const strip = useRef(null);
  const settled = useRef(false);
  const dates = [...family.tasks.map((t) => t.on_date), day].sort();
  const last = [dates.at(-1), plus(today, 27)].sort().at(-1);
  const days = [];
  for (let d = [dates[0], plus(today, -7)].sort()[0]; d <= last; d = plus(d, 1)) days.push(d);

  // Start with the chosen day on the left. After that, only scroll when it is out of sight.
  useLayoutEffect(() => {
    const box = strip.current;
    const cell = box.querySelector('[aria-pressed="true"]');
    const left = cell.offsetLeft - box.offsetLeft;
    const hidden = left < box.scrollLeft - 1 || left + cell.offsetWidth > box.scrollLeft + box.clientWidth + 1;
    if (!settled.current || hidden) box.scrollTo({ left, behavior: settled.current ? "smooth" : "instant" });
    settled.current = true;
  }, [day, picks]);

  const page = (way) => strip.current.scrollBy({ left: way * (strip.current.clientWidth + 6), behavior: "smooth" });

  return (
    <div className="days-line">
      <button type="button" className="icon-btn is-back" onClick={() => page(-1)} aria-label="Earlier days">
        <ChevronRight size={20} />
      </button>
      <div className="days-strip" ref={strip} role="group" aria-label="Choose a day">
        {days.map((d) => {
          const date = dateOf(d);
          const its = tasks.filter((t) => t.on_date === d);
          return (
            <button
              type="button"
              key={d}
              className={`day-cell ${d === today ? "is-today" : ""} ${d < today ? "is-past" : ""}`}
              aria-pressed={d === day}
              aria-label={`${longDate(d)}, ${its.length ? `${its.length} task${its.length === 1 ? "" : "s"}` : "no tasks"}`}
              onClick={() => onDay(d)}
            >
              <span>{d === today ? "Today" : date.toLocaleDateString("en-GB", { weekday: "short" })}</span>
              <strong>{date.getDate()}</strong>
              <small>{date.toLocaleDateString("en-GB", { month: "short" })}</small>
              <span className="day-dots">
                {its.slice(0, 4).map((t) => (
                  <i key={t.id} style={{ background: family.holder(t.id)?.color || "var(--warn)" }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" className="icon-btn" onClick={() => page(1)} aria-label="Later days">
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
