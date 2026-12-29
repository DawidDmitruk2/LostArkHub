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

/** Combat power coloured like lostark.bible: red for DPS, green for supports. */
export function CombatPowerValue({ cp }: { cp: CombatPower }) {
  return (
    <span className={`cp ${cp.support ? "cp--support" : "cp--dps"}`} title={`Combat power${cp.support ? " (support)" : ""}${cp.estimate ? ", estimated by lostark.bible" : ""}`}>
      <CombatPowerIcon support={cp.support} />
      {cp.estimate ? "≈" : ""}
      {cpFmt.format(cp.score)}
    </span>
  );
}
