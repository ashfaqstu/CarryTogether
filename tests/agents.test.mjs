// The agents, through the real browser runtime, with a script standing in for the model.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { beforeEach } from "node:test";
import { ActionRegistry } from "../docs/runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../docs/runtime/kernel.js";
import { runAgent } from "../docs/runtime/runner.js";
import { TraceBus } from "../docs/runtime/trace.js";
import { App } from "../docs/core/family.js";
import { registerActions } from "../docs/site-actions.js";
import { registerActions as registerShared } from "../docs/bridge/bridge-actions.js";
import { AssistantMount } from "../docs/site.js";
import { privateWords } from "./private_words.mjs";
import { ScriptedModel } from "./scripted_model.mjs";

const BASE = "http://localhost:8080";
const json = async (path) => JSON.parse(await readFile(new URL(`../docs/${path}`, import.meta.url), "utf8"));
const manifest = await json("agent-manifest.json");
const network = new AgentNetwork(await json("carrytogether.network.json"), "carrytogether");
const actions = [];
registerActions({ register: (a) => actions.push(a) });
const action = (name) => actions.find((a) => a.name === name);

function context(model, confirm) {
  const registry = new ActionRegistry();
  registerActions({ register: registry.register.bind(registry, { base: BASE, network: "carrytogether" }) });
  return {
    network, manifest, actions: registry, baseOrigin: BASE, displayOrigin: "localhost:8080", trace: new TraceBus(),
    isTop: true, frontMan: network.findFrontMan(), history: [], llm: model, confirmWebsiteActions: confirm,
  };
}
const ask = (steps, confirm, words = "Please help") => {
  const model = new ScriptedModel(steps);
  return runAgent(context(model, confirm), "care_coordinator", words).then((reply) => ({ reply, model }));
};

beforeEach(() => App.page.resetDemo());

test("the network is valid and every call stays small", async () => {
  validateNetwork(network);
  const { model } = await ask([
    { tool: "fairness_negotiator", arguments: { request: "x" } }, { text: "x" },
    { tool: "decision_keeper", arguments: { request: "x" } }, { text: "x" }, { text: "x" },
  ]);
  for (const call of model.calls) {
    const system = call.messages.filter((m) => m.role === "system").map((m) => m.content).join("");
    const size = system.length + JSON.stringify(call.tools).length;
    assert.ok(system.length > 1500 && size < 16000, `one call sends ${size} characters`);
  }
});

test("the page and the manifest name the same actions", () => {
  assert.deepEqual(actions.map((a) => a.name).sort(), [...manifest.actions.agentTools].sort());
  const guarded = actions.filter((a) => a.effect === "irreversible").map((a) => a.name);
  assert.deepEqual(guarded.sort(), Object.keys(AssistantMount.DIALOGS).sort(), "each has its own question");
});

test("a negotiation: coordinator to negotiator, check, confirm, apply", async () => {
  const moves = App.page.suggestMoves();
  const { version } = App.page.agentView();
  const before = App.page.view().fairness.spread_pct;
  const asked = [];
  const { model } = await ask([
    { tool: "fairness_negotiator", arguments: { request: "Lighten Amina's load, nights first." } },
    { tool: "website_get_plan" },
    { tool: "website_check_moves", arguments: { moves } },
    { tool: "website_apply_moves", arguments: { moves, expectedVersion: version } },
    { text: "Done." },
    { text: "It is fairer now." },
  ], async (items) => { asked.push(...items); return true; });
  assert.equal(asked.length, 1);
  assert.equal(asked[0].action, "apply_moves");
  assert.ok(App.page.view().fairness.spread_pct < before);
  assert.equal(App.page.view().ledger[0].who, "assistant");
  assert.equal(App.page.actor, null);
  assert.equal(model.calls.length, 6);
  const sent = JSON.stringify(model.calls);
  for (const word of privateWords(App.page)) assert.ok(!sent.includes(word), `${word} was sent to the model`);
});

