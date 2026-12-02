import { useEffect, useState } from "react";
import { CoinIcon, fmtG } from "../components/Gold";
import { modeGold, raidById } from "../data/plannerRaids";
import { MIN_DPS_SHEET, RAID_GUIDES, type Gate, type RaidGuide } from "../data/raids";
import { GuideEditor } from "../components/GuideEditor";
import { api, useAuth } from "../lib/auth";
import { applyText, textOf, type GuideText } from "../lib/raidGuideText";
import { linkHandler } from "../lib/router";

type Mode = "hard" | "nightmare";

/** 205_511_399 -> "206M", 1_375_452_007 -> "1.38B". */
export const fmtDps = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : `${Math.round(n / 1e6)}M`);

/** One compact line per gate: minimum DPS per DPS player for each difficulty, the selected one highlighted. */
function GateDps({ gate, raid, mode }: { gate: Gate; raid: RaidGuide; mode: Mode }) {
  if (!gate.minDps) return null;
  const tiers = [
    { key: "normal", label: raid.labels.normal ?? "Normal" },
    { key: "hard", label: raid.labels.hard },
    { key: "nightmare", label: raid.labels.nightmare },
  ] as const;
  return (
    <p className="gatedps">
      <span className="gatedps__label" title="Minimum DPS each DPS player needs (supports excluded); hover a value for the team total">
        Min DPS<span className="gatedps__per"> / player</span>
      </span>
      {tiers.map((t) => {
        const d = gate.minDps![t.key];
        return (
          <span
            key={t.key}
            className={`gatedps__val ${t.key === mode ? `is-on ${t.key === "nightmare" ? "is-nm" : ""}` : ""}`}
            title={`${t.label}: ${fmtDps(d.player)} per DPS player, ${fmtDps(d.team)} for the whole team`}
          >
            <small>{t.label}</small> {fmtDps(d.player)}
          </span>
        );
      })}
    </p>
  );
}

interface GuideEdit {
  canEdit: boolean;
  edited: boolean;
  onSave: (text: GuideText | null) => Promise<void>;
}

