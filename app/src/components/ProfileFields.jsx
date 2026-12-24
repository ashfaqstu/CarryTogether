import React from "react";
import { DAY_NAMES, DISTANCES, REFUSABLE, TYPE_META, WEEKDAYS } from "../store.js";
import { Lock } from "./Icons.jsx";
import { Toggles } from "./ui.jsx";

export const EMPTY_PROFILE = { name: "", capacity: 70, distance_km: 10, days_off: [], refuses: [], private_reason: "" };
export const toProfile = (v) => ({ ...v, capacity: v.capacity / 100 });

export const DAY_OPTIONS = WEEKDAYS.map((d) => ({ id: d, label: d, name: DAY_NAMES[d] }));
export const typeOptions = (types = REFUSABLE) => types.map((t) => ({ id: t, label: TYPE_META[t].label }));

export function CapacityField({ value, onChange, onCommit }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor="capacity">
        How much of the care you can take on
      </label>
      <div className="range-row">
        <input
          id="capacity"
          className="range"
          type="range"
          min="20"
          max="100"
          step="5"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={onCommit}
          onKeyUp={onCommit}
          onBlur={onCommit}
        />
        <span className="range-value">{value}%</span>
      </div>
      <span className="field-hint">Your share is measured against this, not split evenly.</span>
    </div>
  );
}

export function DistanceField({ value, onChange }) {
  const listed = DISTANCES.some((d) => d.value === value);
  return (
    <div className="field">
      <label className="field-label" htmlFor="distance">
        How far you live from them
      </label>
      <select id="distance" className="select" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {!listed && <option value={value}>{value} km</option>}
        {DISTANCES.map((d) => (
          <option key={d.value} value={d.value}>
            {d.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Everything a person says about themselves on the way in, started or joined. */
export default function ProfileFields({ values, onChange }) {
  const set = (key) => (value) => onChange({ ...values, [key]: value });
  const limited = values.days_off.length > 0 || values.refuses.length > 0;
  return (
    <>
      <div className="field">
        <label className="field-label" htmlFor="profile-name">
          Your name
        </label>
        <input id="profile-name" className="input" value={values.name} maxLength={80} autoComplete="name" required onChange={(e) => set("name")(e.target.value)} />
      </div>
      <CapacityField value={values.capacity} onChange={set("capacity")} />
      <DistanceField value={values.distance_km} onChange={set("distance_km")} />
      <Toggles legend="Days you cannot do" kind="day" options={DAY_OPTIONS} value={values.days_off} onChange={set("days_off")} />
      <Toggles legend="Work you cannot take" options={typeOptions()} value={values.refuses} onChange={set("refuses")} />
      {limited && (
        <div className="private">
          <label className="field-label private-label" htmlFor="profile-reason">
            <Lock size={14} />
            The reason, if you would rather not say it out loud
          </label>
          <textarea id="profile-reason" className="textarea" value={values.private_reason} maxLength={1000} onChange={(e) => set("private_reason")(e.target.value)} />
          <span className="field-hint">For your eyes only. It stays on this device, and no agent is ever given it.</span>
        </div>
      )}
    </>
  );
}
