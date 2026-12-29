import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../lib/auth";
import { type PlannerState } from "../lib/planner";
import { drawRoster } from "../lib/rosterImage";
import { BOT_PERMISSIONS, MAX_TEXT, characterLine, defaultRoster, loadRosterCard, missingFrom, parseRoster, ROSTER_LINK, rosterUrl, updateLevels, type RosterCard } from "../lib/rosterText";
import { useStored } from "../lib/store";
import { Modal } from "./Modal";

const BOT_INVITE = "https://discord.com/oauth2/authorize?client_id=1577358284833161497&scope=bot+applications.commands&permissions=" + BOT_PERMISSIONS;

const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("No picture"))), "image/png"));

/** Your roster as a short text you edit like a Discord message. The bot posts it in Discord and keeps it up to date (server/discordBot.ts). */
export function RosterShare({ state, onClose }: { state: PlannerState; onClose: () => void }) {
  const { status } = useAuth();
  const chars = state.characters;
  const [card, setCard] = useStored<RosterCard>("rosterCard", () => defaultRoster(state), loadRosterCard);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const touched = useRef(false);
  const preview = useRef<HTMLDivElement>(null);

  // Item levels that went up since last time.
  const levels = chars.map((c) => `${c.name}:${c.ilvl}`).join();
  useEffect(() => {
    const text = updateLevels(card.text, chars);
    if (text !== card.text) setCard((c) => ({ ...c, text }));
  }, [levels]); // eslint-disable-line react-hooks/exhaustive-deps

  const bible = rosterUrl(state);
  const lines = useMemo(() => parseRoster(card.text, chars, bible), [card.text, chars, bible]);
  useEffect(() => {
    let alive = true;
    void drawRoster(lines).then((c) => alive && setCanvas(c));
    return () => {
      alive = false;
    };
  }, [lines]);
  useEffect(() => {
    if (!canvas) return;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Preview of your roster");
    preview.current?.replaceChildren(canvas);
  }, [canvas]);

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

  const copyPicture = async () => {
    if (!canvas) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": toBlob(canvas) })]);
      setNote("Copied");
    } catch {
      setNote("This browser doesn't allow copying pictures. Use Download instead.");
    }
  };
  const download = async () => {
    if (!canvas) return;
    const url = URL.createObjectURL(await toBlob(canvas));
    const a = document.createElement("a");
    a.href = url;
    a.download = "roster.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const startOver = () => {
    if (window.confirm("Replace your text with a new one from the planner?")) edit(defaultRoster(state).text);
  };

  const missing = missingFrom(card.text, chars);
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
              onChange={(e) => {
                const text = e.target.value;
                edit(text);
                setNote(null);
              }}
            />
            <div className="rostershare__add" onMouseDown={(e) => e.preventDefault() /* keep the cursor where it is */}>
              {missing.map((c) => (
                <button key={c.id} className="pill-link" onClick={() => addLine(characterLine(c))}>
                  + {c.name}
                </button>
              ))}
              <button className="pill-link" onClick={() => addLine("\n-----Section-----", "Section")}>
                + Section
              </button>
              {!card.text.includes("](bible)") && (
                <button className="pill-link" onClick={() => addLine(ROSTER_LINK, "Full roster")}>
                  + Roster link
                </button>
              )}
            </div>
          </div>
          <div className="rostershare__preview" ref={preview} />
        </div>
        <p className="muted small">
          Type anything. Planner characters get their icon and newest item level by themselves; for others, start the line with the class, like <code>:bard: Name - 1710</code>.
        </p>
        <p className="small">
          <strong>In Discord:</strong> type <code>/roster</code> and the Lost Ark Hub bot posts this under your name, with the class icons. Changes you make here show up there by themselves
          {status === "signed-in" ? "." : ", if you're signed in."}
        </p>
        <div className="sharebox__row">
          <a className="btn" href={BOT_INVITE} target="_blank" rel="noopener noreferrer">
            Add the bot to a server ↗
          </a>
          <button className="btn btn--ghost" onClick={() => void copyPicture()} disabled={!canvas}>
            Copy picture
          </button>
          <button className="btn btn--ghost" onClick={() => void download()} disabled={!canvas}>
            Download
          </button>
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
