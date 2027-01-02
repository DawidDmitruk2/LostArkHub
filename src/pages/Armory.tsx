/**
 * The Armory: the planner's characters, and a page for each with their systems from lostark.bible (/api/profile). The gear is an example
 * under a cover until Part 2: its new slots and Magick Infusion don't exist in the West yet.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { CombatPowerIcon } from "../components/Gold";
import { RosterImport } from "../components/RosterImport";
import { ToolIcon } from "../components/ToolIcon";
import { AWAKENING_PREVIEW } from "../data/awakenings";
import gearExample from "../data/armoryGear.json";
import { classIcon } from "../data/classes";
import { titleStyle } from "../data/titles";
import { GRADES } from "../lib/infusion";
import { combatPowerFor, defaultState, importCharacters, loadPlanner, regionOf, setDefaultRegion, type PlannerState } from "../lib/planner";
import { currentPeriods } from "../lib/resets";
import type { RosterMember, RosterRegion } from "../lib/roster";
import { useStored } from "../lib/store";
import { uid } from "../lib/uid";
import { STAT_PER_POINT, type Profile, type ProfileGem, type ProfileStat } from "../lib/profile";
import { useProfiles, type ProfileState } from "../lib/profiles";
import "./armory.css";

/** `grade` is an index in GRADES. The top one is "Highest" for Magick Infusion and Spark for Refining. */
type Fx = [name: string, value: string, grade: number];
interface Gear {
  slot: string;
  icon: string;
  ilvl: number;
  honing?: number;
  refining: number;
  refiningFx: Fx[];
  phase?: number;
  infusionFx?: Fx[];
}
/** Armor from helm to belt, with the weapon and vambraces last, then the accessories. */
const isWeapon = (g: Gear) => g.slot === "Weapon" || g.slot === "Vambraces";
const gearOrder = (gear: Gear[]) => {
  const armor = gear.filter((g) => g.phase === undefined);
  return [...armor.filter((g) => !isWeapon(g)), ...armor.filter(isWeapon), ...gear.filter((g) => g.phase !== undefined)];
};
const GEAR = gearOrder(gearExample as unknown as Gear[]);
const TOP = GRADES.length - 1;
/** The combat levels that open a Combat Style's nodes. */
const NODE_LEVELS = [50, 52, 54, 56, 58, 60];

const img = (path: string) => `https://cdn-lostark.game.onstove.com/${path}`;

/** One of the game's small icons, from our own copy in public/icons: the game's server is slow. One we don't have yet (new in a patch) still comes from there. */
function Icon({ path, ...rest }: { path: string } & Omit<ComponentProps<"img">, "src" | "onError">) {
  const own = /\/ark_passive_(?!evolution)/.test(path) ? styleImg(path) : `/icons/${path.slice(path.lastIndexOf("/") + 1).replace(".png", ".webp")}`;
  const [missing, setMissing] = useState<string>();
  return <img {...rest} src={missing === own ? img(path) : own} onError={() => setMissing(own)} />;
}
/** Combat Style icons: public/ark has a sharper, upscaled copy of each one (the official ones are only 64px). */
const styleImg = (path: string) => `/ark/${path.slice(path.lastIndexOf("/") + 1).replace(".png", ".webp")}`;
const num = (n: number, digits = 0) => n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** A number with two small decimals, like combat power on the rest of the site. */
const Decimals = ({ value }: { value: number }) => {
  const [whole, decimals] = num(value, 2).split(".");
  return (
    <span>
      {whole}
      <small className="arm-decimals">.{decimals}</small>
    </span>
  );
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What an Ark Grid total does, where its short name doesn't say it. */
const GRID_TEXT: Record<string, string> = { "Attack Power": "Atk. Power", "Boss Damage": "Damage to Boss or above monsters", "Ally Damage": "Ally Damage Enhancement Effect", "Ally Attack": "Ally Atk. Power Enhancement Effect" };
/** Damage effects first, then support. */
const GRID_ORDER = ["Attack Power", "Boss Damage", "Additional Damage", "Brand Power", "Ally Damage", "Ally Attack"];
const grouped = (value: string) => value.replace(/\d+/, (d) => Number(d).toLocaleString("en-US"));

const Star = ({ label }: { label: string }) => (
  <span className="arm-star" role="img" aria-label={label}>
    ✦
  </span>
);

const GAP = 8;
const EDGE = 12;

/** Anything with a hover box: opens on hover, keyboard focus or tap, in the site's info box style. Drawn over the page so nothing clips it. */
function Tip({ className = "", icon, title, sub, body, children }: { className?: string; icon?: string; title: string; sub?: ReactNode; body?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const target = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open || !target.current || !box.current) return;
    const at = target.current.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h, style } = box.current;
    const above = at.top - h - GAP;
    const below = Math.min(at.bottom + GAP, window.innerHeight - h - EDGE);
    style.top = `${above >= EDGE ? above : Math.max(EDGE, below)}px`;
    style.left = `${Math.max(EDGE, Math.min(at.left + at.width / 2 - w / 2, document.documentElement.clientWidth - w - EDGE))}px`;
    style.visibility = "visible";
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: PointerEvent) => !target.current?.contains(e.target as Node) && close();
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
        ref={target}
        type="button"
        className={`arm-hover ${className}`}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div ref={box} id={id} role="tooltip" className="infotip arm-tip">
            <div className="arm-tip__head">
              {icon && <Icon path={icon} alt="" width={34} height={34} />}
              <span>
                <strong>{title}</strong>
                {sub && <small>{sub}</small>}
              </span>
            </div>
            {body}
          </div>,
          document.body,
        )}
    </>
  );
}

