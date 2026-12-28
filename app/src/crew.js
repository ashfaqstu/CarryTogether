/**
 * What the three agents are doing right now.
 *
 * docs/site.js passes on every event the agent runtime reports: an agent starting, a tool
 * running, its result. This file turns them into something to look at. Nothing here is
 * acted out: when no agent works, nothing moves.
 */

import { useSyncExternalStore } from "react";

export const CREW = [
  { id: "care_coordinator", name: "Coordinator", does: "Takes the job" },
  { id: "fairness_negotiator", name: "Negotiator", does: "Finds a fairer split" },
  { id: "decision_keeper", name: "Decision keeper", does: "Records your choice" },
];

// What each tool is called while it runs, and once it has worked.
const TOOLS = {
  website_get_plan: ["Reading the plan", "Read the plan"],
  website_check_moves: ["Testing moves", "Tested moves"],
  website_apply_moves: ["Asking you", "Made the moves"],
  website_make_family_decision: ["Asking you", "Recorded your choice"],
  website_add_task: ["Adding the task", "Added the task"],
  website_mark_task_done: ["Updating the task", "Updated the task"],
  website_move_task: ["Moving the task", "Moved the task"],
  website_split_work_fairly: ["Splitting the work", "Split the work"],
  fairness_negotiator: ["Handing over to the Negotiator", "Negotiator reported back"],
  decision_keeper: ["Handing over to the Decision keeper", "Decision keeper reported back"],
};

export const FAIR_JOB = "Make the split fairer.";

const IDLE = { running: false, job: "", steps: [], agents: {}, error: "" };
let state = { ...IDLE, status: "loading" };
let queued = null;
let spans = new Map();
const listeners = new Set();
const set = (change) => {
  state = { ...state, ...change };
  listeners.forEach((fn) => fn());
};

/** The agent a span belongs to: itself, or the nearest one above it. */
function agentOf(id) {
  for (let span = spans.get(id); span; span = spans.get(span.parent)) if (span.agent) return span.agent;
  return null;
}

const agent = (id, change) => ({ agents: { ...state.agents, [id]: { ...state.agents[id], ...change } } });

/** How a finished tool call went, in words that never claim more than happened. */
function outcome(event) {
  const preview = String(event.resultPreview || "");
  if (/"status":\s*"cancelled"/.test(preview)) return ["no", "You said no"];
  if (event.status === "error" || /^Error/.test(preview) || /"ok":\s*false/.test(preview)) return ["no", "Did not go through"];
  return ["done", TOOLS[event.tool]?.[1] || "Done"];
}

function onEvent(event) {
  if (event.phase === "start") spans.set(event.id, { parent: event.parent, agent: event.kind === "agent" ? event.agent : null });
  if (event.kind === "run") {
    if (event.phase === "start") {
      spans = new Map([[event.id, {}]]);
      set({ ...IDLE, running: true, job: event.input });
    }
    if (event.phase === "end") set({ running: false, error: event.status === "error" ? event.error || "The agents could not finish." : "" });
    return;
  }
  if (!state.running) return;
  if (event.kind === "agent") {
    if (event.phase === "start") set(agent(event.agent, { status: "working", doing: "Thinking" }));
    if (event.phase === "end") set(agent(event.agent, { status: event.status === "error" ? "idle" : "done", doing: "" }));
  }
  if (event.kind === "tool") {
    const who = agentOf(event.parent);
    if (!who) return;
    const handsOver = CREW.some((c) => c.id === event.tool);
    if (event.phase === "start") {
      const doing = TOOLS[event.tool]?.[0] || "Working";
      set({ ...agent(who, { status: handsOver ? "waiting" : "working", doing }), steps: [...state.steps, { id: event.id, who, text: doing, state: "now" }] });
    }
    if (event.phase === "end") {
      const [how, text] = outcome(event);
      const step = { id: event.id, who, text, state: how };
      // A hand-over ends after the steps inside it, so it moves to the end of the list.
      const steps = CREW.some((c) => c.id === event.tool) ? [...state.steps.filter((s) => s.id !== event.id), step] : state.steps.map((s) => (s.id === event.id ? step : s));
      set({ ...agent(who, { status: "working", doing: "Thinking" }), steps });
    }
  }
}

window.addEventListener("carrytogether:agent-event", (e) => onEvent(e.detail));
window.addEventListener("carrytogether:agents", (e) => {
  set({ status: e.detail });
  const job = queued;
  queued = null;
  if (job && e.detail === "ready") giveJob(job);
});

/** Give the agents a job in plain words. It waits if they are still loading. */
export function giveJob(words) {
  if (state.running) return;
  if (state.status === "loading") {
    queued = words;
    set({ job: words });
    return;
  }
  if (state.status !== "ready") {
    set({ ...IDLE, job: words });
    return;
  }
  document.querySelector("#ns-input").value = words;
  document.querySelector("#ns-send").click();
}

export function useCrew() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
}
