import { useEffect, useRef, useState } from "react";
import { Modal } from "./Modal";

/**
 * Creates a share link for some raid groups, copies it straight away and shows it with a Copy button.
 * `payload` is what gets saved on the server (see server/share.ts).
 */
export function ShareDialog({ title, payload, onClose }: { title: string; payload: unknown; onClose: () => void }) {
  const [state, setState] = useState<{ url?: string; error?: string; copied?: boolean; autoFailed?: boolean }>({});
  const input = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  const copy = async (url: string, auto = false) => {
    try {
      await navigator.clipboard.writeText(url);
      setState((s) => ({ ...s, copied: true, autoFailed: false }));
    } catch {
      // Some browsers only allow copying right after a click; select the text so Ctrl+C works.
      input.current?.select();
      setState((s) => ({ ...s, copied: false, autoFailed: auto }));
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const res = await fetch("/api/share", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
        const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
        if (!res.ok || !body.id) throw new Error(body.error ?? `Couldn't create the link (${res.status})`);
        const url = `${window.location.origin}/share/${body.id}`;
        setState({ url });
        void copy(url, true);
      } catch (e) {
        setState({ error: e instanceof Error ? e.message : "Couldn't create the link" });
      }
    })();
  }, [payload]);

  return (
    <Modal label={title} eyebrow="Share" title={title} onClose={onClose}>
      {!state.url && !state.error && <p className="muted">Creating link…</p>}
      {state.error && <p className="roster__error">{state.error}</p>}
      {state.url && (
        <div className="sharebox">
          <div className="sharebox__row">
            <input ref={input} readOnly value={state.url} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
            <button className="btn" onClick={() => void copy(state.url!)}>
              {state.copied ? "Copied ✓" : "Copy"}
            </button>
          </div>
          <p className={`small ${state.copied ? "sharebox__ok" : "muted"}`}>
            {state.copied
              ? "Link copied. Paste it anywhere: it opens a page with these groups, and names link to lostark.bible."
              : state.autoFailed
                ? "Press Copy (or Ctrl+C) to copy the link."
                : "Anyone with the link can see these groups. It stays up for 180 days."}
          </p>
          <a className="pill-link" href={state.url} target="_blank" rel="noopener noreferrer">
            Open the page ↗
          </a>
        </div>
      )}
    </Modal>
  );
}
