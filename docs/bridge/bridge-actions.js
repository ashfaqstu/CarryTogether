/**
 * What other agent sites may use: the fair-split calculator, and nothing else.
 *
 * It works only on the people and tasks the caller sends. The family on the page,
 * its plan and its private reasons are not shared: no action here can read them.
 */

import { SPLIT_SCHEMA, splitFairly } from "../core/splitter.js";

export function registerActions(actions) {
  actions.register({
    name: "split_work_fairly",
    description: "Share a list of tasks fairly between named people, inside each person's days off, refused kinds of work and how much they can carry. Call it when the request gives people and dated tasks. Send only names and limits, never the reason for a limit. Returns who does what, each share of the load and what nobody can take. Saves nothing.",
    effect: "read",
    availability: "bridge",
    // Any site: a pure calculation on what the caller sends, with no data of ours in it.
    callerOrigins: ["*"],
    inputSchema: SPLIT_SCHEMA,
    execute: splitFairly,
  });
}
