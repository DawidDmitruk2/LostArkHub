import type { CSSProperties } from "react";
import type { CombatPower, GoldSplit } from "../lib/planner";

const num = new Intl.NumberFormat("en-US");
const cpFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtGold = (n: number) => num.format(Math.round(n));
/** Gold amount with the "g" unit, e.g. "54,000g". */
export const fmtG = (n: number) => `${fmtGold(n)}g`;
export const goldTotal = (g: GoldSplit) => g.bound + g.unbound;

export function CoinIcon({ size = 13 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" className="coin">
      <ellipse cx="10" cy="10" rx="7.5" ry="7.5" fill="currentColor" opacity="0.22" />
      <ellipse cx="10" cy="10" rx="7.5" ry="7.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 6v8M7.8 8.2c0-1 1-1.6 2.2-1.6s2.2.6 2.2 1.5c0 2-4.4 1.2-4.4 3.3 0 .9 1 1.6 2.2 1.6s2.2-.6 2.2-1.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** "gained / available" in gold colour. */
export function GoldRatio({ gained, available, className = "" }: { gained: number; available: number; className?: string }) {
  return (
    <span className={`goldval ${className}`}>
      {fmtGold(gained)}
      <span className="goldval__of"> / {fmtGold(available)}g</span>
    </span>
  );
}

/** "gained / available" of one kind of gold, e.g. "50,000 / 100,000g". */
const goldRatioText = (gained: GoldSplit, available: GoldSplit, kind: keyof GoldSplit) => `${fmtGold(gained[kind])} / ${fmtG(available[kind])}`;

/** The roster's gold as a bar that fills up as it is earned: tradable gold first, then bound gold in its own colour. */
export function GoldBar({ gained, available }: { gained: GoldSplit; available: GoldSplit }) {
  const all = goldTotal(available);
  const pct = (n: number) => `${all > 0 ? Math.min(100, (n / all) * 100) : 0}%`;
  return (
    <div className="goldsum" role="group" aria-label="Gold gained this week">
      <div className="goldsum__split">
        <span className="goldunbound">
          <small>Unbound</small> {goldRatioText(gained, available, "unbound")}
        </span>
        <span className="goldbound">
          <small>Bound</small> {goldRatioText(gained, available, "bound")}
        </span>
      </div>
      <div className="goldbar" style={{ "--unbound": pct(gained.unbound), "--all": pct(goldTotal(gained)) } as CSSProperties}>
        <CoinIcon size={18} />
        <GoldRatio gained={goldTotal(gained)} available={all} />
      </div>
    </div>
  );
}

export function CombatPowerIcon({ size = 12, support }: { size?: number; support?: boolean }) {
  return support ? (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
      <path d="M10 2.5 16 5v4.6c0 3.6-2.5 6.5-6 7.9-3.5-1.4-6-4.3-6-7.9V5z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="m13 19 6-6m-4.5 4.5L3.6 6.6A2 2 0 0 1 3 5.2V3h2.2a2 2 0 0 1 1.4.6L17.5 14.5M16 16l4 4m-1 1 2-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Combat power coloured like lostark.bible: red for DPS, green for supports. The decimals are small. */
export function CombatPowerValue({ cp }: { cp: CombatPower }) {
  const [whole, decimals] = cpFmt.format(cp.score).split(".");
  return (
    <span className={`cp ${cp.support ? "cp--support" : "cp--dps"}`} title={`Combat power${cp.support ? " (support)" : ""}${cp.estimate ? ", estimated by lostark.bible" : ""}`}>
      <CombatPowerIcon support={cp.support} />
      <span>
        {whole}
        <small>.{decimals}</small>
      </span>
    </span>
  );
}
