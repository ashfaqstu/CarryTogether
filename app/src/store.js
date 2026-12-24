/**
 * What the screens read, and the words they share.
 *
 * The plan and every rule live in docs/core/family.js, which the agents use too.
 * This file only keeps the latest view of it and tells React when it changes.
 */

import { useSyncExternalStore } from "react";
import { App, RELATIONS, TASK_TYPES, WEEKDAYS } from "#family";

export { RELATIONS, TASK_TYPES, WEEKDAYS };
export const page = App.page;

export const DAY_NAMES = {
  Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday",
  Fri: "Friday", Sat: "Saturday", Sun: "Sunday",
};
export const TYPE_META = {
  visit: { label: "Visit", icon: "Heart" },
  appointment: { label: "Appointment", icon: "Stethoscope" },
  medication: { label: "Medication", icon: "Pill" },
  transport: { label: "Driving", icon: "Car" },
  household: { label: "At home", icon: "HomeIcon" },
  admin: { label: "Paperwork", icon: "FileText" },
  finance: { label: "Money", icon: "FileText" },
  night: { label: "Overnight", icon: "Moon" },
};
export const REFUSABLE = ["night", "transport", "appointment", "household"];
export const DISTANCES = [
  { value: 2, label: "Round the corner" },
  { value: 10, label: "Same town" },
  { value: 40, label: "An hour away" },
  { value: 300, label: "Far away" },
];
export const PAID = { id: "paid", shortName: "Paid help", initials: "P", color: "var(--paid)", avatar: null };

const initialsOf = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
const OFF_PLAN = "Taken off the plan";

function build() {
  const v = page.view();
  const people = v.members.map((m) => ({ ...m, shortName: m.name.trim().split(/\s+/)[0], initials: initialsOf(m.name), isMe: m.is_me }));
  const done = new Set(v.completed);
  const byId = new Map(people.map((p) => [p.id, p]));
  return {
    ...v,
    people,
    self: byId.get(v.me),
    tasks: v.tasks
      .filter((t) => v.covered[t.id] !== OFF_PLAN)
      .sort((a, b) => a.on_date.localeCompare(b.on_date) || (a.time || "").localeCompare(b.time || "")),
    isDone: (id) => done.has(id),
    person: (id) => byId.get(id) || null,
    holder: (id) => (v.covered[id] ? PAID : byId.get(v.assignments[id]) || null),
  };
}

let current = build();
const listeners = new Set();
page.subscribe(() => {
  current = build();
  listeners.forEach((fn) => fn());
});

export function useFamily() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
  );
}

/** Run a change and return what went wrong in words, or "" when it worked. */
export function attempt(change) {
  try {
    change();
    return "";
  } catch (error) {
    return error.message;
  }
}

export const go = (route) => {
  window.location.hash = `#/${route}`;
};

// The chat lives outside React, so it is opened and closed by hand.
const chat = () => document.querySelector("#assistant");
let openedFrom = null;

/** Open the chat over the page and put the cursor in it. */
export function openChat() {
  if (!chat().hidden) return closeChat();
  openedFrom = document.activeElement;
  chat().hidden = false;
  document.querySelector("#ns-input")?.focus({ preventScroll: true });
}

function closeChat() {
  chat().hidden = true;
  openedFrom?.focus?.();
}

document.querySelector("#assistant-close").addEventListener("click", closeChat);
chat().addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeChat();
});

// -- dates --------------------------------------------------------------------

export const dateOf = (iso) => new Date(`${iso}T12:00:00`);

export function friendlyDate(iso, today) {
  const days = Math.round((dateOf(iso) - dateOf(today)) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days > 1 && days < 7) return dateOf(iso).toLocaleDateString("en-GB", { weekday: "long" });
  return dateOf(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export const longDate = (iso) => dateOf(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

export function durationLabel(minutes) {
  if (minutes >= 480) return "Overnight";
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} hr ${rest} min` : `${minutes / 60} hr`;
}
