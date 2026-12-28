/**
 * Deterministic fair division, in plain JavaScript.
 *
 * Nothing here calls a model, touches the page or sends anything. Every number
 * CarryTogether shows is worked out in this file, the same way every time.
 *
 * Two fairness notions:
 *   Capacity-adjusted proportionality: each person's felt load divided by what
 *   they said they can carry should sit within TOLERANCE of the family mean.
 *   Weighted envy-freeness: nobody would rather carry someone else's share than
 *   their own, once both are scaled by capacity.
 */

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const TASK_TYPES = ["visit", "appointment", "medication", "transport", "household", "admin", "finance", "night"];

export const TOLERANCE = 0.15;
const ENVY_EPSILON = 0.05;
const TRAVEL_MINUTES_PER_KM = 1.2;
// One long journey covers several things, so travel is capped per task.
const TRAVEL_CAP_MINUTES = 180;

// Clock time into felt load: a night awake is not the same as an hour of forms.
const EFFORT = {
  appointment: 1.3, medication: 1.0, night: 2.0, transport: 1.1,
  admin: 0.8, finance: 0.7, visit: 0.9, household: 1.0,
};
// Work that can be done from anywhere, so a distant sibling still carries a share.
const REMOTE = new Set(["admin", "finance"]);

const LONG_DAY = {
  Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday",
  Fri: "Friday", Sat: "Saturday", Sun: "Sunday",
};
const TYPE_WORDS = {
  appointment: "appointments", medication: "medication", night: "overnight care",
  transport: "driving", admin: "paperwork", finance: "money matters",
  visit: "visits", household: "work at home",
};
export const dayName = (day) => LONG_DAY[day] || day;
export const typeWords = (type) => TYPE_WORDS[type] || type;

export const round = (value, places) => Number(value.toFixed(places));

/** Today on this device, as YYYY-MM-DD. */
export function localToday() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

/**
 * The date someone means: a date, "today", "tomorrow", or a weekday for the next one
 * after today. Models are poor at calendars, so they pass the words on. Null if unclear.
 */
export function dateMeant(words, today) {
  const text = String(words).trim().toLowerCase();
  const plus = (days) => new Date(Date.parse(today) + days * 86400000).toISOString().slice(0, 10);
  if (text === "today") return today;
  if (text === "tomorrow") return plus(1);
  if (/^[a-z]{3,}$/.test(text)) {
    for (let days = 1; days <= 7; days += 1) {
      const long = new Date(plus(days)).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }).toLowerCase();
      if (long.startsWith(text)) return plus(days);
    }
    return null;
  }
  const time = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(text) : NaN;
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === text ? text : null;
}

