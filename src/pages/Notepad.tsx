import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { noteSegments } from "../lib/linkify";
import { useStored } from "../lib/store";

const MAX = 20_000;

/** Where in the note text a click in the rendered view landed (plain runs carry their start in data-at). */
function clickOffset(fallback: number): number {
  const sel = window.getSelection();
  const node = sel?.anchorNode;
  const host = node?.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element | null);
  const at = host?.closest<HTMLElement>("[data-at]")?.dataset.at;
  return at === undefined ? fallback : Number(at) + (node?.nodeType === Node.TEXT_NODE ? (sel?.anchorOffset ?? 0) : 0);
}

export function Notepad() {
  const [text, setText] = useStored<string>("notepad", () => "", (v) => (typeof v === "string" ? v : null));
  const [editing, setEditing] = useState(false);
  const caret = useRef<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const showEditor = editing || !text.trim();

  // Put the caret where the note was clicked.
  useLayoutEffect(() => {
    if (!editing || !area.current) return;
    const at = caret.current ?? area.current.value.length;
    area.current.focus();
    area.current.setSelectionRange(at, at);
    caret.current = null;
  }, [editing]);

  const startEditing = (e?: MouseEvent) => {
    if (e && (e.target as Element).closest("a")) return; // Clicking a link opens it.
    caret.current = e ? clickOffset(text.length) : text.length;
    setEditing(true);
  };

  return (
    <section className="page">
      <header className="page__head">
        <h1>Notepad</h1>
        <p className="muted">Your own notes and links. Saved on this device, and to your account when you're signed in.</p>
      </header>
      {showEditor ? (
        <textarea
          ref={area}
          className="notepad"
          value={text}
          maxLength={MAX}
          placeholder={"Type anything…\n\n[My build](https://lostark.bible) shows as a gold link called “My build”."}
          spellCheck={false}
          aria-label="Notepad"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => setEditing(false)}
        />
      ) : (
        <div
          className="notepad notepad--view"
          role="textbox"
          aria-multiline="true"
          aria-label="Notepad (click to edit)"
          tabIndex={0}
          onClick={startEditing}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              startEditing();
            }
          }}
        >
          {noteSegments(text).map((s) =>
            "url" in s ? (
              <a key={s.at} className="notelink" href={s.url} target="_blank" rel="noopener noreferrer nofollow" title={s.url}>
                {s.label}
              </a>
            ) : (
              <span key={s.at} data-at={s.at}>
                {s.text}
              </span>
            ),
          )}
        </div>
      )}
    </section>
  );
}
