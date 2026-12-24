import React, { useEffect, useState } from "react";
import { RELATIONS, REFUSABLE, TASK_TYPES, attempt, go, page, useFamily } from "../store.js";
import { Lock, Plus } from "../components/Icons.jsx";
import Face from "../components/Face.jsx";
import { CapacityField, DAY_OPTIONS, DistanceField, typeOptions } from "../components/ProfileFields.jsx";
import { CloseButton, Dialog, ErrorLine, Toggles, useToast } from "../components/ui.jsx";

export default function You() {
  const family = useFamily();
  const [toast, say] = useToast();
  const [error, setError] = useState("");
  const { self, demo } = family;
  const save = (change, message) => {
    const problem = attempt(change);
    setError(problem);
    if (!problem) say(message);
  };

  return (
    <div className="page page-narrow">
      {toast}
      <header className="page-head">
        <div className="you-head">
          <Face person={self} size={56} />
          <div>
            <h1>{self.name}</h1>
            <p>What you can carry, what you cannot, and how your agent speaks for you.</p>
          </div>
        </div>
      </header>
      <ErrorLine error={error} />
      <Carry key={`carry-${self.id}`} self={self} save={save} />
      <Limits key={`limits-${self.id}`} self={self} save={save} />
      <Voice self={self} save={save} />
      <FamilySection family={family} save={save} />
      {demo ? (
        <Group title="The example" hint="This family is made up. Try anything, then put it back.">
          <div className="row-actions">
            <button type="button" className="btn btn-secondary" onClick={() => save(() => page.resetDemo(), "The example is back as it was")}>
              Reset the example
            </button>
            <button type="button" className="btn btn-primary" onClick={() => go("start")}>
              Start with your family
            </button>
          </div>
        </Group>
      ) : (
        <Sharing family={family} say={say} />
      )}
    </div>
  );
}

function Group({ title, hint, children }) {
  return (
    <section className="settings-grid">
      <header>
        <h2>{title}</h2>
        <p>{hint}</p>
      </header>
      <div className="form">{children}</div>
    </section>
  );
}

function readPhoto(event, onLoad, onError) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  if (file.size > 1_000_000) return onError("That photo is too large. Please use one under 1 MB.");
  const reader = new FileReader();
  reader.onload = () => onLoad(reader.result);
  reader.readAsDataURL(file);
}

function Photo({ avatar, onChange }) {
  const [error, setError] = useState("");
  return (
    <div className="field">
      <div className="row-actions">
        <label className="btn btn-secondary btn-sm file-btn">
          {avatar ? "Change photo" : "Add a photo"}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => readPhoto(e, onChange, setError)} />
        </label>
        {avatar && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>
            Remove photo
          </button>
        )}
      </div>
      <ErrorLine error={error} />
    </div>
  );
}

function Carry({ self, save }) {
  const [name, setName] = useState(self.name);
  const [capacity, setCapacity] = useState(Math.round(self.capacity * 100));
  return (
    <Group title="What you can carry" hint="Changing this shares the open tasks out again.">
      <div className="field">
        <label className="field-label" htmlFor="me-name">
          Your name
        </label>
        <input
          id="me-name"
          className="input"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => (name.trim() ? name.trim() !== self.name && save(() => page.updateMe({ name }), "Name saved") : setName(self.name))}
        />
      </div>
      <CapacityField
        value={capacity}
        onChange={setCapacity}
        onCommit={() => capacity / 100 !== self.capacity && save(() => page.updateMe({ capacity: capacity / 100 }), "Saved, and the split worked out again")}
      />
      <DistanceField value={self.distance_km} onChange={(distance_km) => save(() => page.updateMe({ distance_km }), "Saved, and the split worked out again")} />
      <Photo avatar={self.avatar} onChange={(avatar) => save(() => page.updateMe({ avatar }), "Photo saved")} />
    </Group>
  );
}

function Limits({ self, save }) {
  const days = self.constraints.flatMap((c) => c.blocks_weekdays);
  const refuses = self.constraints.flatMap((c) => c.blocks_task_types);
  const kinds = [...new Set([...REFUSABLE, ...refuses])];
  const set = (d, r) => save(() => page.setLimits(d, r), "Saved, and the split worked out again");
  return (
    <Group title="What you cannot do" hint="Your family sees the limit. They never see why.">
      <Toggles legend="Days you cannot do" kind="day" options={DAY_OPTIONS} value={days} onChange={(d) => set(d, refuses)} />
      <Toggles legend="Work you cannot take" options={typeOptions(kinds)} value={refuses} onChange={(r) => set(days, r)} />
      {self.constraints.map((c) => (
        <Reason key={c.id} limit={c} save={save} />
      ))}
    </Group>
  );
}

