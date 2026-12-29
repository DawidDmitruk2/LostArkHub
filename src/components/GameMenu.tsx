import type { ReactNode } from "react";
import { linkHandler } from "../lib/router";

const TABS = [
  { path: "/guides/refining", label: "Refining" },
  { path: "/guides/infusion", label: "Magick Infusion" },
];

export interface MenuSlot {
  name: string;
  /** File in public/sim. */
  icon: string;
  /** Small line above the name: phase or refine level. */
  note: string;
}

/** The game's growth menu: tabs on top, equipment on the left, the chosen system on the right. */
export function GameMenu(props: {
  kind: "refining" | "infusion";
  groups: { title: string; slots: (MenuSlot & { index: number })[] }[];
  at: number;
  onPick: (index: number) => void;
  children: ReactNode;
}) {
  return (
    <div className={`gm gm--${props.kind}`}>
      <nav className="gm__tabs" aria-label="Simulators">
        {TABS.map((t) => (
          <a key={t.path} href={t.path} onClick={linkHandler(t.path)} aria-current={t.path.endsWith(props.kind) ? "page" : undefined}>
            {t.label}
          </a>
        ))}
      </nav>
      <div className="gm__list">
        {props.groups.map((g) => (
          <div key={g.title} className="gm__group" role="group" aria-label={g.title}>
            <h2>{g.title}</h2>
            {g.slots.map((s) => (
              <button key={s.index} type="button" className="gm__slot" aria-pressed={s.index === props.at} onClick={() => props.onPick(s.index)}>
                <span className="gm__frame">
                  <img src={`/sim/${s.icon}.webp`} alt="" width={40} height={40} />
                </span>
                <span>
                  <small>{s.note}</small>
                  {s.name}
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="gm__main">{props.children}</div>
    </div>
  );
}

/** The round arrow button that rerolls one thing. */
export function RerollButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className="gm__reroll" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
        <path d="M15.8 10.5a5.8 5.8 0 1 1-1.7-4.6M14.6 2.4v3.9h-3.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export const Gold = ({ n }: { n: number }) => (
  <span className="gm__gold">
    {n.toLocaleString("en-US")}
    <img src="/items/gold.webp" alt="gold" width={18} height={18} />
  </span>
);
