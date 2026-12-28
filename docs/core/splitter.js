/**
 * Fair sharing as a service: people and tasks in, a fair split out.
 *
 * It knows nothing about the family on the page and keeps nothing, so any
 * other agent site may call it through the bridge.
 */

import { dateMeant, deal, fairnessReport, findFairer, localToday, TASK_TYPES, WEEKDAYS, weekdayOf } from "./engine.js";

/** The input both the page's action and the bridge's action accept. */
export const SPLIT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["people", "tasks"],
  properties: {
    people: {
      type: "array",
      minItems: 2,
      maxItems: 12,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 60 },
          can_carry_pct: { type: "integer", minimum: 5, maximum: 100, description: "How much they can take on. Leave out for 100." },
          days_off: { type: "array", maxItems: 7, items: { type: "string", enum: WEEKDAYS } },
          wont_do: { type: "array", maxItems: 8, items: { type: "string", enum: TASK_TYPES } },
        },
      },
    },
    tasks: {
      type: "array",
      minItems: 1,
      maxItems: 40,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "type", "date"],
        properties: {
          title: { type: "string", minLength: 1, maxLength: 120 },
          type: { type: "string", enum: TASK_TYPES },
          date: { type: "string", minLength: 3, maxLength: 10, description: "YYYY-MM-DD, or a weekday such as Tue for the next one. Pass on a weekday the visitor said: do not work out its date." },
          hours: { type: "number", minimum: 0.25, maximum: 24, description: "Leave out for 1.5." },
        },
      },
    },
  },
};

export function splitFairly({ people, tasks }) {
  const names = people.map((p) => p.name.trim());
  if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) {
    return { ok: false, reason: "Two people have the same name. Give each person a different name." };
  }
  const dates = tasks.map((t) => dateMeant(t.date, localToday()));
  if (dates.includes(null)) {
    return { ok: false, reason: `${tasks[dates.indexOf(null)].title} needs a date as YYYY-MM-DD, or a weekday.` };
  }
  const positions = people.map((p, i) => ({
    id: `p${i}`,
    name: names[i],
    capacity: (p.can_carry_pct ?? 100) / 100,
    distance_km: 0,
    aversions: {},
    away: p.days_off || [],
    away_onsite: [],
    refused: p.wont_do || [],
    max_tasks: null,
    remote_only: false,
  }));
  const work = tasks.map((t, i) => ({ id: `t${i}`, title: t.title, type: t.type, on_date: dates[i], duration_min: (t.hours ?? 1.5) * 60 }));
  const dealt = deal(positions, work);
  const { assignments } = findFairer(positions, work, dealt, Object.keys(dealt));
  const report = fairnessReport(positions, work, assignments);
  const line = (t) => `${t.title} (${weekdayOf(t.on_date)} ${t.on_date})`;
  return {
    ok: true,
    fair: report.proportional && !report.unassigned.length,
    gap_pct: Math.round(report.max_deviation * 100),
    allowed_gap_pct: 15,
    people: positions.map((p) => ({
      name: p.name,
      cannot_do: [...p.away, ...p.refused],
      share_of_load_pct: Math.round(report.burdens.find((b) => b.principal_id === p.id).percent_of_total),
      tasks: work.filter((t) => assignments[t.id] === p.id).map(line),
    })),
    nobody_can_take: work.filter((t) => !assignments[t.id]).map(line),
    measured_by: "Effort per kind of task, divided by how much each person can carry. Worked out in code, not by a model.",
  };
}
