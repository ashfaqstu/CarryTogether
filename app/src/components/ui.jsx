import React, { useCallback, useEffect, useRef, useState } from "react";
import { TYPE_META, useFamily } from "../store.js";
import { Car, Check, FileText, Heart, HomeIcon, Moon, Pill, Stethoscope, Sun, X } from "./Icons.jsx";

const GLYPHS = { Car, FileText, Heart, HomeIcon, Moon, Pill, Stethoscope };

export function TaskGlyph({ type, size = 16 }) {
  const Glyph = GLYPHS[TYPE_META[type]?.icon] || Heart;
  return (
    <span className="glyph" aria-hidden="true">
      <Glyph size={size} />
    </span>
  );
}

/** Two people side by side, the nearer one taking part of the other's weight. */
export function Brand() {
  return (
    <a className="brand" href="#/plan" aria-label="CarryTogether, go to the plan">
      <svg className="brand-mark" viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <circle cx="18.5" cy="8" r="3.4" fill="currentColor" opacity="0.45" />
        <path d="M11.5 25c0-5 3-8.2 7-8.2s7 3.2 7 8.2z" fill="currentColor" opacity="0.45" />
        <circle cx="10" cy="9.5" r="3.6" fill="currentColor" />
        <path d="M2.5 25.5c0-5.4 3.2-8.8 7.5-8.8s7.5 3.4 7.5 8.8z" fill="currentColor" />
      </svg>
      CarryTogether
    </a>
  );
}

const THEME_KEY = "carrytogether_theme";

export function ThemeToggle() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || "light");
  const next = theme === "dark" ? "light" : "dark";
  const flip = () => {
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* storage can be blocked; the theme then lasts until the tab closes */
    }
  };
  const label = `Switch to ${next} theme`;
  return (
    <button type="button" className="icon-btn" onClick={flip} aria-label={label} title={label}>
      {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}

export function useToast() {
  const [message, setMessage] = useState(null);
  const timer = useRef(null);
  const say = useCallback((text) => {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(null), 3500);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [
    <div key="toast" role="status">
      {message && (
        <div className="toast">
          <Check size={15} />
          {message}
        </div>
      )}
    </div>,
    say,
  ];
}

/** A native dialog: it traps focus, closes on Escape and gives focus back. */
export function Dialog({ label, side = false, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    // The browser would start on the close button. A form starts at its first field.
    dialog.querySelector("form input")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={side ? "sheet drawer" : "sheet modal"}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}

export function CloseButton({ onClose }) {
  return (
    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
      <X size={18} />
    </button>
  );
}

export function ErrorLine({ error }) {
  return error ? (
    <p className="alert" role="alert">
      {error}
    </p>
  ) : null;
}

/** A group of small buttons that turn on and off. */
export function Toggles({ legend, options, value, onChange, kind = "chip" }) {
  const flip = (id) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <fieldset className="field">
      <legend className="field-label">{legend}</legend>
      <div className={kind === "day" ? "days" : "chips"}>
        {options.map((o) => (
          <button type="button" key={o.id} className={kind} aria-pressed={value.includes(o.id)} aria-label={o.name} onClick={() => flip(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** One segment per person, sized by their share of the family's load. */
export function FairnessBar({ burdens, height }) {
  const family = useFamily();
  const total = burdens.reduce((sum, b) => sum + b.percent_of_total, 0);
  const style = height ? { height } : undefined;
  if (total <= 0) {
    return (
      <div className="fair-bar" style={style}>
        <span className="fair-bar-empty">No tasks shared yet</span>
      </div>
    );
  }
  return (
    <div className="fair-bar" style={style} role="img" aria-label={burdens.map((b) => `${b.name} ${Math.round(b.percent_of_total)} percent`).join(", ")}>
      {burdens.map((b) => (
        <span key={b.principal_id} className="fair-bar-part" style={{ flexBasis: `${b.percent_of_total}%`, background: family.person(b.principal_id)?.color }} />
      ))}
    </div>
  );
}
