// The JavaScript engine must agree with the original Python one, number for number.
// parity.json holds the Python engine's answers for the demo family and 249 random ones.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bestPaidHelp, deal, fairnessReport, findFairer, isFairer, toPosition, whyNot } from "../docs/core/engine.js";

const cases = JSON.parse(readFileSync(new URL("./parity.json", import.meta.url)));

function same(actual, expected) {
  // Python 3.12 sums floats with compensation, so an exact tie can round the other way.
  const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.00101, `${what}: ${a} against ${b}`);
  near(actual.mean_adjusted_share, expected.mean_adjusted_share, "mean");
  near(actual.max_deviation, expected.max_deviation, "spread");
  assert.equal(actual.proportional, expected.proportional);
  assert.equal(actual.envy_free, expected.envy_free);
  assert.deepEqual(actual.unassigned, expected.unassigned_tasks);
  for (const [i, b] of expected.burdens.entries()) {
    const mine = actual.burdens[i];
    assert.equal(mine.principal_id, b.principal_id);
    assert.equal(mine.task_count, b.task_count);
    near(mine.weighted_burden, b.weighted_burden, "load");
    near(mine.adjusted_share, b.adjusted_share, "share");
    assert.ok(Math.abs(mine.percent_of_total - b.percent_of_total) < 0.101);
  }
}

test("fairness, eligibility, dealing and paid help match the Python engine", () => {
  for (const [i, c] of cases.entries()) {
    const positions = c.members.map(toPosition);
    for (const t of c.tasks) {
      assert.deepEqual(positions.filter((p) => !whyNot(p, t, 2)).map((p) => p.id), c.eligible[t.id], `case ${i}`);
    }
    assert.deepEqual(deal(positions, c.tasks), c.deal, `case ${i}`);
    same(fairnessReport(positions, c.tasks, c.deal), c.dealt);
    same(fairnessReport(positions, c.tasks, c.random), c.measured);
    if (c.paid) {
      const help = bestPaidHelp(positions, c.tasks, c.random, Object.keys(c.random));
      assert.equal(help === null, c.paid.spread === null, `case ${i}`);
      if (help) assert.ok(Math.abs(help.spread - c.paid.spread) < 0.00101, `case ${i}`);
    }
  }
});

test("looking for a fairer split never breaks a limit and never makes it worse", () => {
  for (const c of cases.slice(0, 80)) {
    const positions = c.members.map(toPosition);
    const before = fairnessReport(positions, c.tasks, c.deal);
    const after = findFairer(positions, c.tasks, c.deal, Object.keys(c.deal));
    assert.ok(!after.moves.length || isFairer(after.report, before));
    for (const [id, who] of Object.entries(after.assignments)) {
      const held = Object.values(after.assignments).filter((p) => p === who).length - 1;
      assert.equal(whyNot(positions.find((p) => p.id === who), c.tasks.find((t) => t.id === id), held), null);
    }
  }
});
