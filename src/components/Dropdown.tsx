import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export interface DropdownOption {
  label: string;
  /** Extra class for the option and, once picked, the closed menu (e.g. a grade's colour). */
  className?: string;
}

/** A labelled drop-down drawn by us, because browsers don't all colour the options of a <select>. The value is the option's index. */
export function Dropdown({ label, options, value, onChange }: { label: string; options: DropdownOption[]; value: number; onChange: (index: number) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(value);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const show = () => {
    setActive(value);
    setOpen(true);
  };
  const pick = (i: number) => {
    onChange(i);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Tab") return setOpen(false);
    const move = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: options.length - 1 }[e.key];
    if (move !== undefined) {
      e.preventDefault();
      if (open) setActive(Math.max(0, Math.min(options.length - 1, move)));
      else show();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) pick(active);
      else show();
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div className="dropdown" ref={box}>
      <span className="dropdown__label" id={`${id}-label`}>
        {label}
      </span>
      <button
        type="button"
        role="combobox"
        className="dropdown__btn"
        aria-labelledby={`${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <span className={options[value].className}>{options[value].label}</span>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <ul className="dropdown__list" role="listbox" id={`${id}-list`} aria-labelledby={`${id}-label`}>
          {options.map((o, i) => (
            <li
              key={o.label}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === value}
              className={`${o.className ?? ""} ${i === active ? "is-active" : ""}`}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(i)}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
