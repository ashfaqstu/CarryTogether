/**
 * One family's plan, and everything that can be done to it.
 *
 * This is the page object: the buttons on the page and the agents in the chat
 * call the same methods, so both follow one set of rules. There is no server.
 * The plan is saved in this browser only.
 *
 * Private reasons live in `secrets`, apart from the plan. Two readers exist:
 *   view()       for the person at the screen, with their own reasons and nobody else's.
 *   agentView()  for the agents, with no reasons at all, not even the viewer's.
 * A family's plan can be saved to a file for a sibling; the file has no reasons in it.
 *
 * A method that refuses throws Refusal, before anything has changed.
 */

import {
  TASK_TYPES, TOLERANCE, WEEKDAYS, bestPaidHelp, dayName, deal, fairnessReport,
  findFairer, headline, isFairer, personalLoad, toPosition, typeWords, weekdayOf, whyNot,
} from "./engine.js";
import { demoFamily, mondayOf } from "./seed.js";

export { TASK_TYPES, WEEKDAYS };
export const RELATIONS = ["Mum", "Dad", "Nan", "Grandad", "Someone else"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PAID_HELP = "Paid help";
const OFF_PLAN = "Taken off the plan";
const PALETTE = ["#3B6E94", "#BF5D30", "#1B6B73", "#7C5AA6", "#A6635A", "#41725A"];
const KEYS = { demo: "carrytogether_demo", own: "carrytogether_family", which: "carrytogether_open" };
const MAX_PHOTO_CHARS = 1_400_000;

/** Something the rules do not allow. The message is written for the person. */
export class Refusal extends Error {}

// -- small helpers ---------------------------------------------------------------

const pct = (fraction) => Math.round(fraction * 100);
const firstName = (name) => name.trim().split(/\s+/)[0];
const and = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const newId = (prefix) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function text(value, what, max, required = false) {
  const clean = String(value ?? "").trim();
  if (required && !clean) throw new Refusal(`Please add ${what}.`);
  if (clean.length > max) throw new Refusal(`That is too long for ${what} (at most ${max} characters).`);
  return clean;
}

function number(value, what, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Refusal(`Please give a number for ${what}.`);
  return Math.max(min, Math.min(max, n));
}

function date(value) {
  const iso = String(value ?? "");
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(`${iso}T00:00:00Z`) : NaN;
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== iso) throw new Refusal("Please choose a valid date.");
  return iso;
}

