import { useEffect, useRef, useState } from "react";
import { linkHandler } from "../lib/router";

export interface MenuItem {
  path: string;
  label: string;
  hint: string;
}

/** A tab with a drop-down list. Opens on hover (mouse) or tap/click; closes on navigation, outside taps and Escape. */
export function TabMenu({ label, items, path, active }: { label: string; items: MenuItem[]; path: string; active: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className={`tabmenu ${open ? "is-open" : ""}`} ref={box}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="tab tabmenu__btn"
        aria-haspopup="true"
        aria-expanded={open}
        aria-current={active ? "page" : undefined}
      >
        {label}
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="tabmenu__list">
        {items.map((e) => (
          <a
            key={e.path}
            href={e.path}
            onClick={(ev) => {
              linkHandler(e.path)(ev);
              setOpen(false);
              (document.activeElement as HTMLElement | null)?.blur();
            }}
            className="tabmenu__item"
            aria-current={path === e.path || path.startsWith(`${e.path}/`) ? "page" : undefined}
          >
            <span>{e.label}</span>
            <small>{e.hint}</small>
          </a>
        ))}
      </div>
    </div>
  );
}
