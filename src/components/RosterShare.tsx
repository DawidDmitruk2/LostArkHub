import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { api, useAuth } from "../lib/auth";
import { type PlannerState } from "../lib/planner";
import { BOT_PERMISSIONS, MAX_TEXT, addPower, characterLine, defaultRoster, emojiName, findClasses, missingFrom, ROSTER_LINK, rosterOf, rosterTable, rosterUrl, type RosterCard, type RosterLine } from "../lib/rosterText";
import { applyRemote, getValue, useStored } from "../lib/store";
import { CombatPowerIcon } from "./Gold";
import { ClassIcon } from "./ClassIcon";
import { Modal } from "./Modal";

const BOT_INVITE = "https://discord.com/oauth2/authorize?client_id=1577358284833161497&scope=bot+applications.commands&permissions=" + BOT_PERMISSIONS;

/** Text with its links and combat power. */
const Parts = ({ parts }: { parts: RosterLine["parts"] }) =>
  parts.map((part, k) =>
    part.url ? (
      <a key={k} href={part.url} target="_blank" rel="noopener noreferrer">
        {part.text}
      </a>
    ) : part.power ? (
      <span key={k} className={`cp cp--${part.power}`}>
        <CombatPowerIcon size={12} support={part.power === "support"} />
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );

/** Your roster as a short text you edit like a Discord message. The bot posts it in Discord; changes here show up there after a command (server/discordBot.ts). */
export function RosterShare({ state, onClose }: { state: PlannerState; onClose: () => void }) {
  const { status } = useAuth();
  const chars = state.characters;
  const [card, setCard] = useStored<RosterCard>("rosterCard", () => defaultRoster(state), (v) => (v ? rosterOf(v, state) : null));
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const touched = useRef(false);

  // The text may have been edited in Discord since this page was opened.
  useEffect(() => {
    if (status !== "signed-in") return;
    const latest = async () => {
      if (document.visibilityState === "hidden") return;
      const { data } = await api<{ data: { rosterCard?: RosterCard } | null }>("/api/data");
      const here = getValue("rosterCard") as RosterCard | undefined;
      if (data?.rosterCard && (!here || (data.rosterCard.editedAt ?? 0) > (here.editedAt ?? 0))) applyRemote({ rosterCard: data.rosterCard });
    };
    const check = () => void latest().catch(() => undefined); // Offline: keep what's here.
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [status]);

  const bible = rosterUrl(state);
  const blocks = useMemo(() => rosterTable(card.text, chars, bible), [card.text, chars, bible]);
  const first = blocks.findIndex((b) => b.rows);
  const powers = blocks.some((b) => b.rows?.some((r) => r.power));

  const edit = (text: string) => setCard({ text, editedAt: Date.now() });

  /** Adds a line below the cursor's (or at the end), as if typed: Ctrl+Z undoes it. */
  const addLine = (line: string, select?: string) => {
    const el = box.current;
    if (!el) return;
    el.focus();
    const start = touched.current ? el.selectionStart : el.value.trimEnd().length;
    const next = el.value.indexOf("\n", start);
    const at = next < 0 ? el.value.length : next;
    const insert = (at > 0 && el.value[at - 1] !== "\n" ? "\n" : "") + line;
    if (el.value.length + insert.length > MAX_TEXT) return setNote("That's the longest message Discord allows.");
    el.setSelectionRange(at, at);
    if (!document.execCommand("insertText", false, insert)) {
      el.setRangeText(insert, at, at, "end");
      edit(el.value);
    }
    touched.current = true;
    if (select) {
      const from = at + insert.lastIndexOf(select);
      el.setSelectionRange(from, from + select.length);
    }
  };

  /** The class being typed at the start of the cursor's line, like ":bre", or combat power later in the line, like ":dps". */
  const [typing, setTyping] = useState<{ from: number; to: number; options: string[]; at: number } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  // Only when the highlight moves or the list changes, so scrolling through it isn't undone by a redraw.
  const highlighted = typing?.options[typing.at];
  const listed = typing?.options.length;
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [highlighted, listed]);
  const lookForClass = () => {
    const el = box.current;
    if (!el) return;
    const to = el.selectionStart;
    const start = el.value.lastIndexOf("\n", to - 1) + 1;
    const before = to === el.selectionEnd ? el.value.slice(start, to) : "";
    const first = /^\s*:([\w ]*)$/.exec(before);
    // Further on in a line it's combat power.
    const m = first ?? /\S\s+:(\w*)$/.exec(before);
    const options = !m ? [] : first ? findClasses(m[1]) : ["dps", "support"].filter((r) => r.startsWith(m[1].toLowerCase()));
    setTyping((t) => (m && options.length ? { from: to - m[1].length - 1, to, options, at: t && t.options.join() === options.join() ? t.at : 0 } : null));
  };
  const pickClass = (name: string) => {
    const el = box.current;
    if (!el || !typing) return;
    el.focus();
    // Also replace the rest of a class that was already there.
    const rest = /^\w*: ?/.exec(el.value.slice(typing.to))?.[0].length ?? 0;
    el.setSelectionRange(typing.from, typing.to + rest);
    const insert = `:${emojiName(name)}: `;
    if (!document.execCommand("insertText", false, insert)) {
      el.setRangeText(insert, typing.from, typing.to + rest, "end");
      edit(el.value);
    }
    setTyping(null);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!typing) return;
    const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (move) setTyping({ ...typing, at: (typing.at + move + typing.options.length) % typing.options.length });
    else if (e.key === "Enter" || e.key === "Tab") pickClass(typing.options[typing.at]);
    else if (e.key === "Escape") {
      e.nativeEvent.stopPropagation(); // Closes the list, not the window.
      setTyping(null);
    } else return;
    e.preventDefault();
  };

  const startOver = () => {
    if (window.confirm("Replace your text with a new one from the planner?")) edit(defaultRoster(state).text);
  };

  const missing = missingFrom(card.text, chars);
  const withPower = addPower(card.text, chars);
  return (
    <Modal label="Share roster" eyebrow="Share" title="Share roster" onClose={onClose} wide>
      <div className="sharebox">
        <div className="rostershare">
          <div className="rostershare__edit">
            <textarea
              ref={box}
              className="rostershare__text"
              value={card.text}
              maxLength={MAX_TEXT}
              spellCheck={false}
              aria-label="Roster text"
              onFocus={() => (touched.current = true)}
              onKeyDown={onKeyDown}
              onClick={lookForClass}
              onBlur={() => setTyping(null)}
              onChange={(e) => {
                const text = e.target.value;
                edit(text);
                setNote(null);
                lookForClass();
              }}
            />
            {typing && (
              <div ref={list} className="rostershare__add rostershare__classes" role="listbox" aria-label="Classes" onMouseDown={(e) => e.preventDefault()}>
                {typing.options.map((name, n) => (
                  <button key={name} role="option" aria-selected={n === typing.at} className="pill-link" onClick={() => pickClass(name)}>
                    {name === "dps" || name === "support" ? (
                      <>
                        <span className={`cp cp--${name}`}>
                          <CombatPowerIcon size={16} support={name === "support"} />
                        </span>
                        Combat power ({name === "dps" ? "DPS" : "support"})
                      </>
                    ) : (
                      <>
                        <ClassIcon className={name} /> {name}
                      </>
                    )}
                  </button>
                ))}
              </div>
            )}
            <div className="rostershare__add" hidden={!!typing} onMouseDown={(e) => e.preventDefault() /* keep the cursor where it is */}>
              {missing.map((c) => (
                <button key={c.id} className="pill-link" onClick={() => addLine(characterLine(c))}>
                  + {c.name}
                </button>
              ))}
              <button className="pill-link" onClick={() => addLine("\n-----Section-----", "Section")}>
                + Section
              </button>
              {withPower !== card.text && (
                <button className="pill-link" onClick={() => (withPower.length > MAX_TEXT ? setNote("That's the longest message Discord allows.") : edit(withPower))}>
                  + Combat power
                </button>
              )}
              {!card.text.includes("](bible)") && (
                <button className="pill-link" onClick={() => addLine(ROSTER_LINK, "Full roster")}>
                  + Roster link
                </button>
              )}
            </div>
          </div>
          <div className="rostershare__preview" aria-label="Preview">
            {blocks.map((b, n) =>
              b.rows ? (
                <Fragment key={n}>
                <table>
                  <thead>
                    <tr>
                      <th>{b.title ?? (n === first ? "Character" : "")}</th>
                      <th>{n === first && "Item level"}</th>
                      <th>{n === first && powers && "Combat power"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, k) => (
                      <tr key={k}>
                        <td>
                          <ClassIcon className={r.className} /> <Parts parts={r.name} />
                        </td>
                        <td>{r.ilvl}</td>
                        <td>{r.power && <Parts parts={[{ text: r.power.value, power: r.power.role }]} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {b.notes?.map((parts, k) => (
                  <p key={k}>
                    <Parts parts={parts} />
                  </p>
                ))}
                </Fragment>
              ) : (
                <div key={n}>
                  {b.title && <strong>{b.title}</strong>}
                  {b.text?.map((parts, k) => (
                    <p key={k}>
                      <Parts parts={parts} />
                    </p>
                  ))}
                </div>
              ),
            )}
          </div>
        </div>
        <p className="muted small">
          Type anything. Planner characters get their icon by themselves; for others, start the line with <code>:</code> and pick a class. A <code>:</code> after the item level adds combat power.
        </p>
        <p className="small">
          <strong>In Discord:</strong> type <code>/roster</code> and the Lost Ark Hub bot posts this table under your name. Changes here show up there when you use <code>/roster</code> again{status === "signed-in" ? "" : " (if you're signed in)"}. <code>/sync</code> also updates item levels and combat power from your planner.
        </p>
        <div className="sharebox__row">
          <a className="btn" href={BOT_INVITE} target="_blank" rel="noopener noreferrer">
            Add the bot to a server ↗
          </a>
          <button className="linkbtn small rostershare__reset" onClick={startOver}>
            Start over
          </button>
        </div>
        {note && (
          <p className="muted small" role="status">
            {note}
          </p>
        )}
      </div>
    </Modal>
  );
}