function TipLines({ title, fx, top }: { title: string; fx: Fx[]; top: string }) {
  return (
    <div className="arm-tip__part">
      <b>{title}</b>
      {fx.map(([name, value, grade], i) => (
        <span key={i} className="arm-tip__line">
          {name}
          <i className={`gm__grade--${grade}`}>
            {grade === TOP && <Star label={top} />}
            {grouped(value)}
          </i>
        </span>
      ))}
    </div>
  );
}

function GearRow({ g }: { g: Gear }) {
  return (
    <li>
      <Tip
        className="arm-gear"
        icon={g.icon}
        title={g.slot + (g.honing === undefined ? "" : ` +${g.honing}`)}
        sub={`Ancient · Item level ${g.ilvl}`}
        body={
          <>
            {g.infusionFx && <TipLines title={`Magick Infusion · Phase ${g.phase}`} fx={g.infusionFx} top="Highest" />}
            <TipLines title={`Refining · ${g.refining} of 5`} fx={g.refiningFx} top="Spark" />
          </>
        }
      >
        <span className="arm-icon arm-icon--ancient">
          <img src={img(g.icon)} alt="" width={44} height={44} />
        </span>
        <span className="arm-gear__main">
          <span className="arm-gear__name">
            {g.slot}
            {g.honing !== undefined && <b>+{g.honing}</b>}
          </span>
          {/* One diamond per refining line; a Spark line's diamond is gold. */}
          <span className="arm-gear__levels">
            {g.phase === undefined && <span className="arm-gear__ilvl">{g.ilvl}</span>}
            <span className="arm-pips" role="img" aria-label={`Refining ${g.refining} of 5`}>
              {[0, 1, 2, 3, 4].map((n) => (
                <span key={n} data-on={n < g.refining || undefined} data-spark={g.refiningFx[n]?.[2] === TOP || undefined} />
              ))}
            </span>
            {g.phase !== undefined && <span className="arm-phase">Phase {g.phase}</span>}
          </span>
        </span>
        {g.infusionFx && (
          <span className="arm-infusion">
            {g.infusionFx.map(([name, value, grade], i) => (
              <span key={i}>
                <span>{name.replace("Strength / Dexterity / Intelligence", "Main stat")}</span>
                <i className={`gm__grade--${grade}`}>{grouped(value)}</i>
                {grade === TOP && <Star label="Highest" />}
              </span>
            ))}
          </span>
        )}
      </Tip>
    </li>
  );
}

function GemChip({ gem, kind }: { gem?: ProfileGem; kind: "damage" | "cooldown" }) {
  if (!gem) return <span className="arm-gem arm-gem--none" />;
  return (
    <Tip
      className="arm-gem"
      icon={gem.icon}
      title={`Level ${gem.level} gem`}
      sub={kind === "damage" ? "Damage slot" : "Cooldown slot"}
      body={<p>{kind === "damage" ? `Damage +${gem.percent.toFixed(2)}%` : `Cooldown -${gem.percent.toFixed(2)}%`}</p>}
    >
      <Icon data-kind={kind} path={gem.icon} alt={`${cap(kind)} gem`} width={30} height={30} />
      <b>{gem.level}</b>
    </Tip>
  );
}