function Guide({ raid, edit }: { raid: RaidGuide; edit: GuideEdit }) {
  const [mode, setMode] = useState<Mode>("hard");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (text: GuideText | null) => {
    setSaving(true);
    setError(null);
    try {
      await edit.onSave(text);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };
  const planned = raidById(raid.slug);
  const regular = (planned?.modes ?? []).filter((m) => !m.solo);
  const solo = planned?.modes.find((m) => m.solo);
  const tiers = [
    ...(solo ? [{ key: "solo", label: solo.label, ilvl: solo.ilvl, gold: modeGold(solo), on: false }] : []),
    ...(["normal", "hard", "nightmare"] as const).map((key, i) => ({
      key,
      label: key === "normal" ? (raid.labels.normal ?? "Normal") : raid.labels[key],
      ilvl: raid.ilvl[key],
      gold: regular[i] ? modeGold(regular[i]) : null,
      on: key === mode,
    })),
  ];
  return (
    <article className="guide">
      <header className="guide__head">
        <div>
          <p className="eyebrow">{raid.kind}</p>
          <h2>{raid.name}</h2>
          {(raid.bossType || raid.weakness) && (
            <p className="guide__monster">
              {raid.bossType && (
                <span>
                  <small>Type</small> {raid.bossType}
                </span>
              )}
              {raid.weakness && (
                <span>
                  <small>Weak to</small> {raid.weakness}
                </span>
              )}
            </p>
          )}
        </div>
        <dl className="ilvls">
          {tiers.map((t) => (
            <div key={t.key} className={t.on ? `is-on ${t.key === "nightmare" ? "is-nm" : ""}` : t.key === "solo" ? "is-solo" : ""}>
              <dt>{t.label}</dt>
              <dd>{t.ilvl}</dd>
              {t.gold && (
                <dd className="ilvls__gold" title={t.gold.bound ? `${fmtG(t.gold.unbound)} tradable + ${fmtG(t.gold.bound)} bound` : "All tradable"}>
                  <CoinIcon size={12} />
                  {fmtG(t.gold.bound + t.gold.unbound)}
                </dd>
              )}
              {t.gold && t.gold.bound > 0 && <dd className="ilvls__bound">{t.gold.unbound === 0 ? "all bound" : `${fmtG(t.gold.bound)} bound`}</dd>}
            </div>
          ))}
        </dl>
      </header>

      <hr className="guide__rule" />

      <div className="guide__bar">
      <div className="segmented" role="tablist" aria-label="Difficulty">
        <button role="tab" aria-selected={mode === "hard"} onClick={() => setMode("hard")}>
          {raid.labels.hard} guide
        </button>
        <button role="tab" aria-selected={mode === "nightmare"} onClick={() => setMode("nightmare")} className="segmented__nm">
          {raid.labels.nightmare} changes
        </button>
      </div>
        <a className="mindps" href={MIN_DPS_SHEET} target="_blank" rel="noopener noreferrer" title="Boss HP and the minimum team / individual DPS needed for each raid (Google Sheets)">
          <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
            <path d="M3 16h14M5 13V9M9 13V5M13 13V8M17 13V3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          Minimum DPS ↗
        </a>
      </div>

      {editing ? (
        <GuideEditor
          initial={textOf(raid)}
          labels={raid.labels}
          edited={edit.edited}
          saving={saving}
          error={error}
          onSave={(t) => void save(t)}
          onReset={() => void save(null)}
          onCancel={() => {
            setEditing(false);
            setError(null);
          }}
        />
      ) : mode === "hard" ? (
        <>
          <section className="guide__block">
            <h3>Good to know</h3>
            <ul className="bullets">
              {raid.general.map((g, i) => (
                <li key={i}>{g}</li>
              ))}
            </ul>
          </section>
          {raid.gates.map((gate, gi) => (
            <section key={gi} className="guide__block">
              <h3>
                {gate.name} <span className="muted">· {gate.boss}</span>
              </h3>
              <GateDps gate={gate} raid={raid} mode={mode} />
              <ol className="mechs">
                {gate.hard.map((m, mi) => (
                  <li key={mi}>
                    {m.at && <span className="mechs__at">{m.at}</span>}
                    <div>
                      <strong>{m.name}</strong>
                      <p>{m.tip}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </>
      ) : (
        <>
          <p className="callout">
            Everything from the {raid.labels.hard} guide still applies. These are the differences on {raid.labels.nightmare}.
          </p>
          <section className="guide__block">
            <h3>General changes</h3>
            <ul className="bullets bullets--nm">
              {raid.nightmareGeneral.map((g, i) => (
                <li key={i}>{g}</li>
              ))}
            </ul>
          </section>
          {raid.gates.map((gate, gi) => (
            <section key={gi} className="guide__block">
              <h3>
                {gate.name} <span className="muted">· {gate.boss}</span>
              </h3>
              <GateDps gate={gate} raid={raid} mode={mode} />
              <ul className="bullets bullets--nm">
                {gate.nightmare.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <footer className="guide__links">
        <span className="muted small">Full guides:</span>
        {raid.links.map((l) => (
          <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="pill-link">
            {l.label} ↗
          </a>
        ))}
        {edit.canEdit && !editing && (
          <button
            className="btn btn--ghost guide__edit"
            onClick={() => {
              setEditing(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            ✎ Edit guide
          </button>
        )}
      </footer>
    </article>
  );
}

export function Raids({ slug }: { slug?: string }) {
  const { status } = useAuth();
  const [edits, setEdits] = useState<{ guides: Record<string, GuideText>; canEdit: boolean }>({ guides: {}, canEdit: false });
  const original = RAID_GUIDES.find((r) => r.slug === slug) ?? RAID_GUIDES[0];
  const raid = applyText(original, edits.guides[original.slug]);

  // Load edited text straight away (everyone sees it, signed in or not); reload once sign-in settles to learn whether you may edit.
  useEffect(() => {
    api<{ guides: Record<string, GuideText>; canEdit: boolean }>("/api/raidguides")
      .then((d) => setEdits({ guides: d.guides ?? {}, canEdit: d.canEdit }))
      .catch(() => undefined); // Keep the built-in text if the API isn't reachable.
  }, [status]);

  const onSave = async (text: GuideText | null) => {
    const d = await api<{ guides: Record<string, GuideText>; canEdit: boolean }>("/api/raidguides", {
      method: "PUT",
      body: JSON.stringify({ slug: original.slug, text }),
    });
    setEdits({ guides: d.guides ?? {}, canEdit: d.canEdit });
  };
  return (
    <section className="page">
      <header className="page__head">
        <h1>Raid guides</h1>
        <p className="muted">The three newest raids, from oldest to newest release. Learn the Hard version first, then check what Nightmare changes.</p>
      </header>
      <nav className="raidtabs" aria-label="Raids">
        {RAID_GUIDES.map((r) => (
          <a
            key={r.slug}
            href={`/raids/${r.slug}`}
            onClick={linkHandler(`/raids/${r.slug}`)}
            className="raidtab"
            aria-current={r.slug === raid.slug ? "page" : undefined}
          >
            <span className="raidtab__name">{r.name}</span>
            <span className="raidtab__meta">
              {r.kind} · {r.ilvl.hard}+
            </span>
          </a>
        ))}
      </nav>
      <Guide key={raid.slug} raid={raid} edit={{ canEdit: edits.canEdit, edited: !!edits.guides[original.slug], onSave }} />
    </section>
  );
}
