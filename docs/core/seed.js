/**
 * The Rahmans: a made-up family, so anyone can look around before starting
 * their own. Nobody here is real, and neither is anything they say.
 *
 *   Amina lives closest, so by default everything lands on her.
 *   Rian lives far away and works Monday to Thursday.
 *   Farah has a private reason for not doing Fridays, Saturdays or nights. The
 *   plan works around it and nobody else is told why.
 *
 * The plan starts uneven on purpose. Moves inside everyone's limits help a good
 * deal, and what is left over is a choice only the family can make.
 *
 * The month is laid out around the visitor's own date, in whole weeks, so every
 * task keeps its weekday.
 */

const DAY = 86400000;
const START = Date.UTC(2026, 9, 1); // a Thursday
const MIDDLE = Date.UTC(2026, 9, 12); // the Monday of the week the visitor lands in

const TASKS = [
  ["Nephrology appointment", "appointment", 0, 150, "farah"],
  ["Pharmacy run and pill organiser", "medication", 1, 75, "amina"],
  ["Grocery delivery and kitchen reset", "household", 2, 120, "rian"],
  ["Sunday overnight stay", "night", 3, 540, "rian"],
  ["Insurance renewal paperwork", "admin", 4, 90, "farah"],
  ["Weekly visit and company", "visit", 5, 180, "farah"],
  ["Physiotherapy transport", "transport", 6, 120, "farah"],
  ["Pill organiser refill", "medication", 7, 60, "farah"],
  ["Pension office forms", "admin", 8, 60, "rian"],
  ["Weekend visit", "visit", 9, 180, "amina"],
  ["Utility and care bills", "finance", 10, 45, "farah"],
  ["Bathroom rail installation visit", "household", 11, 150, "farah"],
  ["Wednesday overnight stay", "night", 13, 540, "amina"],
  ["Diabetes clinic appointment", "appointment", 14, 165, "farah"],
  ["Pill organiser refill", "medication", 15, 60, "amina"],
  ["Saturday overnight stay", "night", 16, 540, "amina"],
  ["Weekend visit", "visit", 17, 180, "farah"],
  ["Transport to eye test", "transport", 18, 105, "farah"],
  ["Care allowance claim", "admin", 19, 75, "farah"],
  ["Deep clean and laundry", "household", 20, 150, "amina"],
  ["Thursday overnight stay", "night", 21, 540, "amina"],
  ["Follow-up nephrology appointment", "appointment", 22, 150, "rian"],
  ["Pharmacy account and receipts", "finance", 23, 45, "rian"],
  ["Weekend visit", "visit", 24, 180, "amina"],
  ["Pill organiser refill", "medication", 25, 60, "farah"],
  ["Transport to physiotherapy", "transport", 27, 120, "farah"],
];

const limit = (id, fields) => ({
  id, tier: "shareable", summary: "", blocks_weekdays: [], blocks_task_types: [],
  max_tasks_per_period: null, requires_remote: false, applies_to_remote: true, ...fields,
});

const MEMBERS = [
  {
    id: "amina", name: "Amina Rahman", capacity: 0.85, distance_km: 4,
    avatar: "./assets/amina_portrait.jpg", color: "#3B6E94",
    aversions: { admin: 1.2, finance: 1.3 },
    voice: { speak_up: true, lighten: ["night"] },
    constraints: [limit("amina-1", { summary: "Cannot do Tuesday.", blocks_weekdays: ["Tue"] })],
  },
  {
    id: "rian", name: "Rian Rahman", capacity: 0.6, distance_km: 310,
    avatar: "./assets/rian_portrait.jpg", color: "#BF5D30",
    aversions: { admin: 0.7, finance: 0.6, night: 1.4 },
    voice: { speak_up: false, lighten: [] },
    constraints: [
      limit("rian-1", {
        summary: "Cannot travel Monday to Thursday. Can still do paperwork and money any day.",
        blocks_weekdays: ["Mon", "Tue", "Wed", "Thu"], applies_to_remote: false,
      }),
      limit("rian-2", { summary: "At most six tasks in a month.", max_tasks_per_period: 6 }),
    ],
  },
  {
    id: "farah", name: "Farah Rahman", capacity: 0.7, distance_km: 12,
    avatar: "./assets/farah_portrait.jpg", color: "#1B6B73",
    aversions: { admin: 0.9, transport: 0.9, visit: 0.8 },
    voice: { speak_up: false, lighten: ["transport"] },
    constraints: [
      limit("farah-1", { tier: "private", summary: "Cannot do Friday and Saturday.", blocks_weekdays: ["Fri", "Sat"] }),
      limit("farah-2", { tier: "private", summary: "Does not take overnight care.", blocks_task_types: ["night"] }),
    ],
  },
];

const REASONS = {
  farah: {
    "farah-1": "Chemotherapy on Fridays, and Saturday is for recovering. I have not told Amina or Rian and I do not want to.",
    "farah-2": "I pick up infections easily right now, so I cannot be the only adult there overnight.",
  },
};

const isoOf = (ms) => new Date(ms).toISOString().slice(0, 10);

/** The Monday of the week a date falls in. Used to notice a demo gone stale. */
export function mondayOf(iso) {
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return isoOf(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY);
}

export function demoFamily(today) {
  const shift = Date.parse(`${mondayOf(today)}T00:00:00Z`) - MIDDLE;
  const tasks = TASKS.map(([title, type, offset, minutes], i) => ({
    id: `T${String(i + 1).padStart(2, "0")}`,
    title, type,
    on_date: isoOf(START + offset * DAY + shift),
    duration_min: minutes,
    requires_presence: type !== "admin" && type !== "finance",
    time: null, notes: "", created_by: null,
  }));
  return {
    demo: true,
    week: mondayOf(today),
    me: "amina",
    secrets: structuredClone(REASONS),
    state: {
      id: "rahman-demo",
      version: 1,
      recipient: {
        name: "Nasrin Rahman", relation: "Mum", note: "Reduced mobility and diabetes",
        avatar: "./assets/nasrin_mum.jpg",
      },
      members: structuredClone(MEMBERS),
      tasks,
      assignments: Object.fromEntries(tasks.map((t, i) => [t.id, TASKS[i][4]])),
      covered: {},
      completed: tasks.filter((t) => t.on_date < today).map((t) => t.id),
      task_notes: {},
      why: {},
      precedents: [],
      ledger: [],
      accepted_spread: null,
      muted_for: null,
    },
  };
}