test("declining leaves the plan alone", async () => {
  const moves = App.page.suggestMoves();
  const before = JSON.stringify(App.page.data);
  await ask([
    { tool: "fairness_negotiator", arguments: { request: "Fairer please." } },
    { tool: "website_apply_moves", arguments: { moves, expectedVersion: App.page.agentView().version } },
    { text: "Declined." },
    { text: "Nothing changed." },
  ], async () => false);
  assert.equal(JSON.stringify(App.page.data), before);
});

test("the coordinator is not offered the actions that need care", async () => {
  const { model } = await ask([{ text: "Hello." }]);
  const names = model.calls[0].tools.map((t) => t.function?.name ?? t.name);
  assert.ok(names.includes("website_get_plan"));
  assert.ok(!names.includes("website_apply_moves") && !names.includes("website_make_family_decision"));
});

test("a rule that says no is an answer, and changes nothing", () => {
  const night = App.page.agentView().open_tasks.find((t) => t.type === "night");
  const before = JSON.stringify(App.page.data);
  const refused = [
    action("move_task").execute({ task_id: night.id, to: "farah" }),
    action("move_task").execute({ task_id: night.id, to: "Grandpa" }),
    action("add_task").execute({ title: "x", type: "visit", date: "2026-02-31" }),
    action("mark_task_done").execute({ task_id: "nope", done: true }),
    action("apply_moves").execute({ moves: [{ task_id: night.id, to: "farah" }], expectedVersion: 1 }),
    action("make_family_decision").execute({ decision_id: "uneven", option_number: 6, expectedVersion: App.page.agentView().version }),
  ];
  for (const result of refused) {
    assert.equal(result.ok, false);
    assert.ok(result.reason.length > 10);
  }
  assert.equal(JSON.stringify(App.page.data), before);
});

test("people can be named by first name in any case", () => {
  const task = App.page.agentView().open_tasks.find((t) => t.with !== "rian" && t.could_take_it.includes("rian"));
  assert.equal(action("move_task").execute({ task_id: task.id, to: "RIAN" }).ok, true);
  assert.equal(App.page.view().assignments[task.id], "rian");
});

test("the question before a change shows the real change, or the refusal", () => {
  const moves = App.page.suggestMoves();
  const { version, decision_for_the_family: decision } = App.page.agentView();
  const details = AssistantMount.reviewDetails("apply_moves", { moves, expectedVersion: version });
  assert.match(details["Gap between people"], /^\d+% to \d+%$/);
  assert.ok(details["Amina's agent"]);
  const choice = AssistantMount.reviewDetails("make_family_decision", { decision_id: decision.id, option_number: 1, expectedVersion: version });
  assert.equal(choice["Your choice"], decision.options[0].label);
  assert.ok(AssistantMount.reviewDetails("apply_moves", { moves, expectedVersion: version + 1 }).refusal);
  assert.ok(AssistantMount.reviewDetails("make_family_decision", { decision_id: "old", option_number: 1, expectedVersion: version }).refusal);
});

test("other sites get the calculator and nothing about this family", async () => {
  const shared = [];
  registerShared({ register: (a) => shared.push(a) });
  assert.deepEqual(shared.map((a) => [a.name, a.effect, a.availability]), [["split_work_fairly", "read", "bridge"]]);
  const source = await readFile(new URL("../docs/bridge/bridge-actions.js", import.meta.url), "utf8")
    + await readFile(new URL("../docs/core/splitter.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /from ".*family\.js"|localStorage/);
  const answer = shared[0].execute({
    people: [{ name: "Priya" }, { name: "Sam", days_off: ["Tue"] }, { name: "Lee", can_carry_pct: 50 }],
    tasks: [
      { title: "Hospital visit", type: "appointment", date: "2026-12-29", hours: 3 },
      { title: "Forms", type: "admin", date: "2026-12-29", hours: 1 },
      { title: "Food shop", type: "household", date: "2026-12-30", hours: 2 },
    ],
  });
  assert.equal(answer.ok, true);
  const sam = answer.people.find((p) => p.name === "Sam");
  assert.deepEqual(sam.tasks, ["Food shop (Wed 2026-12-30)"]);
  assert.deepEqual(answer.nobody_can_take, []);
  assert.equal(shared[0].execute({ people: [{ name: "A" }, { name: "a " }], tasks: [] }).ok, false);
});