function time(value) {
  const t = String(value ?? "").trim();
  if (t && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Refusal("Please give the time as HH:MM.");
  return t || null;
}

function photo(value) {
  if (!value) return null;
  const src = String(value);
  if (/^\.\/assets\/[a-z_]+\.jpg$/.test(src)) return src;
  if (!/^data:image\/(png|jpeg|webp|gif);base64,/.test(src)) throw new Refusal("A photo must be a PNG, JPEG, WebP or GIF image.");
  if (src.length > MAX_PHOTO_CHARS) throw new Refusal("That photo is too large. Please use one under 1 MB.");
  return src;
}

const days = (list) => WEEKDAYS.filter((d) => (list || []).includes(d));
const types = (list) => TASK_TYPES.filter((t) => (list || []).includes(t));

/** Written from the limit itself, never from the reason. */
function limitWords(c) {
  const parts = [];
  if (c.blocks_weekdays?.length) {
    const named = and(c.blocks_weekdays.map(dayName));
    parts.push(c.applies_to_remote === false ? `Cannot travel ${named}.` : `Cannot do ${named}.`);
  }
  if (c.blocks_task_types?.length) parts.push(`Does not take ${and(c.blocks_task_types.map(typeWords))}.`);
  if (c.max_tasks_per_period != null) parts.push(`At most ${c.max_tasks_per_period} tasks.`);
  if (c.requires_remote) parts.push("Only work that needs no travel.");
  return parts.join(" ");
}

function cleanLimit(c) {
  const limit = {
    id: text(c.id, "a limit", 80, true),
    tier: c.tier === "private" ? "private" : "shareable",
    summary: "",
    blocks_weekdays: days(c.blocks_weekdays),
    blocks_task_types: types(c.blocks_task_types),
    max_tasks_per_period: c.max_tasks_per_period == null ? null : Math.round(number(c.max_tasks_per_period, "a limit", 0, 99)),
    requires_remote: Boolean(c.requires_remote),
    applies_to_remote: c.applies_to_remote !== false,
  };
  limit.summary = limitWords(limit);
  return limit;
}

function cleanMember(m, index) {
  const aversions = {};
  for (const type of TASK_TYPES) {
    if (m.aversions?.[type] != null) aversions[type] = number(m.aversions[type], "a preference", 0.1, 5);
  }
  return {
    id: text(m.id, "an id", 80, true),
    name: text(m.name, "your name", 80, true),
    capacity: Math.round(number(m.capacity ?? 0.7, "how much you can take on", 0.05, 1) * 100) / 100,
    distance_km: Math.round(number(m.distance_km ?? 0, "how far you live", 0, 20000) * 10) / 10,
    avatar: photo(m.avatar),
    color: /^#[0-9a-f]{6}$/i.test(m.color || "") ? m.color : PALETTE[index % PALETTE.length],
    aversions,
    voice: { speak_up: Boolean(m.voice?.speak_up), lighten: types(m.voice?.lighten) },
    constraints: (Array.isArray(m.constraints) ? m.constraints : []).slice(0, 20).map(cleanLimit),
  };
}

function cleanTask(t) {
  if (!TASK_TYPES.includes(t.type)) throw new Refusal("Please choose a kind of task.");
  return {
    id: text(t.id, "an id", 80, true),
    title: text(t.title, "a title", 120, true),
    type: t.type,
    on_date: date(t.on_date),
    duration_min: Math.round(number(t.duration_min ?? 90, "how long it takes", 5, 1440)),
    requires_presence: t.requires_presence ?? !["admin", "finance"].includes(t.type),
    time: time(t.time),
    notes: text(t.notes, "the notes", 1000),
    created_by: t.created_by ? text(t.created_by, "an id", 80) : null,
  };
}

function cleanRecipient(r) {
  return {
    name: text(r?.name, "their name", 80, true),
    relation: RELATIONS.includes(r?.relation) ? r.relation : "Someone else",
    note: text(r?.note, "the note", 200),
    avatar: photo(r?.avatar),
  };
}

const emptyState = (recipient) => ({
  id: newId("family"), version: 1, recipient, members: [], tasks: [], assignments: {}, covered: {},
  completed: [], task_notes: {}, why: {}, precedents: [], ledger: [], accepted_spread: null, muted_for: null,
});

/** Rebuild a plan from a file field by field, so only what is expected gets in. */
function cleanState(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.members) || !Array.isArray(raw.tasks)) {
    throw new Refusal("That file is not a CarryTogether plan.");
  }
  if (raw.members.length > 12 || raw.tasks.length > 1000) throw new Refusal("That plan is too large to open.");
  const state = emptyState(cleanRecipient(raw.recipient));
  state.id = text(raw.id, "an id", 80, true);
  state.version = Math.round(number(raw.version ?? 1, "a version", 1, 1e9));
  state.members = raw.members.map(cleanMember);
  state.tasks = raw.tasks.map(cleanTask);
  const people = new Set(state.members.map((m) => m.id));
  const tasks = new Set(state.tasks.map((t) => t.id));
  if (people.size !== state.members.length || tasks.size !== state.tasks.length) {
    throw new Refusal("That plan has the same person or task in it twice.");
  }
  for (const [id, who] of Object.entries(raw.assignments || {})) if (tasks.has(id) && people.has(who)) state.assignments[id] = who;
  for (const [id, how] of Object.entries(raw.covered || {})) {
    if (tasks.has(id) && [PAID_HELP, OFF_PLAN].includes(how)) {
      state.covered[id] = how;
      delete state.assignments[id];
    }
  }
  state.completed = [...new Set(raw.completed || [])].filter((id) => tasks.has(id));
  for (const [id, note] of Object.entries(raw.task_notes || {})) {
    if (tasks.has(id)) state.task_notes[id] = { text: text(note.text, "the note", 1000), at: text(note.at, "a date", 40), by: text(note.by, "an id", 80) };
  }
  for (const [id, why] of Object.entries(raw.why || {})) if (tasks.has(id)) state.why[id] = text(why, "the reason", 600);
  const line = (x, fields) => Object.fromEntries(fields.map((f) => [f, x[f] == null ? null : text(x[f], f, 600)]));
  state.precedents = (raw.precedents || []).slice(0, 200).map((p) => line(p, ["id", "text", "provenance"]));
  state.ledger = (raw.ledger || []).slice(0, 200).map((e) => line(e, ["id", "at", "summary", "detail", "who"]));
  state.accepted_spread = raw.accepted_spread == null ? null : number(raw.accepted_spread, "a split", 0, 100);
  state.muted_for = raw.muted_for == null ? null : String(raw.muted_for).slice(0, 100000);
  return state;
}

// -- the family -------------------------------------------------------------------

export class Family {
  /** `storage` is localStorage in a browser; tests pass a stand-in. */
  constructor(storage = null, today = localToday) {
    this.storage = storage;
    this.clock = today;
    this.listeners = new Set();
    this.actor = null; // set while the assistant is acting, so the record says so
    this.saveFailed = false;
    this.which = this.#read(KEYS.which) === "own" && this.#read(KEYS.own) ? "own" : "demo";
    this.#open();
  }

  // -- keeping it ------------------------------------------------------------------

