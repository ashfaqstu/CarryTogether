// The rules of a family's plan, and the promise that a private reason goes nowhere.
import assert from "node:assert/strict";
import test from "node:test";
import { Family, Refusal } from "../docs/core/family.js";
import { dateMeant } from "../docs/core/engine.js";
import { splitFairly } from "../docs/core/splitter.js";
import { privateWords } from "./private_words.mjs";

class Shelf {
  items = new Map();
  getItem(key) { return this.items.get(key) ?? null; }
  setItem(key, value) { this.items.set(key, value); }
  removeItem(key) { this.items.delete(key); }
}
const DAY = "2026-12-24";
const open = (shelf = new Shelf()) => new Family(shelf, () => DAY);
const SECRET = "chemotherapy on Fridays, zebra-lantern";
const ME = { name: "Priya Shah", capacity: 0.6, distance_km: 10, days_off: ["Fri"], refuses: ["night"], private_reason: SECRET };
const SAM = { name: "Sam Shah", capacity: 0.9, distance_km: 40, days_off: [], refuses: [], private_reason: "" };
const task = (over = {}) => ({ title: "Pharmacy", type: "medication", on_date: "2026-12-28", ...over });
const started = (shelf) => {
  const family = open(shelf);
  family.startFamily({ name: "Meera", relation: "Mum" }, ME);
  return family;
};

test("the example family opens with a real decision, on any day of the week", () => {
  for (let day = 21; day <= 27; day += 1) {
    const family = new Family(new Shelf(), () => `2026-12-${day}`);
    const start = family.view();
    assert.equal(start.tasks.length, 26);
    family.applyMoves(family.suggestMoves());
    const { fairness, decision } = family.view();
    assert.ok(fairness.spread_pct <= start.fairness.spread_pct - 5, "moves alone help");
    assert.equal(fairness.proportional, false);
    assert.equal(decision.previews[0].proportional, true, `paid help settles it on day ${day}`);
    family.decide(decision.id, 1);
    assert.equal(family.view().decision, null);
    assert.equal(family.view().fairness.spread_pct, decision.previews[0].spread_pct, "the preview was the truth");
  }
});

test("a private reason never leaves its owner", () => {
  const family = started();
  family.addTask(task());
  assert.match(JSON.stringify(family.view()), /zebra-lantern/, "the owner still sees their own");
  for (const [where, value] of Object.entries({ agents: family.agentView(), file: family.exportPlan(), split: family.checkMoves([{ task_id: "x", to: "y" }]) })) {
    assert.doesNotMatch(JSON.stringify(value), /chemo|zebra/i, where);
  }
  const demo = open();
  for (const viewer of ["amina", "rian", "farah"]) {
    demo.viewAs(viewer);
    const all = privateWords(demo);
    const others = privateWords(demo, viewer);
    assert.ok(all.length > 3 && (viewer === "farah" || others.length > 3), "the example has reasons to protect");
    for (const word of all) {
      assert.ok(!JSON.stringify(demo.agentView()).includes(word), `${word} reached the agents`);
      assert.ok(!demo.exportPlan().includes(word), `${word} is in the file`);
    }
    for (const word of others) assert.ok(!JSON.stringify(demo.view()).includes(word), `${viewer} can read ${word}`);
  }
});

test("a refusal changes nothing", () => {
  const family = open();
  const before = JSON.stringify(family.data);
  const { tasks, decision } = family.view();
  const night = tasks.find((t) => t.type === "night" && t.on_date > DAY).id;
  const tries = [
    () => family.assignTask(night, "farah"),
    () => family.assignTask(night, "nobody"),
    () => family.assignTask("missing", "amina"),
    () => family.addTask(task({ title: " " })),
    () => family.addTask(task({ on_date: "2026-02-30" })),
    () => family.addTask(task({ time: "25:00" })),
    () => family.addTask(task({ type: "banking" })),
    () => family.decide(decision.id, 9),
    () => family.decide("old", 1),
    () => family.decide(decision.id, 1, 999),
    () => family.applyMoves([{ task_id: night, to: "farah" }]),
    () => family.applyMoves([]),
    () => family.setReason("not-mine", "x"),
  ];
  for (const attempt of tries) {
    assert.throws(attempt, Refusal);
    assert.equal(JSON.stringify(family.data), before, attempt.toString());
  }
});

