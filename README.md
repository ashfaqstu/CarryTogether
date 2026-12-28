# CarryTogether

**Three AI agents share the care of a parent fairly. The family says yes.**

Live site: https://ashfaqstu.github.io/CarryTogether/
Agent network: `https://ashfaqstu.github.io/CarryTogether/carrytogether`

In three out of four families, one adult child becomes the caregiver ([Leopold, Raab and Engelhardt, 2014](https://doi.org/10.1111/jomf.12099)). Care apps can show that one person is doing more. They cannot change it, because that means negotiating between people who each have limits they may not want to explain.

CarryTogether does that part. Each person says what they can carry and what they cannot do. Agents look for a fairer split inside those limits, and ask the family only when no fair split exists.

## Try it in a minute

The site opens on a made-up family, so there is nothing to set up.

1. Press **See it work**. Amina carries too much, and you can see it.
2. Press **Make it fair** and watch the agents work: the coordinator hands the job to the negotiator, which reads the plan, tests moves and asks you before it makes them. Two tasks move, and the gap goes from 35% to 23%.
3. That is still over the 15% this family allows, so the agents stop. Press **Decide** to see what each choice would change. Paid help for two tasks brings the gap to 12%.
4. Switch to Farah at the top, then open **My limits**. She has a private reason for not doing Fridays. Nobody else can see it, and neither can the agents.

No key or account is needed. The site pays for the agents' AI, up to a daily limit. When that is used up, **Do it without AI** finds the same moves with the site's own engine. **Reset** at the top puts the example back.

## The agents

This is not a chatbot. The agents have jobs, tools and limits, and they change the plan on the page. The **Agents** screen is drawn from the runtime's own events, so each agent lights up only while it is really working, and each step is listed when it has really happened.

The network is written in Neuro SAN HOCON ([docs/carrytogether.hocon](docs/carrytogether.hocon)) and runs in the visitor's browser on the open [Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) runtime from Cognizant AI Lab. Model calls go to the site's relay, which asks [Otari](https://otari.ai) first. When Otari cannot answer, such as when its credit is used up, `gpt-oss-120b` on Cloudflare Workers AI answers instead, inside a free daily allowance. Visitors can also use their own key.

```mermaid
flowchart LR
    V[Visitor] <--> C[care_coordinator]
    C -->|a fairer split| N[fairness_negotiator]
    C -->|the family has chosen| D[decision_keeper]
    C --> P[(The plan on the page)]
    N -->|check, then apply| P
    D -->|record| P
    O[Agents on other sites] -->|split_work_fairly only| B[Bridge: fair-split calculator]
```

| Agent | What only it can do |
| --- | --- |
| `care_coordinator` | Takes the job. Reads the plan, adds, moves and finishes single tasks. |
| `fairness_negotiator` | Starts from the best moves the engine finds, tests its own ideas when asked for something else, and applies them after the visitor confirms. |
| `decision_keeper` | Records the option the family chose, after the visitor confirms. It never chooses. |

Four rules are kept in code, not in a prompt:

- **Private reasons never reach a model.** The agents read `agentView()`, which is built field by field and has no place for a reason. The tests search everything sent to the model for them.
- **No model does the sums.** Shares, limits, gaps and dates come from one deterministic engine ([docs/core/engine.js](docs/core/engine.js)).
- **Limits always hold.** The buttons and the agents call the same methods, so neither can give Farah a Friday.
- **People confirm.** Moving several tasks, or recording a decision, first shows a question with the real effect.

## A fair-split tool any agent site can call

`split_work_fairly` takes people, their limits and dated tasks, and returns a measured fair split. It is shared through the bridge with every origin, reads nothing about the family on the page and keeps nothing. To use it, list the network URL above in one of your agents' `tools` and allow the origin `https://ashfaqstu.github.io` in your manifest.

## Where things are kept

There is no server and no account. The plan lives in the visitor's browser. To share it, save the plan file and send it to a sibling, who opens it and adds themselves. The file has no private reasons in it. It does not sync by itself.

If you give the agents a job, your words and the names, tasks and limits in the plan pass through this site's relay to an AI model on Otari or Cloudflare. The relay does not save them. It counts requests by IP address and clears the counts within about a day. If you add your own key in **AI settings**, the agents use that instead, and the key is stored in your browser.

## Run it

Node 22 or later.

```shell
npm install
npm test             # rules, privacy, and the agents through the real runtime with a scripted model
npm start            # http://localhost:8080/
npm run build        # after changing app/
npm run network      # after changing docs/carrytogether.hocon or docs/agent-manifest.json
```

`relay/` is a small Cloudflare Worker that pays for the agents' AI, so they need no key. It holds the site's Otari key as a secret, falls back to Cloudflare's free models, and limits requests per visitor and per day.

`docs/` is the published site. `docs/core/` holds the rules, `app/` the interface, `docs/site-actions.js` what the agents may do.

To repeat the challenge's conformance check, from a clone of `cognizant-ai-labs/agentic-web`:

```shell
node conformance/check_site.mjs https://ashfaqstu.github.io/CarryTogether/
```

## Where it came from

CarryTogether is based on [Shoulder](https://github.com/ahammadshawki8/Shoulder), which our team built in September 2026 for an earlier hackathon. It was rebuilt for the Open Agentic Web Challenge in December 2026.

- **Kept:** the idea, the fairness maths, the example family and the visual style.
- **New:** the agent network and its actions, the browser runtime in place of a Python server with Strands Agents on AWS, plans that stay on the device, the shared fair-split tool, and a simpler interface.
- **Checked:** the fairness engine was moved from Python to JavaScript. [tests/parity.json](tests/parity.json) holds the Python engine's answers for 250 families, and the new one must match them.

## Licence

MIT, see [LICENSE](LICENSE). `docs/runtime/`, `docs/bridge/action-bridge.html` and `tools/agentify-website/` are copied from Cognizant AI Lab's `agentic-web` under Apache 2.0, and `docs/site.js` and `tests/scripted_model.mjs` are adapted from it.
