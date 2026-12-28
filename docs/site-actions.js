/**
 * What the agents can do on this page, as actions for the browser runtime.
 *
 * Each action calls the same method the page's own buttons call, so the agents
 * live by the same rules as the people. Reads come from agentView(), which holds
 * no private reason, not even the visitor's own.
 */

import { App, Refusal, TASK_TYPES } from "./core/family.js";
import { dateMeant } from "./core/engine.js";
import { SPLIT_SCHEMA, splitFairly } from "./core/splitter.js";

const NO_INPUT = { type: "object", properties: {}, additionalProperties: false };
const VERSION = { type: "integer", minimum: 1, description: "version from website_get_plan, read in this turn." };
const TASK_ID = { type: "string", minLength: 1, maxLength: 80, description: "Task id from website_get_plan." };
const MOVES = {
  type: "array",
  minItems: 1,
  maxItems: 8,
  description: "Moves tried together. A swap is two moves.",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["task_id", "to"],
    properties: { task_id: TASK_ID, to: { type: "string", minLength: 1, maxLength: 80, description: "Person id." } },
  },
};

/** Run a change as the assistant. A rule that says no becomes an answer, not a crash. */
function asAssistant(change) {
  App.page.actor = "assistant";
  try {
    const result = change();
    return { ok: true, ...result, plan_version: App.page.agentView().version };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, reason: error.message };
    throw error;
  } finally {
    App.page.actor = null;
  }
}

/** Turn a person's id, or their first name in any case, into their id. */
function personId(value) {
  const people = App.page.agentView().people;
  const wanted = value.trim().toLowerCase();
  if (["auto", "paid"].includes(wanted)) return wanted;
  const found = people.find((p) => p.id.toLowerCase() === wanted) || people.find((p) => p.name.toLowerCase() === wanted);
  if (!found) throw new Refusal(`There is nobody called ${value} in this family. It has ${people.map((p) => p.name).join(", ")}.`);
  return found.id;
}

/** The best moves the engine can find, for the negotiator to start from. */
function bestMoves() {
  const moves = App.page.suggestMoves();
  if (!moves.length) return "None. Every move and swap inside everyone's limits was tried.";
  const { moves: named, gap_before_pct, gap_after_pct, fair } = App.page.checkMoves(moves);
  return {
    status: "Not made yet. For a fairer split, the next step is website_apply_moves with exactly these moves and this plan's version, even if the gap stays over the allowed one. Until it succeeds, nothing has moved.",
    moves, in_words: named.map((m) => `${m.task} (${m.date}): ${m.from} to ${m.to}`), gap_before_pct, gap_after_pct, fair_after: fair,
  };
}

const ACTIONS = [
  {
    name: "get_plan",
    description: "Read the family's care plan: today's date, each person's limits, share of the load and what their own agent says, the open tasks with who has them and who could take them, how fair the split is, the best moves the site can find, and the decision waiting for the family. Call it before answering about the plan, and again in each turn that needs it: the visitor can also use the page. Private reasons are never in it.",
    effect: "read",
    inputSchema: NO_INPUT,
    execute: () => ({ ...App.page.agentView(), best_moves_found: bestMoves() }),
  },
  {
    name: "check_moves",
    description: "Try moving tasks between people without changing anything. Returns whether every limit allows it, the gap before and after, and what each person's agent says. Read website_get_plan first. Use it to compare ideas before website_apply_moves.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, required: ["moves"], properties: { moves: MOVES } },
    execute: ({ moves }) => App.page.checkMoves(moves),
  },
  {
    name: "split_work_fairly",
    description: "Share a separate list of tasks between people the visitor names, without touching this family's plan. Call it when the visitor gives their own people and dated tasks. Never send the reason for a limit. Returns who does what, each share and what nobody can take. Saves nothing.",
    effect: "read",
    inputSchema: SPLIT_SCHEMA,
    execute: splitFairly,
  },
  {
    name: "add_task",
    description: "Add one care task to the plan. Call it only when the visitor asks. Leave who out to give it to whoever has the most room. Returns who has it and why.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["title", "type", "date"],
      properties: {
        title: { type: "string", minLength: 1, maxLength: 120 },
        type: { type: "string", enum: TASK_TYPES, description: "admin is paperwork, night is overnight care." },
        date: { type: "string", minLength: 3, maxLength: 10, description: "YYYY-MM-DD, today, tomorrow, or a weekday such as Tue for the next one. Pass on the visitor's word: do not work out the date." },
        time: { type: "string", maxLength: 5, description: "HH:MM, 24 hour. Leave out if not given." },
        minutes: { type: "integer", minimum: 5, maximum: 1440, description: "How long it takes. Leave out for 90, or 540 overnight." },
        who: { type: "string", maxLength: 80, description: "Person id, or paid for paid help." },
      },
    },
    execute: ({ title, type, date, time, minutes, who }) => asAssistant(() => App.page.addTask({
      title, type, on_date: dateMeant(date, App.page.today()) || date, time, duration_min: minutes ?? (type === "night" ? 540 : 90), assignee: who ? personId(who) : "auto",
    })),
  },
  {
    name: "mark_task_done",
    description: "Mark one task done, or not done again. Call it only when the visitor says so, with an id from website_get_plan.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["task_id", "done"],
      properties: { task_id: TASK_ID, done: { type: "boolean" } },
    },
    execute: ({ task_id: id, done }) => asAssistant(() => App.page.setDone(id, done)),
  },
  {
    name: "move_task",
    description: "Give one task to one person because the visitor named both. Read website_get_plan first. Their limits always hold, and their own agent may turn it down: then report its words and do not try another person unless asked.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["task_id", "to"],
      properties: { task_id: TASK_ID, to: { type: "string", minLength: 1, maxLength: 80, description: "Person id, or paid for paid help." } },
    },
    execute: ({ task_id: id, to }) => asAssistant(() => App.page.assignTask(id, personId(to))),
  },
  {
    name: "apply_moves",
    description: "Make best_moves_found, or moves that website_check_moves found allowed and fairer. The browser asks the visitor to confirm. In the same turn, first read website_get_plan. Refused if they do not make the split fairer.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["moves", "expectedVersion"],
      properties: { moves: MOVES, expectedVersion: VERSION },
    },
    execute: ({ moves, expectedVersion }) => asAssistant(() => App.page.applyMoves(moves, expectedVersion)),
  },
  {
    name: "make_family_decision",
    description: "Record the family's answer to decision_for_the_family. Call it only when the visitor has clearly chosen one option. In the same turn, first read website_get_plan. The browser asks the visitor to confirm.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["decision_id", "option_number", "expectedVersion"],
      properties: {
        decision_id: { type: "string", minLength: 1, maxLength: 80, description: "id of decision_for_the_family." },
        option_number: { type: "integer", minimum: 1, maximum: 6 },
        expectedVersion: VERSION,
      },
    },
    execute: ({ decision_id: id, option_number: number, expectedVersion }) => asAssistant(() => App.page.decide(id, number, expectedVersion)),
  },
];

export function registerActions(actions) {
  for (const action of ACTIONS) actions.register(action);
}
