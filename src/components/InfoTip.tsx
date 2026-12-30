import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const GAP = 8;
const EDGE = 12;

/** A dotted-underlined word that explains itself on hover, keyboard focus or tap. The box is drawn over the page, so nothing clips it. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const word = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open || !word.current || !box.current) return;
    const at = word.current.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h, style } = box.current;
    // Above the word when it fits there, so it doesn't cover the lines below.
    const top = at.top - h - GAP >= EDGE ? at.top - h - GAP : at.bottom + GAP;
    style.top = `${top}px`;
    style.left = `${Math.max(EDGE, Math.min(at.left + at.width / 2 - w / 2, document.documentElement.clientWidth - w - EDGE))}px`;
    style.visibility = "visible";

    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: PointerEvent) => !word.current?.contains(e.target as Node) && close();
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={word}
        type="button"
        className="infotip__word"
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      {open &&
        createPortal(
          <div ref={box} id={id} role="tooltip" className="infotip">
            <strong>{label}</strong>
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
