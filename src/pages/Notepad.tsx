import { findLinks } from "../lib/linkify";
import { useStored } from "../lib/store";

const MAX = 20_000;

export function Notepad() {
  const [text, setText] = useStored<string>("notepad", () => "", (v) => (typeof v === "string" ? v : null));
  const links = findLinks(text);
  return (
    <section className="page">
      <header className="page__head">
        <h1>Notepad</h1>
        <p className="muted">Your own notes and links. Saved on this device, and to your account when you're signed in.</p>
      </header>
      <textarea
        className="notepad"
        value={text}
        maxLength={MAX}
        placeholder="Type anything…"
        spellCheck={false}
        aria-label="Notepad"
        onChange={(e) => setText(e.target.value)}
      />
      {links.length > 0 && (
        <div className="notepad__links">
          <span className="small muted">Links</span>
          {links.map((l) => (
            <a key={l} className="pill-link" href={l} target="_blank" rel="noopener noreferrer nofollow">
              {l.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)} ↗
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
