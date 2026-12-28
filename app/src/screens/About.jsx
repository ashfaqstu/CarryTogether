import React from "react";
import { go } from "../store.js";
import HeroAnimation from "../components/HeroAnimation.jsx";
import { Lock, Scale, Shield } from "../components/Icons.jsx";

const PROMISES = [
  [Lock, "Your reasons stay yours", "Your family sees which days and work you cannot do, never why. Reasons stay on your device, and no agent is given them."],
  [Scale, "Fair is measured, not guessed", "The split is worked out in code, against what each person said they can carry. No AI model does the sums."],
  [Shield, "Your family decides", "Agents look for a fairer split inside everyone's limits. When there is none, you get the real options and choose."],
];

export default function About() {
  return (
    <div className="page">
      <div className="landing">
        <div>
          <h1>Nobody should carry the care of a parent alone.</h1>
          <p className="landing-lede">
            In three out of four families, one adult child ends up doing it all. Nobody decided that. Sharing it out is just a hard thing to talk about. So each of
            you says what you can carry, and your agents have that talk.
          </p>
          <div className="row-actions landing-actions">
            <button type="button" className="btn btn-primary" onClick={() => go("start")}>
              Start with your family
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => go("plan")}>
              Look around first
            </button>
          </div>
        </div>
        <HeroAnimation />
      </div>

      <section className="section">
        <div className="promises">
          {PROMISES.map(([Icon, title, body]) => (
            <div key={title} className="promise">
              <span className="glyph">
                <Icon size={16} />
              </span>
              <h2>{title}</h2>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>What the agents do</h2>
        </div>
        <ol className="steps">
          <li>
            <div>
              <h3>The coordinator talks with you</h3>
              <p>It reads the plan, adds and moves tasks, and calls in the other two.</p>
            </div>
          </li>
          <li>
            <div>
              <h3>The negotiator looks for a fairer split</h3>
              <p>It tries swaps, hears what each person's agent says, and proposes the best one. You say yes or no.</p>
            </div>
          </li>
          <li>
            <div>
              <h3>The decision keeper records your choice</h3>
              <p>Only after you have picked an option and confirmed it.</p>
            </div>
          </li>
          <li>
            <div>
              <h3>Other sites can ask too</h3>
              <p>This is an open agent site. Any other agent site can use its fair-split calculator. Your family's plan is never shared with them.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="section">
        <p className="muted small">
          The three in four figure: Leopold, Raab and Engelhardt, Journal of Marriage and Family, 2014. The agents run in your browser on the open Agentic Web
          runtime from Cognizant AI Lab. The site's relay asks an AI model through Otari, or on Cloudflare when Otari is not available.
        </p>
      </section>
    </div>
  );
}