  #read(key) {
    try {
      return JSON.parse(this.storage?.getItem(key) ?? "null");
    } catch {
      return null;
    }
  }

  #open() {
    const saved = this.#read(KEYS[this.which]);
    // The demo month is drawn around today, so one from another week is redrawn.
    const usable = saved?.state && (this.which === "own" || saved.week === mondayOf(this.today()));
    this.data = usable ? saved : demoFamily(this.today());
  }

  #save() {
    try {
      this.storage?.setItem(KEYS[this.which], JSON.stringify(this.data));
      this.storage?.setItem(KEYS.which, JSON.stringify(this.which));
      this.saveFailed = false;
    } catch {
      this.saveFailed = true; // storage blocked or full; the page says so
    }
    this.listeners.forEach((fn) => fn());
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Make a change on a copy, so a refusal halfway leaves the plan as it was. */
  #change(fn) {
    const draft = structuredClone(this.data);
    const result = fn(draft.state, draft);
    draft.state.version += 1;
    this.data = draft;
    this.#save();
    return result;
  }

  today() {
    return this.clock();
  }

  // -- which family is open ----------------------------------------------------------

  hasOwn() {
    return Boolean(this.#read(KEYS.own));
  }

  openDemo() {
    this.which = "demo";
    this.#open();
    this.#save();
  }

  openOwn() {
    if (!this.hasOwn()) throw new Refusal("There is no family of yours on this device yet.");
    this.which = "own";
    this.#open();
    this.#save();
  }

  resetDemo() {
    this.which = "demo";
    this.data = demoFamily(this.today());
    this.#save();
  }

  startFamily(recipient, profile) {
    const state = emptyState(cleanRecipient(recipient));
    const data = { demo: false, me: null, secrets: {}, state };
    this.#join(data, profile);
    this.which = "own";
    this.data = data;
    this.#save();
  }

  /** Remove this family from this device. Copies other people hold are not touched. */
  deleteOwn() {
    this.storage?.removeItem(KEYS.own);
    this.openDemo();
  }

  /** The plan as a file for a sibling. Built from the plan alone, so no reason is in it. */
  exportPlan() {
    return JSON.stringify({ kind: "carrytogether-plan", version: 1, state: cleanState(this.data.state) }, null, 1);
  }

  /** Read a plan file without opening it: who is in it, and whose plan it is. */
  readPlan(json) {
    let file;
    try {
      file = JSON.parse(json);
    } catch {
      throw new Refusal("That file is not a CarryTogether plan.");
    }
    if (file?.kind !== "carrytogether-plan") throw new Refusal("That file is not a CarryTogether plan.");
    const state = cleanState(file.state);
    const mine = this.#read(KEYS.own);
    return { state, me: mine?.state.id === state.id ? mine.me : null, replaces: Boolean(mine) };
  }

  /** Open a sibling's plan as `who`: a member's id, or a new person's profile. */
  openPlan({ state }, who) {
    const mine = this.#read(KEYS.own);
    const data = { demo: false, me: null, secrets: {}, state: structuredClone(state) };
    if (mine?.state.id === state.id) data.secrets = mine.secrets; // your reasons never left this device
    if (typeof who === "string") {
      if (!state.members.some((m) => m.id === who)) throw new Refusal("That person is not in this plan.");
      data.me = who;
      data.secrets = data.secrets[who] ? { [who]: data.secrets[who] } : {};
    } else {
      this.#join(data, who);
    }
    this.which = "own";
    this.data = data;
    this.#save();
  }

  #join(data, profile) {
    const { state } = data;
    if (state.members.length >= 12) throw new Refusal("This family is full.");
    const id = newId("person");
    const reason = text(profile.private_reason, "the private reason", 1000);
    const limit = { id: newId("limit"), tier: reason ? "private" : "shareable", blocks_weekdays: profile.days_off, blocks_task_types: profile.refuses };
    const limited = days(profile.days_off).length || types(profile.refuses).length;
    state.members.push(cleanMember({ ...profile, id, color: null, constraints: limited ? [limit] : [] }, state.members.length));
    if (reason && limited) data.secrets[id] = { [limit.id]: reason };
    data.me = id;
    const name = firstName(profile.name);
    this.#record(state, state.members.length === 1 ? `${name} started the family` : `${name} joined the family`, "", id);
    if (state.tasks.length) this.#dealAgain(state, `${name} joined`);
  }

  /** In the demo, look at the same plan as someone else. */
  viewAs(id) {
    if (!this.data.demo) throw new Refusal("Only the demo family can be seen as someone else.");
    if (!this.#member(this.data.state, id)) throw new Refusal("That person is not in this family.");
    this.data.me = id;
    this.#save();
  }

  // -- working things out ---------------------------------------------------------------

  #member(state, id) {
    return state.members.find((m) => m.id === id) || null;
  }

  #task(state, id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) throw new Refusal("That task is not on the plan.");
    return task;
  }

  #name(state, id) {
    if (id === "paid") return PAID_HELP;
    const m = this.#member(state, id);
    return m ? firstName(m.name) : "Someone";
  }

  #positions(state) {
    return state.members.map(toPosition);
  }

  /** Tasks the family itself carries: paid help and dropped work are nobody's load. */
  #carried(state) {
    return state.tasks.filter((t) => !(t.id in state.covered));
  }

  #open_(state) {
    const done = new Set(state.completed);
    return this.#carried(state).filter((t) => !done.has(t.id));
  }

  #report(state, assignments = state.assignments) {
    return fairnessReport(this.#positions(state), this.#carried(state), assignments);
  }

  #unassigned(state) {
    return this.#open_(state).filter((t) => !(t.id in state.assignments));
  }

  #cannot(state, who, task, assignments = state.assignments) {
    const m = this.#member(state, who);
    if (!m) return "That person is not in this family";
    const held = Object.entries(assignments).filter(([id, p]) => p === who && id !== task.id).length;
    return whyNot(toPosition(m), task, held);
  }

  /**
   * What each person's own agent says about a split. People often will not say
   * "this is too much", so they can ask for it to be said. It speaks from the
   * measured share and from what the person chose to have said, nothing else.
   */
  #voices(state, report, assignments = state.assignments) {
    const mean = report.mean_adjusted_share;
    return state.members.map((m) => {
      const share = report.burdens.find((b) => b.principal_id === m.id).adjusted_share;
      const over = mean > 0 ? share / mean - 1 : 0;
      const objects = Boolean(m.voice?.speak_up) && over > 0.05 && !report.proportional;
      const name = firstName(m.name);
      const open = new Set(this.#open_(state).filter((t) => assignments[t.id] === m.id).map((t) => t.type));
      const first = (m.voice?.lighten || []).filter((t) => open.has(t));
      return {
        id: m.id,
        name,
        objects,
        over_even_pct: pct(over),
        says: objects
          ? `This is too much for ${name}: ${pct(over)}% more than an even share.${first.length ? ` Please lighten ${and(first.map(typeWords))} first.` : ""}`
          : `This works for ${name}.`,
      };
    });
  }

  #record(state, summary, detail = "", who = null) {
    state.ledger.unshift({ id: newId("log"), at: new Date().toISOString(), summary, detail, who: this.actor || who });
    state.ledger.length = Math.min(state.ledger.length, 200);
  }

  /** Deal the open work out again. Finished work keeps its holder and still counts. */
  #dealAgain(state, because) {
    const done = new Set(state.completed);
    const fixed = Object.fromEntries(Object.entries(state.assignments).filter(([id]) => done.has(id)));
    const positions = this.#positions(state);
    const tasks = this.#carried(state).filter((t) => !done.has(t.id) || fixed[t.id]);
    const dealt = deal(positions, tasks, fixed);
    const fairer = findFairer(positions, tasks, dealt, Object.keys(dealt).filter((id) => !done.has(id)));
    for (const [id, who] of Object.entries(fairer.assignments)) if (state.assignments[id] !== who) delete state.why[id];
    state.assignments = fairer.assignments;
    this.#record(state, "Shared the open tasks out again", `${because}, so the work left was dealt out inside everyone's limits.`);
  }

  // -- decisions only the family can make ---------------------------------------------------

  #signature(state) {
    return JSON.stringify([Object.entries(state.assignments).sort(), Object.keys(state.covered).sort(), state.tasks.map((t) => t.id)]);
  }

  /** The question for the family, if there is one. Worked out fresh, so it is never stale. */
  #decision(state) {
    if (!state.members.length || !state.tasks.length) return null;
    const report = this.#report(state);
    const gaps = this.#unassigned(state);
    if (report.proportional && !gaps.length) return null;
    if (!gaps.length && state.accepted_spread != null && report.max_deviation <= state.accepted_spread + 1e-9) return null;
    if (state.muted_for && state.muted_for === this.#signature(state)) return null;

    const open = this.#open_(state);
    const positions = this.#positions(state);
    // While swaps inside everyone's limits can still settle it, there is nothing to decide.
    if (!gaps.length && findFairer(positions, this.#carried(state), state.assignments, open.map((t) => t.id)).report.proportional) return null;

    const title = (t) => `${t.title} (${weekdayOf(t.on_date)} ${Number(t.on_date.slice(8))} ${MONTHS[Number(t.on_date.slice(5, 7)) - 1]})`;
    const options = [];
    const help = gaps.length
      ? { ids: gaps.map((t) => t.id) }
      : bestPaidHelp(positions, this.#carried(state), state.assignments, open.filter((t) => t.id in state.assignments).map((t) => t.id));
    if (help) {
      options.push({
        label: `Bring in paid help for ${and(help.ids.map((id) => title(this.#task(state, id))))}`,
        consequence: "The rest is shared out again. You agree between you who pays.",
        effect: { kind: "paid_help", task_ids: help.ids },
      });
    }
    if (gaps.length) {
      options.push({
        label: `Take ${gaps.length === 1 ? "it" : "them"} off the plan`,
        consequence: `${and(gaps.map(title))} would not happen.`,
        effect: { kind: "remove_tasks", task_ids: gaps.map((t) => t.id) },
      });
    }
    options.push(
      {
        label: "Keep the split as it is",
        consequence: gaps.length ? "Those tasks stay without anyone." : "The care is covered, and the load stays uneven.",
        effect: { kind: "accept_split", task_ids: [] },
      },
      {
        label: "Talk it through first",
        consequence: "Nothing changes. You will be asked again when the plan changes.",
        effect: { kind: "none", task_ids: [] },
      },
    );
    return {
      id: gaps.length ? "uncovered" : "uneven",
      headline: gaps.length ? `${gaps.length} task${gaps.length === 1 ? "" : "s"} nobody in the family can take.` : headline(report),
      why: gaps.length
        ? "Everyone's limits rule these out. Something has to give, and that is not for a computer to choose."
        : "Every move and swap that respects everyone's limits still leaves the load uneven.",
      options,
    };
  }

  #applyDecision(state, card, index) {
    const option = card.options[index];
    if (!option) throw new Refusal("That option is not part of this decision.");
    const { kind, task_ids: ids } = option.effect;
    if (kind === "accept_split") {
      const report = this.#report(state);
      state.accepted_spread = Math.ceil(report.max_deviation * 100) / 100;
      if (this.#unassigned(state).length) state.muted_for = this.#signature(state);
    }
    if (kind === "paid_help" || kind === "remove_tasks") {
      for (const id of ids) {
        state.covered[id] = kind === "paid_help" ? PAID_HELP : OFF_PLAN;
        delete state.assignments[id];
        delete state.why[id];
      }
    }
    return option;
  }

  // -- reading -----------------------------------------------------------------------------

  #fairness(state) {
    const report = this.#report(state);
    return {
      spread_pct: pct(report.max_deviation),
      tolerance_pct: pct(TOLERANCE),
      proportional: report.proportional,
      headline: headline(report),
      burdens: report.burdens,
      unassigned: this.#unassigned(state).map((t) => t.id),
      paid_count: Object.values(state.covered).filter((v) => v === PAID_HELP).length,
    };
  }

  /** The decision with what each option would really do, by making it on a copy. */
  #decisionWithPreviews(state) {
    const card = this.#decision(state);
    if (!card) return null;
    const previews = card.options.map((option, index) => {
      const trial = structuredClone(state);
      this.#applyDecision(trial, card, index);
      if (["paid_help", "remove_tasks"].includes(option.effect.kind)) this.#dealAgain(trial, "");
      return this.#fairness(trial);
    });
    return { ...card, previews };
  }

  #why(state, task) {
    if (state.covered[task.id]) {
      return state.covered[task.id] === PAID_HELP ? "The family chose paid help for this." : "The family took this off the plan.";
    }
    if (state.why[task.id]) return state.why[task.id];
    const holder = state.assignments[task.id];
    if (!holder) return "Nobody can take this inside everyone's limits.";
    const others = state.members.filter((m) => m.id !== holder);
    const blocked = others.map((m) => whyNot(toPosition(m), task, 0)).filter(Boolean);
    return [`${this.#name(state, holder)} had the most room for this`, ...blocked].join(". ") + ".";
  }

  /** The family as the person at this screen may see it. */
  view() {
    const { state, me, secrets, demo } = this.data;
    const done = new Set(state.completed);
    return {
      demo,
      me,
      today: this.today(),
      recipient: state.recipient,
      members: state.members.map((m) => ({
        ...m,
        is_me: m.id === me,
        constraints: m.constraints.map((c) => ({
          ...c,
          ...(m.id === me ? { reason: secrets[me]?.[c.id] || "" } : {}),
        })),
      })),
      tasks: state.tasks,
      assignments: state.assignments,
      covered: state.covered,
      completed: state.completed,
      task_notes: state.task_notes,
      why: Object.fromEntries(state.tasks.map((t) => [t.id, this.#why(state, t)])),
      eligible: Object.fromEntries(
        state.tasks.filter((t) => !done.has(t.id)).map((t) => [t.id, state.members.filter((m) => !this.#cannot(state, m.id, t)).map((m) => m.id)]),
      ),
      fairness: this.#fairness(state),
      voices: this.#voices(state, this.#report(state)),
      decision: this.#decisionWithPreviews(state),
      precedents: state.precedents,
      ledger: state.ledger,
      save_failed: this.saveFailed,
    };
  }

  /**
   * The family as the agents see it. Built field by field, so nothing private can
   * slip in with a spread: a limit says what it blocks, and at most that there is
   * a reason the agents have not been given. Notes and photos stay out too.
   */
  agentView() {
    const { state, me } = this.data;
    const today = this.today();
    const report = this.#report(state);
    const voices = this.#voices(state, report);
    const card = this.#decisionWithPreviews(state);
    const named = (iso) => {
      const days = Math.round((Date.parse(iso) - Date.parse(today)) / 86400000);
      const near = { "-1": "yesterday", 0: "today", 1: "tomorrow" }[days] || (days < 0 ? `${-days} days ago` : `in ${days} days`);
      return `${weekdayOf(iso)} ${iso}, ${near}`;
    };
    return {
      version: state.version,
      today: named(today),
      visitor: this.#name(state, me),
      caring_for: state.recipient.name,
      fairness: this.#agentFairness(report),
      people: state.members.map((m) => {
        const burden = report.burdens.find((b) => b.principal_id === m.id);
        const voice = voices.find((v) => v.id === m.id);
        return {
          id: m.id,
          name: firstName(m.name),
          can_carry_pct: pct(m.capacity),
          share_of_load_pct: Math.round(burden.percent_of_total),
          tasks: burden.task_count,
          limits: m.constraints.map((c) => limitWords(c) + (c.tier === "private" ? " (reason kept private, not known here)" : "")),
          their_agent_says: voice.says,
        };
      }),
      open_tasks: this.#open_(state)
        .sort((a, b) => a.on_date.localeCompare(b.on_date))
        .map((t) => ({
          id: t.id, title: t.title, type: t.type, date: named(t.on_date),
          with: state.assignments[t.id] || null,
          could_take_it: state.members.filter((m) => !this.#cannot(state, m.id, t)).map((m) => m.id),
        })),
      done_tasks: state.completed.length,
      paid_help_tasks: state.tasks.filter((t) => state.covered[t.id] === PAID_HELP).map((t) => t.title),
      decision_for_the_family: card && {
        id: card.id,
        question: card.headline,
        why: card.why,
        options: card.options.map((o, i) => ({
          number: i + 1, label: o.label, consequence: o.consequence, gap_after_pct: card.previews[i].spread_pct,
        })),
      },
      agreed_before: state.precedents.slice(0, 5).map((p) => p.text),
    };
  }

  #agentFairness(report) {
    return {
      summary: headline(report),
      gap_pct: pct(report.max_deviation),
      allowed_gap_pct: pct(TOLERANCE),
      fair: report.proportional,
    };
  }

  // -- moves between people ---------------------------------------------------------------------

  /** Try moves on a copy: are they allowed, and is the split fairer? Changes nothing. */
  checkMoves(moves) {
    const { state } = this.data;
    if (!Array.isArray(moves) || !moves.length) return { ok: false, reason: "Give at least one move." };
    const trial = { ...state.assignments };
    const problems = [];
    const seen = new Set();
    const open = new Map(this.#open_(state).map((t) => [t.id, t]));
    for (const { task_id: id, to } of moves) {
      if (!open.has(id)) problems.push(`${id} is not an open task.`);
      else if (seen.has(id)) problems.push(`${id} is moved twice.`);
      else if (!this.#member(state, to)) problems.push(`${to} is not in this family.`);
      else if (trial[id] === to) problems.push(`${this.#name(state, to)} already has ${open.get(id).title}.`);
      else trial[id] = to;
      seen.add(id);
    }
    // Checked together at the end, so a swap at someone's task limit is allowed.
    if (!problems.length) {
      for (const { task_id: id, to } of moves) {
        const blocked = this.#cannot(state, to, open.get(id), trial);
        if (blocked) problems.push(`${blocked} (${open.get(id).title}).`);
      }
    }
    if (problems.length) return { ok: false, reason: problems.join(" ") };
    const before = this.#report(state);
    const after = this.#report(state, trial);
    return {
      ok: true,
      version: state.version,
      gap_before_pct: pct(before.max_deviation),
      gap_after_pct: pct(after.max_deviation),
      fairer: isFairer(after, before),
      fair: after.proportional,
      each_agent_says: this.#voices(state, after, trial).map((v) => ({ name: v.name, objects: v.objects, says: v.says })),
      moves: moves.map(({ task_id: id, to }) => ({
        task: open.get(id).title,
        date: `${weekdayOf(open.get(id).on_date)} ${open.get(id).on_date}`,
        from: state.assignments[id] ? this.#name(state, state.assignments[id]) : "nobody",
        to: this.#name(state, to),
      })),
    };
  }

  /** What stops these moves right now, or null. Used before asking for confirmation. */
  movesRefusal(moves, expectedVersion) {
    if (expectedVersion !== undefined && expectedVersion !== this.data.state.version) {
      return "The plan has changed since it was read. Read it again first.";
    }
    const check = this.checkMoves(moves);
    if (!check.ok) return check.reason;
    if (!check.fairer) return `Those moves would not make the split fairer. The gap would go from ${check.gap_before_pct}% to ${check.gap_after_pct}%, and the heaviest load must not pull further ahead either.`;
    return null;
  }

  applyMoves(moves, expectedVersion) {
    const refusal = this.movesRefusal(moves, expectedVersion);
    if (refusal) throw new Refusal(refusal);
    const check = this.checkMoves(moves);
    this.#change((state) => {
      for (const { task_id: id, to } of moves) {
        state.why[id] = `Moved from ${this.#name(state, state.assignments[id])} to ${this.#name(state, to)} to even out the load.`;
        state.assignments[id] = to;
      }
      this.#record(
        state,
        `Moved ${moves.length} task${moves.length === 1 ? "" : "s"} for a fairer split`,
        `${check.moves.map((m) => `${m.task}: ${m.from} to ${m.to}`).join(". ")}. The gap went from ${check.gap_before_pct}% to ${check.gap_after_pct}%.`,
        this.data.me,
      );
    });
    return { ok: true, version: this.data.state.version, ...this.#agentFairness(this.#report(this.data.state)) };
  }

  /** The best set of moves the engine can find by itself, with no model. Changes nothing. */
  suggestMoves() {
    const { state } = this.data;
    const open = this.#open_(state).map((t) => t.id);
    const found = findFairer(this.#positions(state), this.#carried(state), state.assignments, open);
    return found.moves.map(({ task_id, to }) => ({ task_id, to }));
  }

  // -- tasks ------------------------------------------------------------------------------------

  addTask(input) {
    const id = newId("task");
    return this.#change((state) => {
      const task = cleanTask({ ...input, id, created_by: this.data.me });
      if (state.tasks.length >= 1000) throw new Refusal("This plan is full. Remove some old tasks first.");
      const me = this.#name(state, this.data.me);
      const wanted = input.assignee || "auto";
      let holder = null;
      let why;
      if (wanted === "paid") {
        state.covered[id] = PAID_HELP;
        why = `${me} chose paid help for this.`;
        holder = "paid";
      } else if (wanted === "auto") {
        holder = this.#roomiest(state, task);
        if (holder) {
          const blocked = state.members.filter((m) => m.id !== holder).map((m) => this.#cannot(state, m.id, task)).filter(Boolean);
          why = [`${this.#name(state, holder)} has the most room for this`, ...blocked].join(". ") + ".";
        } else why = "Nobody can take this inside everyone's limits.";
      } else {
        const blocked = this.#cannot(state, wanted, task);
        if (blocked) throw new Refusal(`${blocked}.`);
        holder = wanted;
        why = `Chosen by ${me}.`;
      }
      state.tasks.push(task);
      if (holder && holder !== "paid") state.assignments[id] = holder;
      state.why[id] = why;
      this.#record(state, `Added ${task.title}, ${holder ? `with ${this.#name(state, holder)}` : "with nobody yet"}`, why, this.data.me);
      return { id, title: task.title, date: `${weekdayOf(task.on_date)} ${task.on_date}`, with: holder && this.#name(state, holder), why };
    });
  }

  #roomiest(state, task) {
    let best = null;
    let bestScore = Infinity;
    const report = this.#report(state);
    for (const p of this.#positions(state)) {
      if (this.#cannot(state, p.id, task)) continue;
      const load = report.burdens.find((b) => b.principal_id === p.id).weighted_burden;
      const score = (load + personalLoad(task, p)) / p.capacity;
      if (score < bestScore) [best, bestScore] = [p.id, score];
    }
    return best;
  }

  removeTask(id) {
    this.#change((state) => {
      const task = this.#task(state, id);
      state.tasks = state.tasks.filter((t) => t.id !== id);
      for (const key of ["assignments", "covered", "why", "task_notes"]) delete state[key][id];
      state.completed = state.completed.filter((t) => t !== id);
      this.#record(state, `Removed ${task.title}`, "", this.data.me);
    });
  }

  /**
   * Give one task to one person. Their limits always hold, and if they asked
   * their agent to speak up, it can turn the task down for them.
   */
  assignTask(id, to) {
    return this.#change((state) => {
      const task = this.#task(state, id);
      if (state.completed.includes(id)) throw new Refusal(`${task.title} is already done.`);
      const me = this.data.me;
      if (to === "paid") {
        state.covered[id] = PAID_HELP;
        delete state.assignments[id];
      } else {
        const blocked = this.#cannot(state, to, task);
        if (blocked) throw new Refusal(`${blocked}.`);
        delete state.covered[id];
        if (to !== me && state.assignments[id] !== to) {
          const trial = { ...state.assignments, [id]: to };
          const voice = this.#voices(state, this.#report(state, trial), trial).find((v) => v.id === to);
          if (voice.objects) throw new Refusal(`${voice.name}'s agent said no. ${voice.says}`);
        }
        state.assignments[id] = to;
      }
      state.why[id] = `Moved by ${this.#name(state, me)}.`;
      this.#record(state, `${task.title} moved to ${this.#name(state, to)}`, "", me);
      return { ok: true, task: task.title, with: this.#name(state, to), ...this.#agentFairness(this.#report(state)) };
    });
  }

  setDone(id, done, note = "") {
    return this.#change((state) => {
      const task = this.#task(state, id);
      const clean = text(note, "the note", 1000);
      state.completed = state.completed.filter((t) => t !== id);
      if (done) state.completed.push(id);
      if (clean) state.task_notes[id] = { text: clean, at: new Date().toISOString(), by: this.data.me };
      this.#record(state, `${done ? "Finished" : "Reopened"} ${task.title}`, "", this.data.me);
      return { ok: true, task: task.title, done };
    });
  }

  setNote(id, value) {
    this.#change((state) => {
      this.#task(state, id);
      const clean = text(value, "the note", 1000);
      if (clean) state.task_notes[id] = { text: clean, at: new Date().toISOString(), by: this.data.me };
      else delete state.task_notes[id];
    });
  }

  // -- the family's answer --------------------------------------------------------------------------

  /** What stops this decision right now, or null. `number` counts from 1, as shown. */
  decisionRefusal(cardId, number, expectedVersion) {
    if (expectedVersion !== undefined && expectedVersion !== this.data.state.version) {
      return "The plan has changed since it was read. Read it again first.";
    }
    const card = this.#decision(this.data.state);
    if (!card || card.id !== cardId) return "That decision is no longer open.";
    if (!card.options[number - 1]) return "That option is not part of this decision.";
    return null;
  }

  decide(cardId, number, expectedVersion) {
    const refusal = this.decisionRefusal(cardId, number, expectedVersion);
    if (refusal) throw new Refusal(refusal);
    return this.#change((state) => {
      const me = this.#name(state, this.data.me);
      const option = this.#applyDecision(state, this.#decision(state), number - 1);
      const { kind } = option.effect;
      if (kind !== "none") {
        const on = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" });
        state.precedents.unshift({ id: newId("agreed"), text: option.label, provenance: `${me} decided this on ${on}` });
      }
      this.#record(state, `${me} chose: ${option.label}`, option.consequence, this.data.me);
      if (kind === "paid_help" || kind === "remove_tasks") this.#dealAgain(state, "Some work came off the family");
      if (kind === "none") state.muted_for = this.#signature(state);
      return { ok: true, decided: option.label, ...this.#agentFairness(this.#report(state)) };
    });
  }

  // -- you ----------------------------------------------------------------------------------------------

  updateMe(fields) {
    this.#change((state) => {
      const at = state.members.findIndex((m) => m.id === this.data.me);
      const before = state.members[at];
      const after = cleanMember({ ...before, ...fields, id: before.id }, at);
      state.members[at] = after;
      if (after.capacity !== before.capacity || after.distance_km !== before.distance_km) {
        this.#dealAgain(state, `${firstName(after.name)} changed what they can carry`);
      }
    });
  }

  /** Make your days off and refused work exactly these. Limits that stay keep their reason. */
  setLimits(daysOff, refuses) {
    this.#change((state, data) => {
      const me = this.#member(state, data.me);
      const wantDays = days(daysOff);
      const wantTypes = types(refuses);
      const hasShape = (c) => c.blocks_weekdays.length || c.blocks_task_types.length || c.max_tasks_per_period != null || c.requires_remote;
      const kept = me.constraints.map((c) => cleanLimit({
        ...c,
        blocks_weekdays: c.blocks_weekdays.filter((d) => wantDays.includes(d)),
        blocks_task_types: c.blocks_task_types.filter((t) => wantTypes.includes(t)),
      })).filter(hasShape);
      const newDays = wantDays.filter((d) => !kept.some((c) => c.blocks_weekdays.includes(d)));
      const newTypes = wantTypes.filter((t) => !kept.some((c) => c.blocks_task_types.includes(t)));
      if (newDays.length || newTypes.length) {
        kept.push(cleanLimit({ id: newId("limit"), blocks_weekdays: newDays, blocks_task_types: newTypes }));
      }
      me.constraints = kept;
      const mine = data.secrets[data.me] || {};
      data.secrets[data.me] = Object.fromEntries(Object.entries(mine).filter(([id]) => kept.some((c) => c.id === id)));
      this.#dealAgain(state, `${firstName(me.name)} changed what they cannot do`);
    });
  }

  /** Why a limit exists. Stored apart from the plan, on this device only. */
  setReason(limitId, reason) {
    this.#change((state, data) => {
      const limit = this.#member(state, data.me).constraints.find((c) => c.id === limitId);
      if (!limit) throw new Refusal("That limit is no longer there.");
      const clean = text(reason, "the private reason", 1000);
      limit.tier = clean ? "private" : "shareable";
      const mine = { ...data.secrets[data.me] };
      if (clean) mine[limitId] = clean;
      else delete mine[limitId];
      data.secrets[data.me] = mine;
    });
  }

  updateRecipient(fields) {
    this.#change((state) => {
      state.recipient = cleanRecipient({ ...state.recipient, ...fields });
      this.#record(state, `Updated ${state.recipient.name}'s details`, "", this.data.me);
    });
  }
}

function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // storage can be blocked; the plan then lasts until the tab closes
  }
}

/** The one family this page shows. The page and the agents share it. */
export const App = { page: new Family(typeof document === "undefined" ? null : browserStorage()) };
