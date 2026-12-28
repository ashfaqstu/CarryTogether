import React, { useEffect, useState } from "react";
import { go, page, useFamily } from "./store.js";
import { useCrew } from "./crew.js";
import { Bell, Calendar, Info, Plus, Sparkles, User } from "./components/Icons.jsx";
import Face from "./components/Face.jsx";
import { Brand, ThemeToggle } from "./components/ui.jsx";
import AddTask from "./components/AddTask.jsx";
import Plan from "./screens/Plan.jsx";
import Decide from "./screens/Decide.jsx";
import You from "./screens/You.jsx";
import Agents from "./screens/Agents.jsx";
import Welcome from "./screens/Welcome.jsx";
import Start from "./screens/Start.jsx";

const NAV = [
  { id: "plan", label: "Plan", icon: Calendar },
  { id: "agents", label: "Agents", icon: Sparkles },
  { id: "decide", label: "Decide", icon: Bell },
  { id: "you", label: "My limits", icon: User },
];
const SCREENS = { plan: Plan, decide: Decide, agents: Agents, you: You, start: Start, welcome: Welcome };

const routeFromHash = () => {
  const route = window.location.hash.replace(/^#\/?/, "");
  return Object.hasOwn(SCREENS, route) ? route : page.hasOwn() ? "plan" : "welcome";
};

export default function App() {
  const family = useFamily();
  const crew = useCrew();
  const [route, setRoute] = useState(routeFromHash);
  const [adding, setAdding] = useState(false);
  const [day, setDay] = useState(family.today);

  useEffect(() => {
    const onHash = () => {
      // Links inside an agent's answer are not screens; leave the page where it is.
      if (window.location.hash && !window.location.hash.startsWith("#/")) return;
      setRoute(routeFromHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  if (route === "welcome") return <Welcome />;

  const { recipient, self, decision } = family;
  const Screen = SCREENS[route];
  const current = (id) => (route === id ? "page" : undefined);
  const add = () => setAdding(true);

  return (
    <div className="shell">
      <header className="topbar">
        <Brand />
        <ThemeToggle />
      </header>

      <aside className="rail">
        <Brand />
        <div className="rail-recipient">
          <Face person={{ avatar: recipient.avatar, initials: recipient.name[0].toUpperCase(), color: "var(--accent)" }} size={40} />
          <div>
            <strong>{recipient.name}</strong>
            <span>{recipient.relation === "Someone else" ? "Being cared for" : recipient.relation}</span>
          </div>
        </div>
        <nav className="rail-nav" aria-label="Main">
          {NAV.map(({ id, label, icon: Icon }) => (
            <a key={id} href={`#/${id}`} className="rail-link" aria-current={current(id)}>
              <Icon size={17} />
              {label}
              {id === "agents" && crew.running && <i className="crew-spin rail-busy" role="img" aria-label="working" />}
              {id === "decide" && decision && (
                <span className="rail-count" aria-label="1 waiting">
                  1
                </span>
              )}
            </a>
          ))}
        </nav>
        <button type="button" className="btn btn-primary btn-block rail-add" onClick={add}>
          <Plus size={16} />
          Add a task
        </button>
        <div className="rail-spacer" />
        <a href="#/welcome" className="rail-link">
          <Info size={17} />
          How it works
        </a>
        <div className="rail-me">
          <a href="#/you" className="rail-me-link">
            <Face person={self} size={30} />
            <span className="rail-me-name">{self.name}</span>
          </a>
          <ThemeToggle />
        </div>
      </aside>

      <main className="work">
        {family.demo && route !== "start" && <DemoBar family={family} />}
        {family.save_failed && <p className="alert save-alert">This browser is not letting CarryTogether save. Your changes last until you close the tab.</p>}
        <Screen onAdd={add} day={day} onDay={setDay} key={route} />
      </main>

      <nav className="tabbar" aria-label="Main">
        {NAV.map(({ id, label, icon: Icon }) => (
          <a key={id} href={`#/${id}`} aria-current={current(id)}>
            <Icon size={19} />
            {label}
            {id === "decide" && decision && <b className="tabbar-pip">1</b>}
          </a>
        ))}
        <button type="button" onClick={add}>
          <Plus size={19} />
          Add
        </button>
      </nav>

      {adding && <AddTask on={route === "plan" ? day : family.today} onAdded={setDay} onClose={() => setAdding(false)} />}
    </div>
  );
}

/** Says plainly that this family is made up, and is the way out of it. */
function DemoBar({ family }) {
  return (
    <div className="demo-bar">
      <span className="demo-who">
        <span id="demo-label">Example family, seen as</span>
        <span className="segmented" role="group" aria-labelledby="demo-label">
          {family.people.map((p) => (
            <button type="button" key={p.id} aria-pressed={p.isMe} onClick={() => page.viewAs(p.id)}>
              {p.shortName}
            </button>
          ))}
        </span>
      </span>
      <span className="row-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => page.resetDemo()}>
          Reset
        </button>
        {page.hasOwn() ? (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => page.openOwn()}>
          Back to your family
        </button>
      ) : (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => go("start")}>
          Use it with my family
        </button>
      )}
      </span>
    </div>
  );
}