function Reason({ limit, save }) {
  const [text, setText] = useState(limit.reason);
  useEffect(() => setText(limit.reason), [limit.reason]);
  return (
    <div className="private">
      <label className="field-label private-label" htmlFor={`reason-${limit.id}`}>
        <Lock size={14} />
        Why: {limit.summary}
      </label>
      <textarea id={`reason-${limit.id}`} className="textarea" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} />
      <span className="field-hint">For your eyes only. It stays on this device. Your family and the agents only know there is a reason.</span>
      {text.trim() !== limit.reason && (
        <div className="row-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => save(() => page.setReason(limit.id, text), "Saved for you alone")}>
            Save reason
          </button>
        </div>
      )}
    </div>
  );
}

function Voice({ self, save }) {
  const { speak_up, lighten } = self.voice;
  const set = (voice) => save(() => page.updateMe({ voice: { speak_up, lighten, ...voice } }), "Your agent will do that");
  return (
    <Group title="Your agent" hint="Saying this is too much is hard. It can say it for you.">
      <label className="switch">
        <input type="checkbox" checked={speak_up} onChange={(e) => set({ speak_up: e.target.checked })} />
        <span>
          <strong>Speak up for me when my share is too big</strong>
          <small>It says how far over an even share you are, and turns down more work for you while that lasts.</small>
        </span>
      </label>
      {speak_up && <Toggles legend="Ask for this to be lightened first" options={typeOptions(TASK_TYPES)} value={lighten} onChange={(l) => set({ lighten: l })} />}
    </Group>
  );
}

function FamilySection({ family, save }) {
  const { recipient, people } = family;
  const [editing, setEditing] = useState(false);
  return (
    <Group title="Your family" hint={`Everyone sharing the care of ${recipient.name}.`}>
      {people.map((p) => (
        <div key={p.id} className="member-row">
          <Face person={p} size={40} />
          <div>
            <strong>
              {p.name}
              {p.isMe ? " (you)" : ""}
            </strong>
            <span>
              Can take on {Math.round(p.capacity * 100)}%. {p.constraints.map((c) => c.summary).join(" ") || "No limits."}
            </span>
          </div>
        </div>
      ))}
      <div className="row-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}>
          Edit {recipient.name}'s details
        </button>
      </div>
      {editing && <EditRecipient recipient={recipient} save={save} onClose={() => setEditing(false)} />}
    </Group>
  );
}

function EditRecipient({ recipient, save, onClose }) {
  const [values, setValues] = useState(recipient);
  return (
    <Dialog label="Who you are caring for" onClose={onClose}>
      <div className="overlay-head">
        <h2>Who you are caring for</h2>
        <CloseButton onClose={onClose} />
      </div>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          save(() => page.updateRecipient(values), "Details saved");
          onClose();
        }}
      >
        <RecipientFields values={values} onChange={setValues} />
        <Photo avatar={values.avatar} onChange={(avatar) => setValues({ ...values, avatar })} />
        <button type="submit" className="btn btn-primary btn-block" disabled={!values.name.trim()}>
          Save
        </button>
      </form>
    </Dialog>
  );
}

export function RecipientFields({ values, onChange }) {
  return (
    <>
      <div className="field">
        <label className="field-label" htmlFor="recipient-name">
          Their name
        </label>
        <input id="recipient-name" className="input" value={values.name} maxLength={80} required autoFocus onChange={(e) => onChange({ ...values, name: e.target.value })} />
      </div>
      <fieldset className="field">
        <legend className="field-label">Who they are to you</legend>
        <div className="chips">
          {RELATIONS.map((r) => (
            <button type="button" key={r} className="chip" aria-pressed={values.relation === r} onClick={() => onChange({ ...values, relation: r })}>
              {r}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );
}

/** No accounts and no server: a sibling gets the plan as a file. */
function Sharing({ family, say }) {
  const [removing, setRemoving] = useState(false);
  const download = () => {
    const url = URL.createObjectURL(new Blob([page.exportPlan()], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `carrytogether-${family.recipient.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "plan"}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say("Plan saved to a file, without any private reasons");
  };
  return (
    <Group title="Share the plan" hint="The plan lives on this device. Send the file to a sibling, and they open it here to add themselves.">
      <div className="row-actions">
        <button type="button" className="btn btn-primary" onClick={download}>
          Save plan file
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => go("start")}>
          <Plus size={16} /> Open a plan file
        </button>
      </div>
      <p className="field-hint">No private reasons are in the file, not even yours. When someone changes the plan, they send the file back.</p>
      <div className="row-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => page.openDemo()}>
          Look at the example family
        </button>
        {!removing && (
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setRemoving(true)}>
            Remove from this device
          </button>
        )}
      </div>
      {removing && (
        <div className="notice stack">
          <p>This deletes the plan and your private reasons from this browser. Files you have sent are not touched.</p>
          <div className="row-actions">
            <button type="button" className="btn btn-danger-solid btn-sm" onClick={() => page.deleteOwn()}>
              Delete it
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemoving(false)}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </Group>
  );
}