/** What the page knows about a character: from the planner right away, and the rest once it is looked up. */
interface Who {
  name: string;
  region: RosterRegion;
  className?: string;
  ilvl?: number;
  combatPower?: number;
  /** undefined while it's being looked up. */
  found?: ProfileState;
  data?: Profile;
}

const NO_PLANNER = () => defaultState(currentPeriods(new Date()));

/** The planner's characters, in its order. */
function useRoster(planner: PlannerState, open: string | null): Who[] {
  const roster = planner.characters.map((char) => ({ char, name: char.name, region: regionOf(planner, char) }));
  const found = useProfiles(roster, open);
  return roster.map(({ char, name, region }, i): Who => {
    const state = found[i];
    const data = typeof state === "object" ? state : undefined;
    return {
      name,
      region,
      className: data?.className || char.className,
      ilvl: data?.ilvl || char.ilvl,
      combatPower: data?.combatPower ?? combatPowerFor(char)?.score,
      found: state,
      data,
    };
  });
}

/** Nobody in the planner yet: the planner's own roster import, in the middle of the screen. */
function NoCharacters({ region, onImport }: { region?: RosterRegion; onImport: (members: RosterMember[], region: RosterRegion) => void }) {
  const [importing, setImporting] = useState(false);
  return (
    <section className="page arm-empty">
      <h1 className="sr-only">Armory</h1>
      {importing ? (
        <RosterImport existing={[]} region={region} onImport={onImport} onClose={() => setImporting(false)} />
      ) : (
        <>
          <p className="muted">No characters yet</p>
          <button type="button" className="btn" onClick={() => setImporting(true)}>
            <ToolIcon icon="import" />
            Import roster
          </button>
        </>
      )}
    </section>
  );
}

const PARAM = "character";

/** An arrow pointing left; the next arrow is the same one mirrored. */
const ArrowIcon = () => (
  <svg viewBox="0 0 22 14" width={22} height={14} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 2 2 7l5 5M2 7h18" />
  </svg>
);

function Arrow({ to, name, onClick }: { to: "previous" | "next"; name: string; onClick: () => void }) {
  return (
    <button type="button" className={`arm-arrow arm-arrow--${to}`} aria-label={`${cap(to)} character: ${name}`} onClick={onClick}>
      <ArrowIcon />
      <span>{name}</span>
    </button>
  );
}

/** Each system's title, then its rows. The gear moves as one piece: its rows would show through the cover while that fades in. */
const ROWS = ".arm-equip, .arm-build h2, .arm-style, .arm-nodes, .arm-points, .arm-engrs li, .arm-box__head, .arm-cores > li, .arm-skills > li";

/** Switching characters: the portrait fades in, and the name and then every row rise into place one after another, in under half a second. */
function riseIn(sheet: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rise = (el: Element | null, delay: number) =>
    el?.animate([{ opacity: 0, translate: "0 18px" }, { opacity: 1, translate: "0 0" }], { duration: 200, delay, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "backwards" });
  sheet.querySelector(".arm-art")?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: "ease-out" });
  rise(sheet.querySelector(".arm-hero__info"), 0);
  sheet.querySelectorAll(ROWS).forEach((row, i) => rise(row, 15 + i * 5));
}

const SHEET = ".arm-sheet";
const CARD = ".arm-pick[data-last]";
const OPENING = 420;
/** Ends the animation between the roster and a character right away. */
let stopOpening = () => {};

