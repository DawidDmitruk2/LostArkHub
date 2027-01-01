import { CloseIcon } from "./CloseIcon";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Centred dialog over a dimmed page. Closes on Escape or a click outside. */
export function Modal(props: {
  label: string;
  eyebrow?: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  /** Red-tinted dialog over a darker, blurred page, for destructive confirmations. */
  danger?: boolean;
  /** Keeps the dialog's top edge this far (px) from the top of the window instead of centring it. */
  top?: number;
}) {
  const { onClose } = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div className={`modal ${props.danger ? "modal--danger" : ""}`} style={props.top === undefined ? undefined : { alignItems: "start", paddingTop: props.top }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`raidpop ${props.wide ? "raidpop--wide" : ""} ${props.danger ? "raidpop--danger" : ""}`} role="dialog" aria-modal="true" aria-label={props.label}>
        <header className="raidpop__head">
          <div>
            {props.eyebrow && <p className="eyebrow">{props.eyebrow}</p>}
            <h3>{props.title}</h3>
          </div>
          <button className="iconbtn" onClick={onClose} aria-label="Close" autoFocus>
            <CloseIcon />
          </button>
        </header>
        {props.children}
      </div>
    </div>,
    document.body,
  );
}