export function weekdayOf(iso) {
  return WEEKDAYS[(new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7];
}

export function needsTravel(task) {
  return task.requires_presence !== false && !REMOTE.has(task.type);
}

export function taskLoad(task, distanceKm) {
  let minutes = task.duration_min * (EFFORT[task.type] ?? 1);
  if (needsTravel(task)) {
    minutes += Math.min(2 * distanceKm * TRAVEL_MINUTES_PER_KM, TRAVEL_CAP_MINUTES);
  }
  return minutes / 60;
}

/** What this task costs this person. Same task, different people, different numbers. */
export function personalLoad(task, position) {
  return taskLoad(task, position.distance_km) * (position.aversions[task.type] ?? 1);
}

/**
 * What the family may know about one person: which days, which kinds of work,
 * how much. There is no field here that could carry a reason.
 */
export function toPosition(member) {
  const away = new Set();
  const awayOnsite = new Set();
  const refused = new Set();
  const caps = [];
  let remoteOnly = false;
  for (const c of member.constraints || []) {
    for (const day of c.blocks_weekdays || []) (c.applies_to_remote === false ? awayOnsite : away).add(day);
    for (const type of c.blocks_task_types || []) refused.add(type);
    if (c.max_tasks_per_period != null) caps.push(c.max_tasks_per_period);
    if (c.requires_remote) remoteOnly = true;
  }
  return {
    id: member.id,
    name: member.name.trim().split(/\s+/)[0],
    capacity: member.capacity,
    distance_km: member.distance_km,
    aversions: member.aversions || {},
    away: WEEKDAYS.filter((d) => away.has(d)),
    away_onsite: WEEKDAYS.filter((d) => awayOnsite.has(d) && !away.has(d)),
    refused: [...refused].sort(),
    max_tasks: caps.length ? Math.min(...caps) : null,
    remote_only: remoteOnly,
  };
}

/** Why this person cannot take this task, in the family's words, or null if they can. */
export function whyNot(position, task, held) {
  const day = weekdayOf(task.on_date);
  if (position.away.includes(day)) return `${position.name} is not available on ${dayName(day)}`;
  if (position.away_onsite.includes(day) && needsTravel(task)) {
    return `${position.name} cannot be there in person on ${dayName(day)}`;
  }
  if (position.refused.includes(task.type)) return `${position.name} does not take ${typeWords(task.type)}`;
  if (position.remote_only && !REMOTE.has(task.type)) {
    return `${position.name} can only take work that needs no travel`;
  }
  if (position.max_tasks != null && held >= position.max_tasks) {
    return `${position.name} is at their limit of ${position.max_tasks} tasks`;
  }
  return null;
}

/** The full verdict on who does what. `assignments` maps task id to person id. */
export function fairnessReport(positions, tasks, assignments) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const bundles = new Map(positions.map((p) => [p.id, []]));
  for (const [taskId, who] of Object.entries(assignments)) {
    const task = byId.get(taskId);
    if (task && bundles.has(who)) bundles.get(who).push(task);
  }
  const loadOf = (position, bundle) => bundle.reduce((sum, t) => sum + personalLoad(t, position), 0);

  const loads = new Map(positions.map((p) => [p.id, loadOf(p, bundles.get(p.id))]));
  const total = [...loads.values()].reduce((a, b) => a + b, 0);
  const burdens = positions.map((p) => ({
    principal_id: p.id,
    name: p.name,
    task_count: bundles.get(p.id).length,
    weighted_burden: round(loads.get(p.id), 3),
    capacity: p.capacity,
    adjusted_share: round(loads.get(p.id) / p.capacity, 3),
    percent_of_total: total > 0 ? round((100 * loads.get(p.id)) / total, 1) : 0,
  }));

  const shares = burdens.map((b) => b.adjusted_share);
  const mean = shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : 0;
  const worst = mean > 0 ? Math.max(...shares.map((s) => Math.abs(s - mean) / mean)) : 0;

  const envy = [];
  for (const i of positions) {
    const own = loads.get(i.id) / i.capacity;
    for (const j of positions) {
      if (i.id === j.id) continue;
      const theirs = loadOf(i, bundles.get(j.id)) / j.capacity;
      if (own > theirs * (1 + ENVY_EPSILON)) envy.push({ envious: i.id, envied: j.id });
    }
  }

  return {
    burdens,
    mean_adjusted_share: round(mean, 3),
    max_deviation: round(worst, 3),
    proportional: worst <= TOLERANCE,
    envy_free: envy.length === 0,
    envy_pairs: envy,
    unassigned: tasks.filter((t) => !(t.id in assignments)).map((t) => t.id),
  };
}

export function headline(report) {
  const carrying = report.burdens.filter((b) => b.task_count);
  if (!carrying.length) return "Nothing to share out yet.";
  if (report.proportional) return "The care is shared fairly.";
  const pick = (better) => report.burdens.reduce((a, b) => (better(b.adjusted_share, a.adjusted_share) ? b : a));
  const most = pick((x, y) => x > y);
  const least = pick((x, y) => x < y);
  if (least.adjusted_share <= 0) {
    return carrying.length === 1
      ? `${most.name} is carrying the entire load.`
      : `${most.name} is carrying the most, and ${least.name} nothing yet.`;
  }
  const gap = (most.adjusted_share / least.adjusted_share - 1) * 100;
  return `${most.name} is carrying ${gap.toFixed(0)} percent more than ${least.name}.`;
}

/**
 * Deal tasks out to whoever has the most room, inside everyone's limits.
 * `fixed` holds work that stays where it is, and still counts as load. Tasks
 * nobody can take are left out, so the shortfall shows.
 */
