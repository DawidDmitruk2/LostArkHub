import { findNamedLinks } from "../lib/linkify";
import { useStored } from "../lib/store";

const MAX = 20_000;

export function Notepad() {
  const [text, setText] = useStored<string>("notepad", () => "", (v) => (typeof v === "string" ? v : null));
  const links = findNamedLinks(text);
  return (
    <section className="page">
      <header className="page__head">
        <h1>Notepad</h1>
        <p className="muted">Your own notes and links. Saved on this device, and to your account when you're signed in.</p>
        <p className="notepad__tip small">
          <strong>Custom links:</strong> write <code>[text](https://link)</code> to show your own text instead of the address, like on Discord. For
          example <code>[Serca guide](https://maxroll.gg/lost-ark)</code> becomes a <em>Serca guide</em> button below.
        </p>
      </header>
      <textarea
        className="notepad"
        value={text}
        maxLength={MAX}
        placeholder={"Type anything…\n\n[My build](https://lostark.bible) makes a link called “My build”."}
        spellCheck={false}
        aria-label="Notepad"
        onChange={(e) => setText(e.target.value)}
      />
      {links.length > 0 && (
        <div className="notepad__links">
          <span className="small muted">Links</span>
          {links.map((l) => (
            <a key={`${l.label}\n${l.url}`} className="pill-link" href={l.url} target="_blank" rel="noopener noreferrer nofollow" title={l.url}>
              {l.label} ↗
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
