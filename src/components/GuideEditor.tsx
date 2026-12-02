import { useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from "react";
import type { GuideText } from "../lib/raidGuideText";

/** A textarea that grows to fit its text (on any screen width), so nothing is hidden behind a scrollbar. */
function AutoText(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} />;
}

/** Editable list of lines (one textarea per line) with add/remove. */
function Lines(props: { label: string; lines: string[]; onChange: (l: string[]) => void; placeholder: string }) {
  return (
    <div className="ged__lines">
      {props.lines.map((line, i) => (
        <div key={i} className="ged__line">
          <AutoText
            value={line}
            maxLength={600}
            placeholder={props.placeholder}
            aria-label={`${props.label} line ${i + 1}`}
            onChange={(e) => props.onChange(props.lines.map((l, j) => (j === i ? e.target.value : l)))}
          />
          <button type="button" className="iconbtn" onClick={() => props.onChange(props.lines.filter((_, j) => j !== i))} aria-label="Remove line" title="Remove line">
            ×
          </button>
        </div>
      ))}
      <button type="button" className="ged__add" onClick={() => props.onChange([...props.lines, ""])}>
        + Add line
      </button>
    </div>
  );
}

/** Owner-only editor for a raid guide's text: Hard mechanics and Nightmare changes for every gate. */
export function GuideEditor(props: {
  initial: GuideText;
  labels: { hard: string; nightmare: string };
  edited: boolean;
  saving: boolean;
  error: string | null;
  onSave: (t: GuideText) => void;
  onReset: () => void;
  onCancel: () => void;
}) {
  const [t, setT] = useState<GuideText>(props.initial);
  const setGate = (i: number, fn: (g: GuideText["gates"][number]) => GuideText["gates"][number]) =>
    setT((cur) => ({ ...cur, gates: cur.gates.map((g, j) => (j === i ? fn(g) : g)) }));

  return (
    <form
      className="ged"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSave(t);
      }}
    >
      <p className="callout">Editing the text everyone sees. Empty lines are dropped when you save.</p>

      <section className="guide__block">
        <h3>Boss type &amp; weakness</h3>
        <div className="ged__gatehead">
          <input value={t.bossType ?? ""} maxLength={40} placeholder="Type, e.g. Demon" aria-label="Boss type" onChange={(e) => setT({ ...t, bossType: e.target.value })} />
          <input value={t.weakness ?? ""} maxLength={40} placeholder="Weak to, e.g. Holy" aria-label="Weakness" onChange={(e) => setT({ ...t, weakness: e.target.value })} />
        </div>
      </section>

      <section className="guide__block">
        <h3>Good to know</h3>
        <Lines label="Good to know" lines={t.general} placeholder="A tip for the whole raid" onChange={(general) => setT({ ...t, general })} />
      </section>

      <section className="guide__block">
        <h3>{props.labels.nightmare}: general changes</h3>
        <Lines label="General changes" lines={t.nightmareGeneral} placeholder="What changes on this difficulty" onChange={(nightmareGeneral) => setT({ ...t, nightmareGeneral })} />
      </section>

      {t.gates.map((g, gi) => (
        <section key={gi} className="guide__block ged__gate">
          <div className="ged__gatehead">
            <input value={g.name} maxLength={60} aria-label={`Gate ${gi + 1} name`} onChange={(e) => setGate(gi, (x) => ({ ...x, name: e.target.value }))} />
            <input value={g.boss} maxLength={80} placeholder="Boss" aria-label={`Gate ${gi + 1} boss`} onChange={(e) => setGate(gi, (x) => ({ ...x, boss: e.target.value }))} />
          </div>

          <h4 className="ged__sub">{props.labels.hard} mechanics</h4>
          <ol className="ged__mechs">
            {g.hard.map((m, mi) => (
              <li key={mi} className="ged__mech">
                <div className="ged__mechhead">
                  <input
                    className="ged__at"
                    value={m.at ?? ""}
                    maxLength={24}
                    placeholder="x120"
                    title="HP bar or phase (optional)"
                    aria-label="When"
                    onChange={(e) => setGate(gi, (x) => ({ ...x, hard: x.hard.map((y, j) => (j === mi ? { ...y, at: e.target.value } : y)) }))}
                  />
                  <input
                    value={m.name}
                    maxLength={100}
                    placeholder="Mechanic name"
                    aria-label="Mechanic name"
                    onChange={(e) => setGate(gi, (x) => ({ ...x, hard: x.hard.map((y, j) => (j === mi ? { ...y, name: e.target.value } : y)) }))}
                  />
                  <button type="button" className="iconbtn" disabled={mi === 0} onClick={() => setGate(gi, (x) => ({ ...x, hard: swap(x.hard, mi, mi - 1) }))} aria-label="Move up" title="Move up">
                    ↑
                  </button>
                  <button
                    type="button"
                    className="iconbtn"
                    disabled={mi === g.hard.length - 1}
                    onClick={() => setGate(gi, (x) => ({ ...x, hard: swap(x.hard, mi, mi + 1) }))}
                    aria-label="Move down"
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button type="button" className="iconbtn" onClick={() => setGate(gi, (x) => ({ ...x, hard: x.hard.filter((_, j) => j !== mi) }))} aria-label="Remove mechanic" title="Remove mechanic">
                    ×
                  </button>
                </div>
                <AutoText
                  value={m.tip}
                  maxLength={800}
                  placeholder="How to handle it"
                  aria-label="Tip"
                  onChange={(e) => setGate(gi, (x) => ({ ...x, hard: x.hard.map((y, j) => (j === mi ? { ...y, tip: e.target.value } : y)) }))}
                />
              </li>
            ))}
          </ol>
          <button type="button" className="ged__add" onClick={() => setGate(gi, (x) => ({ ...x, hard: [...x.hard, { at: "", name: "", tip: "" }] }))}>
            + Add mechanic
          </button>

          <h4 className="ged__sub">{props.labels.nightmare} changes</h4>
          <Lines label={`${g.name} ${props.labels.nightmare}`} lines={g.nightmare} placeholder="What changes in this gate" onChange={(nightmare) => setGate(gi, (x) => ({ ...x, nightmare }))} />
        </section>
      ))}

      {props.error && <p className="roster__error">{props.error}</p>}
      <div className="ged__actions">
        <button className="btn" type="submit" disabled={props.saving}>
          {props.saving ? "Saving…" : "Save"}
        </button>
        <button className="btn btn--ghost" type="button" onClick={props.onCancel} disabled={props.saving}>
          Cancel
        </button>
        {props.edited && (
          <button
            className="btn btn--ghost btn--danger ged__reset"
            type="button"
            disabled={props.saving}
            onClick={() => window.confirm("Throw away your edits and go back to the original guide text?") && props.onReset()}
          >
            Reset to original
          </button>
        )}
      </div>
    </form>
  );
}

function swap<T>(list: T[], a: number, b: number): T[] {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}