export function deal(positions, tasks, fixed = {}) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const load = new Map(positions.map((p) => [p.id, 0]));
  const held = new Map(positions.map((p) => [p.id, 0]));
  const assignments = {};
  const give = (task, position) => {
    assignments[task.id] = position.id;
    load.set(position.id, load.get(position.id) + personalLoad(task, position));
    held.set(position.id, held.get(position.id) + 1);
  };
  for (const [taskId, who] of Object.entries(fixed)) {
    const position = positions.find((p) => p.id === who);
    if (position && byId.has(taskId)) give(byId.get(taskId), position);
  }
  // Hardest to place first, so easy tasks do not use up the people it needs.
  const choices = (t) => positions.filter((p) => !whyNot(p, t, held.get(p.id))).length;
  const open = tasks
    .filter((t) => !(t.id in assignments))
    .map((task) => ({ task, n: choices(task), load: taskLoad(task, 0) }))
    .sort((a, b) => a.n - b.n || b.load - a.load);
  for (const { task } of open) {
    let best = null;
    let bestScore = Infinity;
    for (const p of positions) {
      if (whyNot(p, task, held.get(p.id))) continue;
      const score = (load.get(p.id) + personalLoad(task, p)) / p.capacity;
      if (score < bestScore) [best, bestScore] = [p, score];
    }
    if (best) give(task, best);
  }
  return assignments;
}

function countHeld(assignments, who) {
  return Object.values(assignments).filter((p) => p === who).length;
}

/**
 * Is `after` fairer than `before`? The gap from an even share must narrow, and the
 * person carrying the most must not end up further ahead of the person carrying the
 * least. The first alone can be met by making life easier for someone in the middle.
 */
export function isFairer(after, before) {
  const apart = (report) => {
    const shares = report.burdens.map((b) => b.adjusted_share);
    return Math.max(...shares) / Math.max(Math.min(...shares), 1e-9);
  };
  return after.max_deviation < before.max_deviation && apart(after) <= apart(before);
}

/**
 * Look for a fairer split: the single move or swap that narrows the gap most,
 * again and again until none helps. Only `movable` tasks may change hands.
 */
export function findFairer(positions, tasks, assignments, movable, maxSteps = 12) {
  let current = { ...assignments };
  let report = fairnessReport(positions, tasks, current);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const people = new Map(positions.map((p) => [p.id, p]));
  const ids = movable.filter((id) => id in current && byId.has(id));
  const fits = (id, who, trial) => !whyNot(people.get(who), byId.get(id), countHeld(trial, who) - 1);

  for (let step = 0; step < maxSteps && !report.proportional; step += 1) {
    let best = null;
    const consider = (change) => {
      const trial = { ...current, ...change };
      if (!Object.entries(change).every(([id, who]) => fits(id, who, trial))) return;
      const next = fairnessReport(positions, tasks, trial);
      if (isFairer(next, report) && next.max_deviation < (best?.next.max_deviation ?? Infinity)) best = { trial, next };
    };
    for (let i = 0; i < ids.length; i += 1) {
      for (const p of positions) if (p.id !== current[ids[i]]) consider({ [ids[i]]: p.id });
      for (let j = i + 1; j < ids.length; j += 1) {
        const [a, b] = [current[ids[i]], current[ids[j]]];
        if (a !== b) consider({ [ids[i]]: b, [ids[j]]: a });
      }
    }
    if (!best) break;
    current = best.trial;
    report = best.next;
  }
  const moves = ids
    .filter((id) => current[id] !== assignments[id])
    .map((id) => ({ task_id: id, from: assignments[id], to: current[id] }));
  return { assignments: current, moves, report };
}

/** The one or two open tasks whose cover by paid help would even the split most, or null. */
export function bestPaidHelp(positions, tasks, assignments, candidates) {
  const now = fairnessReport(positions, tasks, assignments).max_deviation;
  const without = (gone) => {
    const rest = Object.fromEntries(Object.entries(assignments).filter(([id]) => !gone.includes(id)));
    return fairnessReport(positions, tasks.filter((t) => !gone.includes(t.id)), rest).max_deviation;
  };
  const ids = [...candidates].sort();
  let best = null;
  const consider = (gone) => {
    const spread = without(gone);
    if (!best || spread < best.spread) best = { ids: gone, spread };
  };
  for (const id of ids) consider([id]);
  for (let i = 0; i < ids.length; i += 1) for (let j = i + 1; j < ids.length; j += 1) consider([ids[i], ids[j]]);
  return best && best.spread < now ? best : null;
}