/** Keeps a picture of the view about to go away. Call the result once the other view is there, to play the animation between the two. */
function leave() {
  const view = document.querySelector<HTMLElement>(`${SHEET}, .arm-roster`);
  if (!view || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const nav = document.querySelector<HTMLElement>(".arm-nav");
  const ghosts = [view, nav].flatMap((el) => {
    if (!el) return [];
    const ghost = el.cloneNode(true) as HTMLElement;
    ghost.inert = true;
    ghost.ariaHidden = "true";
    ghost.classList.add("arm-ghost");
    // On wide windows the arrows each have their own fixed place, and the nav itself has no box.
    if (getComputedStyle(el).display === "contents") return [ghost];
    const box = el.getBoundingClientRect();
    const zoom = Number(getComputedStyle(el).zoom) || 1;
    Object.assign(ghost.style, { position: "fixed", left: `${box.left / zoom}px`, top: `${box.top / zoom}px`, width: `${box.width / zoom}px`, height: `${box.height / zoom}px` });
    return [ghost];
  });
  return (opening: boolean) => {
    const now = document.querySelector<HTMLElement>(opening ? SHEET : ".arm-roster");
    const page = now?.parentElement;
    if (!now || !page) return;
    // Every page of the site fades and slides in, which would move everything measured here.
    page.style.animation = "none";
    page.append(...ghosts);
    const [sheet, roster] = opening ? [now, ghosts[0]] : [ghosts[0], now];
    const animations = openUp(sheet, roster);
    stopOpening = () => {
      stopOpening = () => {};
      animations.forEach((a) => a.cancel());
      ghosts.forEach((g) => g.remove());
    };
    // Closing is the same animation backwards.
    if (!opening)
      animations.forEach((a) => {
        a.playbackRate = -1;
        a.currentTime = OPENING;
      });
    const stop = stopOpening;
    Promise.all(animations.map((a) => a.finished)).then(stop, () => {});
  };
}

/** The card widens into the sheet while its portrait moves to its place there, then the rest of the sheet fades in. Nothing may take longer than OPENING. */
function openUp(sheet: HTMLElement, roster: HTMLElement): Animation[] {
  const card = roster.querySelector<HTMLElement>(CARD);
  if (!card) return [];
  const animations: Animation[] = [];
  const play = (el: Element, frames: Keyframe[], duration: number, delay = 0, easing = "linear") => animations.push(el.animate(frames, { duration, delay, easing, fill: "both" }));
  const fade = (el: Element, from: number, to: number, duration: number, delay = 0) => play(el, [{ opacity: from }, { opacity: to }], duration, delay);
  const GROW = [360, 0, "cubic-bezier(0.45, 0.05, 0.2, 1)"] as const;
  const zoom = Number(getComputedStyle(sheet).zoom) || 1;
  const s = sheet.getBoundingClientRect();
  const c = card.getBoundingClientRect();
  const clip = (top: number, right: number, bottom: number, left: number) => ({ clipPath: `inset(${[top, right, bottom, left].map((n) => `${n / zoom}px`).join(" ")} round 14px)` });

  // On phones the sheet is longer than the screen: only the part you see opens up.
  play(sheet, [clip(c.top - s.top, s.right - c.right, s.bottom - c.bottom, c.left - s.left), clip(Math.max(0, -s.top), 0, Math.max(0, s.bottom - window.innerHeight), 0)], ...GROW);
  fade(sheet, 0, 1, 90);

  const art = sheet.querySelector(".arm-art");
  const to = art?.querySelector("img")?.getBoundingClientRect();
  const from = card.querySelector("img")?.getBoundingClientRect();
  if (art && to?.width && from?.width) {
    const a = art.getBoundingClientRect();
    const scale = from.width / to.width;
    const x = from.left - a.left - (to.left - a.left) * scale;
    const y = from.top - a.top - (to.top - a.top) * scale;
    play(art, [{ transformOrigin: "0 0", transform: `translate(${x / zoom}px, ${y / zoom}px) scale(${scale})` }, { transformOrigin: "0 0", transform: "translate(0px, 0px) scale(1)" }], ...GROW);
  }
  sheet.querySelectorAll(".arm-hero, .arm-equip, .arm-build, .arm-box").forEach((part, i) => fade(part, 0, 1, 170, 150 + i * 20));
  roster.querySelectorAll(".arm-pick").forEach((pick) => (pick === card ? fade(pick, 1, 0, 60, 180) : fade(pick, 1, 0, 230)));
  document.querySelectorAll(".arm-back, .arm-arrow").forEach((arrow) => fade(arrow, 0, 1, 150, 250));
  return animations;
}

/** Where each portrait's character stands: top of the head and body height, as parts of the picture. null if it didn't load. */
const frames = new Map<string, { top: number; height: number } | null>();

/** Portraits are taken from one of two distances. The feet, the lowest part of the picture that isn't see-through, are at 0.8 from near and 0.69 from far. */
const NEAR = { top: 0.238, height: 0.565 };
const FAR = { top: 0.333, height: 0.36 };
function measure(picture: HTMLImageElement) {
  const size = 100;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context?.drawImage(picture, 0, 0, size, size);
  // Every fourth number is how solid a pixel is. From near, something solid is below where the feet are from far.
  const below = context?.getImageData(0, 74, size, size - 74).data ?? [];
  for (let i = 3; i < below.length; i += 4) if (below[i] > 230) return NEAR;
  return FAR;
}

/** The character's picture, or their class icon without one. The element around it sets how big and where (--body, --head, --mid in the CSS). */
function Portrait({ who, className }: { who: Who; className: string }) {
  const id = who.data?.portrait;
  const [, redraw] = useState(0);
  const frame = id ? frames.get(id) : null;
  const done = (at: { top: number; height: number } | null) => {
    if (!id) return;
    frames.set(id, at);
    redraw((n) => n + 1);
  };
  // The same icons as elsewhere, big enough to stay sharp at this size.
  const icon = classIcon(who.className)?.replace("/classes/", "/classes/large/");
  // Nothing while it's being looked up or loaded, so the icon doesn't flash by first.
  const waiting = who.found === undefined || (id && frame === undefined);
  return (
    <div className={`arm-portrait ${className}`} data-icon={frame === null || undefined} style={{ "--x": 0.504, "--top": frame?.top, "--height": frame?.height ?? 1 } as CSSProperties}>
      {id && frame !== null ? (
        <img src={`/api/portrait?id=${id}`} alt="" decoding="sync" style={frame ? undefined : { visibility: "hidden" }} onLoad={(e) => !frame && done(measure(e.currentTarget))} onError={() => done(null)} />
      ) : (
        icon && !waiting && <img src={icon} alt="" />
      )}
    </div>
  );
}

function Levels({ who }: { who: Who }) {
  return (
    <dl className="arm-hero__nums">
      <div>
        <dt>Item level</dt>
        {/* The planner only keeps whole item levels. */}
        <dd>{!who.ilvl ? "–" : who.data ? <Decimals value={who.ilvl} /> : num(who.ilvl)}</dd>
      </div>
      <div className="arm-cp">
        <dt>Combat power</dt>
        <dd>
          <CombatPowerIcon size={16} />
          {who.combatPower ? <Decimals value={who.combatPower} /> : "–"}
        </dd>
      </div>
    </dl>
  );
}

const plainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
const addressOf = (name: string) => `/armory?${PARAM}=${encodeURIComponent(name)}`;
const openInAddress = () => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(PARAM));

