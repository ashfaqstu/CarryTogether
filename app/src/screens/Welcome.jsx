import React from "react";
import { go } from "../store.js";
import Crew from "../components/Crew.jsx";
import HeroAnimation from "../components/HeroAnimation.jsx";
import { Lock, Scale, Users } from "../components/Icons.jsx";
import { Brand, ThemeToggle } from "../components/ui.jsx";

const PROMISES = [
  [Lock, "Private reasons stay private", "Not even the agents see them."],
  [Scale, "Fair is measured", "By code, never guessed by AI."],
  [Users, "Your family decides", "Agents ask before big changes."],
];

/** The first thing anyone sees: what this does, shown rather than told. */
export default function Welcome() {
  return (
    <div className="welcome">
      <header className="welcome-bar">
        <Brand />
        <span className="welcome-links">
          <a href="#/agents" aria-controls="assistant" className="btn btn-ghost">
            Agents
          </a>
          <ThemeToggle />
        </span>
      </header>
      <main>
        <div className="landing">
          <div>
            <h1>Nobody should care for a parent alone.</h1>
            <p className="landing-lede">Three AI agents find a fair split. Your family says yes.</p>
            <div className="row-actions landing-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={() => go("agents")}>
                See it work
              </button>
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => go("start")}>
                Use it with my family
              </button>
            </div>
          </div>
          <HeroAnimation />
        </div>

        <section aria-labelledby="crew-title">
          <h2 id="crew-title">Meet the agents</h2>
          <Crew still />
        </section>

        <section className="promises" aria-label="What we promise">
          {PROMISES.map(([Icon, title, body]) => (
            <div key={title} className="promise">
              <span className="crew-icon">
                <Icon size={22} />
              </span>
              <h2>{title}</h2>
              <p>{body}</p>
            </div>
          ))}
        </section>

        <footer className="muted small">
          In 3 of 4 families, one adult child becomes the caregiver (Leopold, Raab and Engelhardt, 2014). The agents are a Neuro SAN network running in your browser on
          Cognizant AI Lab's Agentic Web runtime. AI answers come through Otari, or Cloudflare when Otari is not available. Other agent sites can use our fair-split tool,
          and never see your plan.
        </footer>
      </main>
    </div>
  );
}
