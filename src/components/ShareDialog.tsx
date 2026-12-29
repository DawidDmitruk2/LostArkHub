import { useEffect, useRef, useState } from "react";
import { api, useAuth } from "../lib/auth";
import { drawShareImage, type ImageGroup } from "../lib/shareImage";
import { Modal } from "./Modal";
import { SignInNote } from "./SignInNote";

const linkUrl = (id: string) => `${window.location.origin}/share/${id}`;

/** A link that always shows the group as it is now. Only for signed-in people: it reads the group from their account. */
function LiveLink({ group }: { group: string }) {
  const { status, providers, startSignIn, saveNow } = useAuth();
  /** undefined while we look up whether this group already has a link. */
  const [id, setId] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (status !== "signed-in") return;
    let alive = true;
    api<{ links: Record<string, string> }>("/api/share")
      .then((d) => alive && setId(d.links[group] ?? null))
      .catch(() => alive && setId(null));
    return () => {
      alive = false;
    };
  }, [status, group]);

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(linkUrl(link));
      setCopied(true);
    } catch {
      input.current?.select(); // Copying isn't allowed here; Ctrl+C works on the selected text.
      setCopied(false);
    }
  };
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };
  const create = () =>
    run(async () => {
      if (!(await saveNow())) throw new Error("Couldn't save your groups to your account. Please try again.");
      const d = await api<{ id: string }>("/api/share", { method: "POST", body: JSON.stringify({ group }) });
      setId(d.id);
      await copy(d.id);
    });
  const stop = () =>
    run(async () => {
      await api(`/api/share/${id}`, { method: "DELETE" });
      setId(null);
      setCopied(false);
    });

  if (status === "unavailable") return null;
  return (
    <section className="sharebox__part">
      <h3>Live link</h3>
      {status === "signed-out" ? (
        <>
          <p className="muted small">Shows the group as it is now, also after you change it. Live links only work with an account, because the group has to be saved to it. Opening one doesn't need an account.</p>
          <div className="sharebox__row">
            {providers.google && (
              <button className="btn" onClick={() => startSignIn("google")}>
                Sign in with Google
              </button>
            )}
            {providers.discord && (
              <button className="btn btn--ghost" onClick={() => startSignIn("discord")}>
                Sign in with Discord
              </button>
            )}
          </div>
          <SignInNote />
        </>
      ) : id ? (
        <>
          <div className="sharebox__row">
            <input ref={input} readOnly value={linkUrl(id)} aria-label="Live link" onFocus={(e) => e.currentTarget.select()} />
            <button className="btn" onClick={() => void copy(id)}>
              {copied ? "Copied ✓" : "Copy"}
            </button>
          </div>
          <p className="muted small">Anyone with the link sees your changes a few seconds after you make them, until you stop sharing.</p>
          <div className="sharebox__row">
            <a className="pill-link" href={linkUrl(id)} target="_blank" rel="noopener noreferrer">
              Open the page ↗
            </a>
            <button className="pill-link" onClick={() => void stop()} disabled={busy}>
              Stop sharing
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted small">Shows the group as it is now, also after you change it. Anyone with the link can open it.</p>
          <div className="sharebox__row">
            <button className="btn" onClick={() => void create()} disabled={busy || id === undefined}>
              {busy ? "Creating…" : "Create live link"}
            </button>
          </div>
        </>
      )}
      {error && <p className="roster__error">{error}</p>}
    </section>
  );
}

/** The groups as a picture, made in the browser: nothing is uploaded. */
function Picture({ groups }: { groups: ImageGroup[] }) {
  const [image, setImage] = useState<{ blob: Blob; url: string } | null | undefined>(undefined);
  const [note, setNote] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    drawShareImage(groups)
      .then((blob) => setImage(blob && { blob, url: URL.createObjectURL(blob) }))
      .catch(() => setImage(null));
  }, [groups]);
  const url = image?.url;
  useEffect(() => (url ? () => URL.revokeObjectURL(url) : undefined), [url]);

  if (image === undefined) return <p className="muted small">Drawing the picture…</p>;
  if (image === null) return <p className="roster__error">This browser can't draw the picture.</p>;
  const file = new File([image.blob], "raid-groups.png", { type: "image/png" });
  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": image.blob })]);
      setNote("Copied. Paste it with Ctrl+V, for example in Discord.");
    } catch {
      setNote("This browser doesn't allow copying pictures. Use Download instead.");
    }
  };
  return (
    <section className="sharebox__part">
      <h3>Picture</h3>
      <div className="sharebox__preview">
        <img src={image.url} alt="Your raid groups" />
      </div>
      <div className="sharebox__row">
        <button className="btn" onClick={() => void copy()}>
          Copy image
        </button>
        <a className="btn btn--ghost" href={image.url} download="raid-groups.png">
          Download
        </a>
        {navigator.canShare?.({ files: [file] }) && (
          <button className="btn btn--ghost" onClick={() => void navigator.share({ files: [file] }).catch(() => undefined)}>
            Share…
          </button>
        )}
      </div>
      <p className="muted small" role="status">
        {note ?? "Shows the group as it is right now. No account needed."}
      </p>
    </section>
  );
}

/** Share one raid group, or all of them (`group` is "all"): as a live link or as a picture. */
export function ShareDialog({ title, group, groups, onClose }: { title: string; group: string; groups: ImageGroup[]; onClose: () => void }) {
  return (
    <Modal label={title} eyebrow="Share" title={title} onClose={onClose} wide>
      <div className="sharebox">
        <LiveLink group={group} />
        <Picture groups={groups} />
      </div>
    </Modal>
  );
}
