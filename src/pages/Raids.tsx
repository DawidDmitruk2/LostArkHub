import { Fragment, useState } from "react";
import { CoinIcon, CombatPowerIcon, fmtG } from "../components/Gold";
import { PART2_RAIDS, GRADE_ODDS_URL, chanceDrops, gradeOdds, guaranteedDrops, tiersFor, type Part2Mode, type Part2Raid, type Part2Tier } from "../data/part2Raids";
import { OLD_RAIDS } from "../data/oldRaids";
import { MIN_DPS_SHEET, RAID_GUIDES } from "../data/raids";
import { translateUrl } from "../lib/feeds";

const MODES: [Part2Mode, string][] = [
  ["companion", "Solo"],
  ["party", "Party"],
];

const ItemIcon = ({ icon }: { icon: string }) => <img src={`/items/${icon}.webp`} alt="" width={28} height={28} loading="lazy" />;

/** Lost Ark's own trophies, one colour per difficulty. */
function Difficulty({ name }: { name: Part2Tier["name"] }) {
  return (
    <span className={`p2diff p2diff--${name.toLowerCase()}`}>
      <img src={`/items/difficulty-${name.toLowerCase()}.webp`} alt="" width={24} height={24} />
      {name}
    </span>
  );
}

function RaidCard({ raid }: { raid: Part2Raid }) {
  const [mode, setMode] = useState<Part2Mode>("party");
  const [open, setOpen] = useState(false);
  const [gearOpen, setGearOpen] = useState(false);
  const party = mode === "party";
  // Every difficulty keeps its own row and column in both modes, so the same one is easy to compare; the ones this
  // mode doesn't have are only dimmed.
  const tiers = raid.tiers;
  const off = (t: Part2Tier) => (tiersFor(raid, mode).includes(t) ? undefined : "p2off");
  const always = guaranteedDrops(raid);
  const chance = chanceDrops(raid, "party");
  const inMode = new Set(chanceDrops(raid, mode).map((d) => d.icon));
  const guides = RAID_GUIDES.find((r) => r.slug === raid.slug)?.links.filter((l) => /^(Maxroll|Memorizer)/.test(l.label)) ?? [];
  const byGate = [
    { gate: "Gate 1", links: guides.filter((l) => l.label.includes("Gate 1")) },
    { gate: "Gate 2", links: guides.filter((l) => l.label.includes("Gate 2")) },
    { gate: "Both gates", links: guides.filter((l) => !l.label.includes("Gate")) },
  ].filter((g) => g.links.length);
  const grades = gradeOdds(raid, tiers);
  const dropsId = `drops-${raid.slug}`;
  const boundText = (t: Part2Tier, m: Part2Mode) => {
    if (!tiersFor(raid, m).includes(t)) return m === "party" ? "Solo only" : "Party only";
    const total = t.gold[0] + t.gold[1];
    const bound = m === "party" ? t.partyBound : total;
    return bound === total ? "all bound" : bound === 0 ? "all tradable" : `${fmtG(bound)} bound`;
  };

  return (
    <article className="p2raid">
      <div className="p2raid__art">
        <img src={`/raids/${raid.slug}.webp`} alt={raid.boss} width={1000} height={870} />
      </div>
      <div className="p2raid__body">
        <header className="p2raid__head">
          <div>
            <h2>{raid.name}</h2>
            <span className="muted small">{raid.kind}</span>
          </div>
          <button
            type="button"
            className="p2tabs"
            role="switch"
            aria-checked={party}
            aria-label={`${raid.name}: Party mode`}
            data-mode={mode}
            onClick={() => setMode(party ? "companion" : "party")}
          >
            {MODES.map(([id, label]) => (
              <span key={id} data-on={mode === id || undefined}>
                {label}
              </span>
            ))}
          </button>
        </header>

        <table className="p2table">
          <thead>
            <tr>
              <th scope="col">Difficulty</th>
              <th scope="col">Combat Power</th>
              <th scope="col">Gold</th>
            </tr>
          </thead>
          <tbody>
            {tiers.map((t) => {
              const total = t.gold[0] + t.gold[1];
              return (
                <tr key={t.name} className={off(t)}>
                  <th scope="row">
                    <Difficulty name={t.name} />
                  </th>
                  <td>
                    <span className="cp cp--dps">
                      <CombatPowerIcon /> {t.combatPower.toLocaleString("en-US")}
                    </span>
                  </td>
                  <td title={`Gate 1: ${fmtG(t.gold[0])}, Gate 2: ${fmtG(t.gold[1])}`}>
                    <span className="p2table__gold">
                      <CoinIcon size={12} /> {fmtG(total)}
                    </span>
                    <small>{boundText(t, mode)}</small>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="p2links">
          {byGate.map((g) => (
            <span key={g.gate}>
              {g.gate}
              {g.links.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">
                  {l.label.split(" ")[0]}
                </a>
              ))}
            </span>
          ))}
          <a className="p2links__dps" href={MIN_DPS_SHEET} target="_blank" rel="noopener noreferrer">
            Min DPS sheet
          </a>
        </div>
      </div>

      <div className="p2drops" data-open={open || undefined}>
        <button type="button" className="p2drops__toggle" aria-expanded={open} aria-controls={dropsId} onClick={() => setOpen((o) => !o)}>
          Drops
          <span className="p2drops__peek" aria-hidden="true">
            {always.map((d) => (
              <span key={d.icon} className={tiers.some((t) => !off(t) && d.amount(t)) ? undefined : "p2off"}>
                <ItemIcon icon={d.icon} />
              </span>
            ))}
            {chance.map((d) => (
              <span key={d.icon} className={inMode.has(d.icon) ? undefined : "p2off"}>
                <ItemIcon icon={d.icon} />
              </span>
            ))}
          </span>
        </button>
        <div className="p2drops__clip" id={dropsId} inert={!open}>
          <div className="p2drops__body">
            <table className="p2table p2table--drops">
              <thead>
                <tr>
                  <th scope="col">Every clear</th>
                  {tiers.map((t) => (
                    <th key={t.name} scope="col" className={off(t)}>
                      <span className={`p2diff--${t.name.toLowerCase()}`}>{t.name}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {always.map((d) => {
                  // Gear / accessories: the row opens to show which grades each piece can be.
                  const gear = d.icon.startsWith("t4-");
                  const label = (
                    <>
                      <ItemIcon icon={d.icon} />
                      {d.name}
                    </>
                  );
                  return (
                    <Fragment key={d.icon}>
                      <tr>
                        <th scope="row">
                          {gear ? (
                            <button type="button" className="p2item p2gear" aria-expanded={gearOpen} onClick={() => setGearOpen((o) => !o)}>
                              {label}
                              <small>drop chances</small>
                            </button>
                          ) : (
                            <span className="p2item">{label}</span>
                          )}
                        </th>
                        {tiers.map((t) => (
                          <td key={t.name} className={off(t)}>
                            {d.amount(t)?.toLocaleString("en-US") ?? <span className="muted">–</span>}
                            {d.note && <small>{d.note(t)}</small>}
                          </td>
                        ))}
                      </tr>
                      {gear && (
                        <tr className="p2fold" data-open={gearOpen || undefined}>
                          <td colSpan={tiers.length + 1}>
                            <div className="p2fold__clip" inert={!gearOpen}>
                              <table className="p2table p2table--drops">
                                <tbody>
                                  {grades.map((g) => (
                                    <tr key={g.grade}>
                                      <th scope="row">
                                        <span className={`p2grade p2grade--${g.grade.split(" ")[0].toLowerCase()}`}>
                                          {g.grade.includes("+") && <img src={`/items/special-${parseInt(g.grade.split("+")[1])}.svg`} alt="" width={20} height={20} />}
                                          {g.grade}
                                        </span>
                                      </th>
                                      {g.chances.map((c, i) => (
                                        <td key={tiers[i].name} className={off(tiers[i])}>{c ? `${c}%` : <span className="muted">–</span>}</td>
                                      ))}
                                    </tr>
                                  ))}
                                  <tr className="p2fold__source">
                                    <td colSpan={tiers.length + 1}>
                                      <a href={translateUrl(GRADE_ODDS_URL)} target="_blank" rel="noopener noreferrer">
                                        Official table ↗
                                      </a>
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            <div className="p2drops__chance">
              <h3>Chance, Gate 2</h3>
              <ul>
                {chance.map((d) => (
                  <li key={d.icon} className={`p2item ${inMode.has(d.icon) ? "" : "p2off"}`}>
                    <ItemIcon icon={d.icon} />
                    {d.name}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

const UPCOMING_DIFFICULTIES = ["Hard", "Master", "Nightmare"] as const;

/** The next raid, under a "Coming" overlay. The picture is its Gate 1 boss, from the LOA ON Winter 2026 stream. */
function UpcomingRaid() {
  return (
    <article className="p2raid p2raid--soon">
      <div className="p2raid__art">
        <img src="/raids/charnier.webp" alt="Charnier's puppet, the Gate 1 boss" width={1000} height={870} loading="lazy" />
      </div>
      <div className="p2raid__body">
        <header className="p2raid__head">
          <div>
            <h2>Charnier</h2>
            <span className="muted small">Shadow Raid</span>
          </div>
        </header>
        <table className="p2table">
          <thead>
            <tr>
              <th scope="col">Difficulty</th>
              <th scope="col">Combat Power</th>
              <th scope="col">Gold</th>
            </tr>
          </thead>
          <tbody>
            {UPCOMING_DIFFICULTIES.map((name) => (
              <tr key={name}>
                <th scope="row">
                  <Difficulty name={name} />
                </th>
                <td>-</td>
                <td>-</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="p2raid__soon">Coming February 2027</p>
    </article>
  );
}

/** Everything from Kazeros back to Valtan, folded away until asked for. */
function OldRaids() {
  const [open, setOpen] = useState(false);
  return (
    <div className="oldraids" data-open={open || undefined}>
      <button type="button" className="oldraids__toggle" aria-expanded={open} aria-controls="older-raids" onClick={() => setOpen((o) => !o)}>
        Older raids
        <small>Kazeros to Valtan</small>
      </button>
      <div className="oldraids__clip" id="older-raids" inert={!open}>
        <div className="oldraids__body">
          <p className="oldraids__note">No gold or materials anymore, only cards and sometimes a collectible.</p>
          <ul className="oldraids__grid">
            {OLD_RAIDS.map((r) => (
              <li key={r.slug} className="oldraid">
                <img className="oldraid__art" src={`/raids/old/${r.slug}.webp`} alt="" width={320} height={320} loading="lazy" />
                <div className="oldraid__body">
                  <h3>{r.name}</h3>
                  <span className="muted">{r.kind}</span>
                  <ul>
                    <li>
                      <img src="/items/card.webp" alt="" width={22} height={22} loading="lazy" />
                      <span>Legendary Card</span>
                    </li>
                    {r.drops.map((d) => (
                      <li key={d.name}>
                        {d.icons.map((i) => (
                          <img key={i} className={i.startsWith("card-") && i !== "card-pack" ? "oldraid__card" : undefined} src={`/raids/old/${i}.webp`} alt="" width={22} height={22} loading="lazy" />
                        ))}
                        <span>
                          {d.name}
                          {d.hard && <small className="p2diff--hard"> Hard</small>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Part 2 raids: entry requirements, gold and drops per difficulty. */
export function Raids() {
  return (
    <section className="page">
      <h1 className="sr-only">Raids</h1>
      <p className="p2note">
        <strong>In development: flex raids.</strong> Two or three players team up and Companions fill the empty spots. Announced for Korea, no date yet.{" "}
        <a href="https://www.invenglobal.com/articles/30471/lost-ark-part-2-removes-endgame-item-level-gates-next-week" target="_blank" rel="noopener noreferrer">
          Source
        </a>
      </p>
      {PART2_RAIDS.map((r) => (
        <RaidCard key={r.slug} raid={r} />
      ))}
      <UpcomingRaid />
      <OldRaids />
      <ul className="p2foot">
        <li>Since December 30, Korea checks only Combat Power, not item level.</li>
        <li>Each character earns gold from 2 raids a week. Solo is with 3 Companions (NPCs), and all its gold is character-bound.</li>
        <li>Drops are for both gates together, without the extra rewards you can buy.</li>
        <li>Stars on Ancient pieces boost basic effects: purple +3%, gold +6%, white +10%. Don't dismantle them; refine them into your own Ancient piece to keep the bonus.</li>
        <li>
          Gear chances are from the{" "}
          <a href={translateUrl(GRADE_ODDS_URL)} target="_blank" rel="noopener noreferrer">
            official table
          </a>, updated December 30.
        </li>
        <li>Guides and min DPS are from Part 1. Art © Smilegate.</li>
      </ul>
    </section>
  );
}