test("someone's agent turns extra work down for them, but never their own choice", () => {
  const family = open();
  const { tasks, assignments } = family.view();
  const other = tasks.find((t) => t.on_date > DAY && assignments[t.id] !== "amina" && family.view().eligible[t.id].includes("amina"));
  family.viewAs("rian");
  assert.throws(() => family.assignTask(other.id, "amina"), /Amina's agent said no/);
  family.viewAs("amina");
  assert.equal(family.assignTask(other.id, "amina").ok, true);
});

test("suggested moves apply once, and an old version is refused", () => {
  const family = open();
  const moves = family.suggestMoves();
  const { version } = family.agentView();
  const check = family.checkMoves(moves);
  assert.ok(check.ok && check.fairer);
  assert.equal(family.applyMoves(moves, version).gap_pct, check.gap_after_pct);
  assert.throws(() => family.applyMoves(moves, version), /changed since/);
});

test("a plan file goes to a sibling and back, reasons staying home", () => {
  const priya = started();
  const mine = priya.view().me;
  priya.addTask(task());
  const sam = open();
  sam.openPlan(sam.readPlan(priya.exportPlan()), SAM);
  assert.equal(sam.view().members.length, 2);
  assert.ok(!JSON.stringify(sam.data).includes("zebra"));
  sam.addTask(task({ title: "Bank visit", type: "finance" }));

  const back = priya.readPlan(sam.exportPlan());
  assert.equal(back.me, mine, "it knows who you were");
  priya.openPlan(back, mine);
  assert.equal(priya.view().tasks.length, 2);
  assert.match(JSON.stringify(priya.view()), /zebra-lantern/, "your own reason is still here");
});

test("a plan file is not trusted", () => {
  const family = open();
  for (const bad of ["", "[]", "{}", '{"kind":"carrytogether-plan"}', '{"kind":"carrytogether-plan","state":{"members":[],"tasks":[{}],"recipient":{"name":"x"},"id":"f"}}']) {
    assert.throws(() => family.readPlan(bad), Refusal, bad);
  }
  const file = JSON.parse(started().exportPlan());
  file.state.members[0].avatar = "https://tracker.example/pixel.png";
  assert.throws(() => family.readPlan(JSON.stringify(file)), /photo/i);
});

test("the plan survives a reload, and blocked storage is said out loud", () => {
  const shelf = new Shelf();
  started(shelf).addTask(task());
  assert.equal(open(shelf).view().tasks.length, 1);
  const blocked = { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem() {} };
  const family = open(blocked);
  family.addTask(task());
  assert.equal(family.view().save_failed, true);
});

test("changing limits deals the work again and keeps to them", () => {
  const family = started();
  family.openPlan(family.readPlan(family.exportPlan()), SAM);
  for (const on_date of ["2026-12-28", "2026-12-29", "2026-12-30"]) family.addTask(task({ on_date }));
  family.setLimits(["Mon"], []);
  const { tasks, assignments, me } = family.view();
  assert.notEqual(assignments[tasks.find((t) => t.on_date === "2026-12-28").id], me);
});

test("dates the visitor says in words are worked out in code", () => {
  const monday = "2026-12-28";
  const said = { today: monday, Tomorrow: "2026-12-29", Tue: "2026-12-29", tuesday: "2026-12-29", mon: "2027-01-04", "2027-02-01": "2027-02-01", "2027-02-30": null, soon: null, t: null };
  for (const [words, date] of Object.entries(said)) assert.equal(dateMeant(words, monday), date, words);
  const tuesday = (title) => ({ title, type: "visit", date: "Tue" });
  const split = splitFairly({ people: [{ name: "Priya" }, { name: "Sam", days_off: ["Tue"] }, { name: "Lee" }], tasks: ["A", "B", "C"].map(tuesday) });
  assert.deepEqual(split.people[1].tasks, []);
  assert.equal(splitFairly({ people: [{ name: "A" }, { name: "B" }], tasks: [{ title: "X", type: "visit", date: "whenever" }] }).ok, false);
});