/** /armory is the roster, /armory?character=Name one of its characters. Going between them, that character's card opens up into the sheet, or the sheet closes into the card. */
export function Armory() {
  const [planner, setPlanner] = useStored<PlannerState>("planner", NO_PLANNER, loadPlanner);
  const [open, setOpen] = useState(openInAddress);
  const profiles = useRoster(planner, open);
  /** The card that opens into the sheet, and the sheet closes into. */
  const [card, setCard] = useState(open);
  const at = profiles.findIndex((p) => p.name === open);

  const go = (next: string | null) => {
    stopOpening();
    if (next) flushSync(() => setCard(next));
    const left = leave();
    flushSync(() => setOpen(next));
    window.scrollTo({ top: 0 });
    if (!next) document.querySelector(CARD)?.scrollIntoView({ block: "nearest" });
    left?.(next !== null);
  };
  const goTo = (next: string | null) => (e: MouseEvent) => {
    if (!plainClick(e)) return;
    e.preventDefault();
    window.history.pushState(null, "", next ? addressOf(next) : "/armory");
    go(next);
  };
  useEffect(() => {
    // The browser's own back and forward. Leaving the Armory also ends up here.
    const onPop = () => {
      stopOpening();
      if (window.location.pathname === "/armory") setOpen(openInAddress());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  if (!profiles.length)
    return <NoCharacters region={planner.region} onImport={(members, region) => setPlanner((s) => importCharacters(setDefaultRegion(s, region), members, uid, region))} />;
  if (at < 0) {
    return (
      <section className="page armory">
        <h1 className="sr-only">Armory</h1>
        <ul className="arm-roster" style={{ "--count": profiles.length } as CSSProperties}>
          {profiles.map((who) => (
            <li key={who.name}>
              <a className="card arm-pick" href={addressOf(who.name)} data-last={who.name === card || undefined} onClick={goTo(who.name)}>
                <Portrait who={who} className="arm-pick__art" />
                <span className="arm-hero__where">{who.className}</span>
                <span className="arm-pick__info">
                  <b>{who.name}</b>
                  <Levels who={who} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <CharacterView
      profiles={profiles}
      at={at}
      onBack={goTo(null)}
      onSwitch={(next) => {
        stopOpening();
        setOpen(next);
        setCard(next);
        window.history.replaceState(null, "", addressOf(next));
      }}
    />
  );
}

const statValue = (s: ProfileStat) => (s.sources ? `${s.value.toFixed(2)}%` : num(s.value));

/** A stat's hover box: what it does, and for a total what it's made of. */
function StatSources({ stat }: { stat: ProfileStat }) {
  return (
    <>
      {stat.sources && (
        <div className="arm-tip__part">
          {stat.sources.map(([from, percent]) => (
            <span key={from} className="arm-tip__line">
              {from}
              <i>{percent.toFixed(2)}%</i>
            </span>
          ))}
        </div>
      )}
      <p>{stat.text}</p>
    </>
  );
}

/** In the narrow columns. */
const SHORT: Record<string, string> = { Specialization: "Spec", Swiftness: "Swift", "Crit Damage": "Crit Dmg", "Additional Damage": "Add. Dmg" };

/** The main stat and Atk. Power, then the combat stats next to the totals in percent. */
function Stats({ stats }: { stats: ProfileStat[] }) {
  const rows = (list: ProfileStat[], names: Record<string, string> = {}) => (
    <ul>
      {list.map((s) => (
        <li key={s.name}>
          <Tip className="arm-row" title={s.name} sub={statValue(s)} body={<StatSources stat={s} />}>
            <span className="muted">{names[s.name] ?? s.name}</span>
            <span className="arm-num">{statValue(s)}</span>
          </Tip>
        </li>
      ))}
    </ul>
  );
  const combat = stats.findIndex((s) => s.name === "Crit");
  if (combat < 0) return null;
  return (
    <div className="arm-stats">
      {rows(stats.slice(0, combat))}
      <div className="arm-stats__two">
        {rows(stats.slice(combat).filter((s) => !s.sources), SHORT)}
        {rows(stats.filter((s) => s.sources), SHORT)}
      </div>
    </div>
  );
}

/** A T skill and an Awakening of the class, greyed: which ones the character chose isn't known yet. */
function Awakenings({ className = "" }: { className?: string }) {
  const preview = AWAKENING_PREVIEW[className];
  if (!preview) return null;
  return (
    <div className="arm-awake">
      <b>Preview</b>
      <span className="arm-awake__skill">
        <Icon path={preview.t.icon} alt="" width={28} height={28} />
        <span>
          <span className="muted">T skill</span>
          {preview.t.name}
        </span>
        <span className="arm-awake__tripods" aria-hidden>
          <i />
        </span>
      </span>
      <span className="arm-awake__skill">
        <Icon path={preview.awakening.icon} alt="" width={28} height={28} />
        <span>
          <span className="muted">Awakening</span>
          {preview.awakening.name}
        </span>
      </span>
    </div>
  );
}

/** A character whose systems aren't there (yet). */
const NOTHING: Omit<Profile, "name" | "className" | "ilvl"> = { server: "", stats: [], engravings: [], cores: [], gridFx: [], skills: [] };

/** Shown where the Ark Passive goes, which also stands for the rest when there's nothing at all. */
const whyEmpty = (found?: ProfileState) =>
  found === undefined ? "Loading…" : found === "missing" ? "Not on lostark.bible yet" : found === "error" ? "Couldn't be loaded. Try again in a minute." : "Not unlocked yet";

function CharacterView({ profiles, at, onBack, onSwitch }: { profiles: Who[]; at: number; onBack: (e: MouseEvent) => void; onSwitch: (name: string) => void }) {
  const who = profiles[at];
  const beside = (step: number) => profiles[(at + step + profiles.length) % profiles.length].name;
  const sheet = useRef<HTMLDivElement>(null);
  // Only switching plays the animation, not opening the page.
  const switched = useRef(false);
  // And the systems rise in when they arrive later than the page.
  const waited = useRef<string>(undefined);
  const c = who.data ?? NOTHING;
  useLayoutEffect(() => {
    if ((switched.current || waited.current === who.name) && sheet.current) riseIn(sheet.current);
    waited.current = who.found === undefined ? who.name : undefined;
    switched.current = false;
  }, [who.name, who.found]);
  const show = (next: string) => {
    switched.current = true;
    onSwitch(next);
  };
  const title = c.title ? titleStyle(c.title) : undefined;
  const style = c.style;
  const gridFx = [...c.gridFx].sort((a, b) => GRID_ORDER.indexOf(a[0]) - GRID_ORDER.indexOf(b[0]));

  return (
    <section className="page armory">
      <nav className="arm-nav" aria-label="Characters">
        <a className="arm-back" href="/armory" title="Back to all characters" onClick={onBack}>
          <ArrowIcon />
          Back
        </a>
        {profiles.length > 1 && (
          <>
            <Arrow to="previous" name={beside(-1)} onClick={() => show(beside(-1))} />
            <Arrow to="next" name={beside(1)} onClick={() => show(beside(1))} />
          </>
        )}
      </nav>
      {/* The key starts the sheet fresh, so the last character's pictures don't stay up while the new ones load. */}
      <div key={who.name} ref={sheet} className="card arm-sheet">
        <div className="arm-top">
          {/* The portrait runs on behind the gear and fades out there. */}
          <Portrait who={who} className="arm-art" />
          <div className="arm-hero">
            <p className="arm-hero__where">{[who.className, c.server ? `${c.server} (${who.region})` : who.region].filter(Boolean).join(" · ")}</p>
            <div className="arm-hero__info">
              {title && (
                <span className="arm-hero__title" data-grade={title.grade}>
                  {title.icon && <img src={title.icon} alt="" height={20} />}
                  {c.title}
                </span>
              )}
              <h1 aria-live="polite">{who.name}</h1>
              <Levels who={who} />
              <Stats stats={c.stats} />
            </div>
          </div>

          <section className="arm-equip">
            <h2>Gear</h2>
            {/* An example, so it's covered and can't be opened. */}
            <ul className="arm-equip__grid" inert>
              {GEAR.map((g, i) => (
                <GearRow key={i} g={g} />
              ))}
            </ul>
            <p className="arm-preview">
              Preview
              <span>Live with God's Collide</span>
            </p>
          </section>

          <div className="arm-build">
            <section>
              <h2>Ark Passive</h2>
              {!style && <p className="arm-missing muted small">{whyEmpty(who.found)}</p>}
              {style && (
                <>
                  <Tip className="arm-style" icon={style.icon} title={style.name} sub={`Combat Style · Combat Level ${NODE_LEVELS[0]}`}>
                    <Icon path={style.icon} alt="" width={76} height={76} />
                    <span>
                      <span className="muted small">Combat Style</span>
                      <b>{style.name}</b>
                    </span>
                  </Tip>
                  <ul className="arm-nodes">
                    {style.nodes.slice(1).map((n, i) => (
                      <li key={i}>
                        <Tip className="arm-node" icon={n.icon} title={n.name} sub={`Combat Level ${NODE_LEVELS[i + 1]}`}>
                          <Icon path={n.icon} alt={n.name} width={42} height={42} />
                          <span>Lv. {NODE_LEVELS[i + 1]}</span>
                        </Tip>
                      </li>
                    ))}
                  </ul>
                  <ul className="arm-points">
                    {style.points.map((p) => (
                      <li key={p.name}>
                        <Tip className="arm-point" icon={p.icon} title={p.name} sub={`${p.points} ${p.points === 1 ? "point" : "points"}`} body={<><b className="arm-tip__amount">{p.name} +{num(p.points * STAT_PER_POINT)}</b><p>{p.text}</p></>}>
                          <Icon path={p.icon} alt="" width={26} height={26} />
                          <span>{p.name === "Specialization" ? "Spec" : p.name}</span>
                          <b>{p.points}</b>
                        </Tip>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
            <section>
              <h2>Engravings</h2>
              {who.data && !c.engravings.length && <p className="muted small">None</p>}
              <ul className="arm-engrs">
                {c.engravings.map((e) => {
                  const levels = (
                    <>
                      <span className={`arm-grade--${e.grade}`}>
                        {cap(e.grade)}
                        {e.level && ` Lv. ${e.level}`}
                      </span>
                      {e.slot > 0 && <span className="arm-slotlv">Slot Lv. {e.slot}</span>}
                    </>
                  );
                  return (
                    <li key={e.name}>
                      <Tip className="arm-row arm-engr" icon={e.icon} title={e.name} sub={<span className="arm-engr__levels">{levels}</span>} body={e.text && <p>{e.text}</p>}>
                        <Icon path={e.icon} alt="" width={30} height={30} />
                        <span>
                          <b>{e.name}</b>
                          <span className="arm-engr__levels">{levels}</span>
                        </span>
                      </Tip>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </div>

      <section className="arm-box">
        <header className="arm-box__head">
          <h2>Ark Grid</h2>
          <ul className="arm-totals">
            {gridFx.map(([name, level, value]) => (
              <li key={name}>
                <Tip title={String(name)} sub={`Level ${level}, from all Astrogems`} body={<p>{GRID_TEXT[name] ?? name} {value}</p>}>
                  {name} <i>{level}</i>
                </Tip>
              </li>
            ))}
          </ul>
        </header>
        {who.data && !c.cores.length && <p className="muted small">No cores</p>}
        <ul className="arm-cores">
          {c.cores.map((core) => (
            <li key={core.type + core.planet}>
              <Tip
                className="arm-core"
                icon={core.icon}
                title={core.name}
                sub={`${cap(core.grade)} core · ${core.type} ${core.planet} · ${core.points} points`}
                body={
                  <ul className="arm-tip__opts">
                    {core.options.map(([points, text]) => (
                      <li key={points} data-off={points > core.points || undefined}>
                        <b>{points}P</b>
                        {text}
                      </li>
                    ))}
                  </ul>
                }
              >
                <span className={`arm-icon arm-icon--${core.grade}`}>
                  <Icon path={core.icon} alt="" width={44} height={44} />
                  {core.number && <b className="arm-cores__num" data-n={core.number}>{core.number}</b>}
                </span>
                <span className="arm-cores__main">
                  <span className="muted">
                    {core.type} {core.planet}
                  </span>
                  <span className="arm-cores__name">{core.name}</span>
                </span>
                <b className="arm-cores__pts">{core.points}P</b>
              </Tip>
              <span className="arm-cores__gems">
                {core.gems.map((g, i) => (
                  <Tip
                    key={i}
                    className={`arm-astro arm-astro--${g.grade}`}
                    icon={g.icon}
                    title={`${core.type} Astrogem`}
                    sub={`${cap(g.grade)} · ${g.points} ${core.type} points`}
                    body={
                      <div className="arm-tip__part">
                        {g.fx.map(([name, level, value]) => (
                          <span key={name} className="arm-tip__line">
                            {name} Lv. {level}
                            <i>{value}</i>
                          </span>
                        ))}
                      </div>
                    }
                  >
                    <Icon path={g.icon} alt={`Astrogem ${i + 1}`} width={26} height={26} />
                  </Tip>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="arm-box">
        <header className="arm-box__head">
          <h2>Skills and gems</h2>
          <Awakenings className={who.className} />
        </header>
        {who.data && !c.skills.length && <p className="muted small">No skills</p>}
        <ul className="arm-skills">
          {c.skills.map((s) => (
            <li key={s.name}>
              <span className="arm-icon">
                <Icon path={s.icon} alt="" width={44} height={44} />
                <b>{s.level}</b>
              </span>
              <span className="arm-skills__name">{s.name}</span>
              <span className="arm-tripods">
                {s.tripods.map((t, i) => (
                  <Tip key={i} className="arm-tripod" icon={t.icon} title={t.name} sub={`Tier ${i + 1}, option ${t.slot}`}>
                    <Icon path={t.icon} alt={t.name} width={32} height={32} />
                    <b>{t.slot}</b>
                  </Tip>
                ))}
              </span>
              <span className="arm-skills__gems">
                <GemChip gem={s.damage} kind="damage" />
                <GemChip gem={s.cooldown} kind="cooldown" />
              </span>
            </li>
          ))}
        </ul>
      </section>
      </div>

      <p className="arm-note muted small">
        From lostark.bible, as last seen there. The gear, T skill and Awakening are examples.
      </p>
    </section>
  );
}
