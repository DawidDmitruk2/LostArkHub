import { CloseIcon } from "../components/CloseIcon";
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api, useAuth } from "../lib/auth";
import {
  BULLET_PREFIX,
  centerLines,
  HEADING_PREFIX,
  imageLinks,
  indentLines,
  linkSelection,
  prefixLines,
  renderMarkdown,
  SUBTEXT_PREFIX,
  surroundLines,
  uncentered,
  wrapSelection,
  type Edit,
} from "../lib/markdown";
import { clearDraft, draftsToOpen, loadDrafts, saveDraft } from "../lib/noteDrafts";
import { imageLimitText, MAX_IMAGE_BYTES, maxImageBytes, tldrBytes, tldrSpaceWarning } from "../lib/tldrLimit";

interface NoteImage {
  id: string;
}

interface Note {
  id: string;
  title: string;
  body: string;
  /** Missing on notes last saved before publish dates were kept. */
  publishedAt?: string;
  updatedAt: string;
  images?: NoteImage[];
}

interface TldrResponse {
  notes: Note[];
  updatedAt: string | null;
  canEdit: boolean;
}

const MAX_IMAGES = 50;
const imageUrl = (id: string) => `/api/tldr/images/${id}`;

const dateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

/** Shrink big photos/screenshots before upload (max 1920px, WebP). GIFs are sent as they are to keep animation. */
/**
 * Whether drawing on a canvas gives back the real pixels. Anti-fingerprinting protection (Brave's "Block fingerprinting",
 * Firefox's resistFingerprinting, canvas-blocker extensions) can swap them for noise, and a shrunk image then comes out
 * as coloured stripes. Checked once with a few known colours; small changes (Brave's default "farbling") are fine.
 */
let canvasOk: boolean | undefined;
function canvasReadsBack(): boolean {
  if (canvasOk !== undefined) return canvasOk;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 4;
    const ctx = c.getContext("2d")!;
    const colors = [[200, 40, 90], [20, 180, 60], [60, 90, 230], [250, 250, 250]];
    colors.forEach(([r, g, b], i) => {
      ctx.fillStyle = `rgb(${r} ${g} ${b})`;
      ctx.fillRect(i, 0, 1, 4);
    });
    const px = ctx.getImageData(0, 0, 4, 4).data;
    canvasOk = colors.every(([r, g, b], i) =>
      [0, 1, 2, 3].every((y) => {
        const o = (y * 4 + i) * 4;
        return Math.abs(px[o] - r) <= 3 && Math.abs(px[o + 1] - g) <= 3 && Math.abs(px[o + 2] - b) <= 3 && px[o + 3] >= 252;
      }),
    );
  } catch {
    canvasOk = false;
  }
  return canvasOk;
}

async function prepareImage(file: File): Promise<Blob> {
  if (file.type === "image/gif" || typeof createImageBitmap === "undefined") return file;
  // Can't shrink it here without getting noise: send it as it is (uploadImage stops it if it's too big).
  if (!canvasReadsBack()) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size <= 600_000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.88, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", q));
    // Screenshots with flat colours can come out bigger as WebP: then keep the original if it fits.
    if (blob && blob.size <= MAX_IMAGE_BYTES) return blob.size > file.size && file.size <= MAX_IMAGE_BYTES ? file : blob;
  }
  return file;
}

/** Upload one image. */
async function uploadImage(file: File, signal?: AbortSignal): Promise<NoteImage> {
  const blob = await prepareImage(file);
  signal?.throwIfAborted();
  const type = blob.type || file.type;
  if (blob.size > maxImageBytes(type))
    throw new Error(
      type === "image/gif" || canvasReadsBack()
        ? `${file.name} is too large (${imageLimitText(type)})`
        : `${file.name} is too large (${imageLimitText(type)}). Your browser's fingerprinting protection stops the site from shrinking it: allow it for this site, or shrink the image first.`,
    );
  const res = await fetch("/api/tldr/images", { method: "POST", credentials: "same-origin", headers: { "content-type": blob.type || file.type }, body: blob, signal });
  const out = (await res.json().catch(() => null)) as { id?: string; error?: string } | null;
  if (!res.ok || !out?.id) throw new Error(out?.error ?? `Upload failed (${res.status})`);
  return { id: out.id };
}

/* ---------- Icons ---------- */

const Icon = {
  center: (
    <svg viewBox="0 0 20 20" width="16" height="16">
      <path d="M3 4h14M6 8h8M3 12h14M6 16h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
  lines: (
    <svg viewBox="0 0 20 20" width="16" height="16">
      <path d="M2 4h16M2 16h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M6 10h8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  ),
  dots: (
    <svg viewBox="0 0 20 20" width="16" height="16">
      <circle cx="4" cy="5" r="1.6" fill="currentColor" />
      <circle cx="4" cy="10" r="1.6" fill="currentColor" />
      <circle cx="4" cy="15" r="1.6" fill="currentColor" />
      <path d="M8 5h9M8 10h9M8 15h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
  indent: (
    <svg viewBox="0 0 20 20" width="16" height="16">
      <path d="M3 4h14M9 8h8M9 12h8M3 16h14M3 7.5l3 2.5-3 2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  image: (
    <svg viewBox="0 0 20 20" width="16" height="16">
      <rect x="2.5" y="3.5" width="15" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="7" cy="8" r="1.5" fill="currentColor" />
      <path d="M3 15l4.5-4.5 3 3 2.5-2.5 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  ),
  edit: (
    <svg viewBox="0 0 20 20" width="15" height="15">
      <path d="M13.5 3.5l3 3L7 16H4v-3z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  ),
  up: (
    <svg viewBox="0 0 20 20" width="15" height="15">
      <path d="M10 16V4M5 9l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  down: (
    <svg viewBox="0 0 20 20" width="15" height="15">
      <path d="M10 4v12M5 11l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  trash: (
    <svg viewBox="0 0 20 20" width="15" height="15">
      <path d="M4 6h12M8 6V4h4v2M6 6l.8 10h6.4L14 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  share: (
    <svg viewBox="0 0 20 20" width="15" height="15">
      <path d="M7 9l6-3.5M7 11l6 3.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="5" cy="10" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="15" cy="4.5" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="15" cy="15.5" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  ),
  link: (
    <svg viewBox="0 0 20 20" width="13" height="13">
      <path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-1 1M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l1-1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
};

/* ---------- Image viewer ---------- */

function Lightbox({ images, index, onIndex, onClose }: { images: NoteImage[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const count = images.length;
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onIndex((index + 1) % count);
      if (e.key === "ArrowLeft") onIndex((index - 1 + count) % count);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [index, count, onIndex, onClose]);

  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={`Image ${index + 1} of ${count}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <img src={imageUrl(images[index].id)} alt={`Image ${index + 1} of ${count}`} />
      <button className="lightbox__close" onClick={onClose} aria-label="Close" autoFocus>
        <CloseIcon />
      </button>
      {count > 1 && (
        <>
          <button className="lightbox__nav lightbox__nav--prev" onClick={() => onIndex((index - 1 + count) % count)} aria-label="Previous image">
            ‹
          </button>
          <button className="lightbox__nav lightbox__nav--next" onClick={() => onIndex((index + 1) % count)} aria-label="Next image">
            ›
          </button>
          <span className="lightbox__count">
            {index + 1} / {count}
          </span>
        </>
      )}
    </div>,
    document.body,
  );
}

/** Small square thumbnails; clicking one opens the viewer. */
function Thumbs(props: { images: NoteImage[]; onOpen: (i: number) => void; tools?: (img: NoteImage, i: number) => ReactNode }) {
  return (
    <ul className="thumbs">
      {props.images.map((img, i) => (
        <li key={img.id} className="thumb">
          <button type="button" className="thumb__btn" onClick={() => props.onOpen(i)} aria-label={`Open image ${i + 1}`}>
            <img src={imageUrl(img.id)} alt="" loading="lazy" />
            <span className="thumb__num">{i + 1}</span>
          </button>
          {props.tools?.(img, i)}
        </li>
      ))}
    </ul>
  );
}

/* ---------- Editor ---------- */

type FormatId = "bold" | "italic" | "bigger" | "heading" | "subtext" | "center" | "lines" | "dots" | "indent";

const FORMATS: { id: FormatId; label: string; title: string; icon: ReactNode }[] = [
  { id: "bold", label: "Bold", title: "Make the selected text bold (Ctrl+B)", icon: <strong>B</strong> },
  { id: "italic", label: "Italic", title: "Make the selected text italic (Ctrl+I)", icon: <em>I</em> },
  { id: "bigger", label: "Bigger", title: "Make the selected text bigger", icon: <span className="fmtbtn__big">A</span> },
  { id: "heading", label: "Heading", title: "Turn the selected lines into a heading", icon: "H" },
  { id: "subtext", label: "Subtext", title: "Turn the selected lines into small, muted text (-# at the start of a line)", icon: <small>a</small> },
  { id: "center", label: "Center", title: "Center the selected lines (:: at the start of a line)", icon: Icon.center },
  { id: "lines", label: "Lines", title: "Put a horizontal line above and below the selected lines (--- on its own line)", icon: Icon.lines },
  { id: "dots", label: "Dots", title: "Turn the selected lines into a dot list", icon: Icon.dots },
  { id: "indent", label: "Indent", title: "Nest the selected dots one level deeper (Tab; Shift+Tab to undo)", icon: Icon.indent },
];

/** Shown to the owner when the notes are close to (or over) the room they have, see lib/tldrLimit.ts. */
function SpaceWarning({ level, text }: { level: "warn" | "full"; text: string }) {
  return (
    <p className={`tldr__space tldr__space--${level}`} role={level === "full" ? "alert" : "status"}>
      {text}
    </p>
  );
}

function NoteEditor(props: { note: Note; onSave: (n: Note) => void; onCancel: () => void; saving: boolean; sizeWith: (n: Note) => number }) {
  const { note } = props;
  // Carry on from the unpublished draft if there is one.
  const [start] = useState(() => loadDrafts()[note.id] ?? { title: note.title, body: note.body, images: note.images ?? [], preview: false });
  const [title, setTitle] = useState(start.title);
  const [body, setBody] = useState(start.body);
  const [images, setImages] = useState<NoteImage[]>(start.images);
  const [uploading, setUploading] = useState(0);
  /** Stops the uploads in progress and the ones still waiting; a new one is made for the next batch. */
  const uploadStop = useRef<AbortController | null>(null);
  // Leaving the editor stops what's still uploading.
  useEffect(() => () => uploadStop.current?.abort(), []);
  const stopUploads = () => {
    uploadStop.current?.abort();
    uploadStop.current = null;
    setUploadError("Upload stopped.");
  };
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [preview, setPreview] = useState(start.preview);
  const changed = title !== note.title || body !== note.body || images.map((i) => i.id).join() !== (note.images ?? []).map((i) => i.id).join();

  // Save the draft on every change, so leaving the page or closing the tab never loses it.
  useEffect(() => {
    if (changed) saveDraft(note.id, { title, body, images, preview });
    else clearDraft(note.id);
  }, [note.id, changed, title, body, images, preview]);

  const cancel = () => {
    if (preview) return setPreview(false);
    if (changed && !window.confirm("Discard your unpublished changes?")) return;
    clearDraft(note.id);
    props.onCancel();
  };
  const [viewing, setViewing] = useState<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const closeViewer = useCallback(() => setViewing(null), []);

  /** Apply an edit to the textarea and keep the selection on the edited text. */
  const apply = (fn: (text: string, start: number, end: number) => Edit) => {
    const el = area.current;
    if (!el) return;
    const next = fn(el.value, el.selectionStart, el.selectionEnd);
    setBody(next.text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.start, next.end);
    });
  };
  const bold = () => apply((t, a, b) => wrapSelection(t, a, b, "**", "bold text"));
  const italic = () => apply((t, a, b) => wrapSelection(t, a, b, "*", "italic text"));
  const actions: Record<FormatId, () => void> = {
    bold,
    italic,
    bigger: () => apply((t, a, b) => wrapSelection(t, a, b, "++", "bigger text")),
    heading: () => apply((t, a, b) => prefixLines(t, a, b, "## ", HEADING_PREFIX)),
    subtext: () => apply((t, a, b) => prefixLines(t, a, b, "-# ", SUBTEXT_PREFIX)),
    center: () => apply(centerLines),
    lines: () => apply(surroundLines),
    dots: () => apply((t, a, b) => prefixLines(t, a, b, "- ", BULLET_PREFIX)),
    indent: () => apply((t, a, b) => indentLines(t, a, b)),
  };
  const linkImage = (img: NoteImage, i: number) => apply((t, a, b) => linkSelection(t, a, b, `img:${img.id}`, `image ${i + 1}`));

  const addFiles = async (files: File[]) => {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    if (!pics.length) return;
    const room = MAX_IMAGES - images.length;
    if (room <= 0) return setUploadError(`A note can have up to ${MAX_IMAGES} images.`);
    setUploadError(pics.length > room ? `Only the first ${room} image${room === 1 ? "" : "s"} were added (max ${MAX_IMAGES}).` : null);
    const batch = pics.slice(0, room);
    setUploading((n) => n + batch.length);
    // Batches added while others upload share one stop button.
    if (!uploadStop.current) uploadStop.current = new AbortController();
    const { signal } = uploadStop.current;
    for (const f of batch) {
      try {
        if (signal.aborted) continue; // stopped: skip what's left of this batch
        const img = await uploadImage(f, signal);
        if (!signal.aborted) setImages((cur) => [...cur, img]);
      } catch (e) {
        if (!signal.aborted) setUploadError(e instanceof Error ? e.message : "Upload failed");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (files.length) {
      e.preventDefault();
      void addFiles(files);
    }
  };
  const onDrop = (e: DragEvent<HTMLElement>) => {
    const files = [...e.dataTransfer.files];
    if (files.some((f) => f.type.startsWith("image/"))) {
      e.preventDefault();
      void addFiles(files);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    const el = e.currentTarget;
    const lineStart = body.lastIndexOf("\n", el.selectionStart - 1) + 1;
    const lineEndIdx = body.indexOf("\n", el.selectionStart);
    const fullLine = body.slice(lineStart, lineEndIdx < 0 ? body.length : lineEndIdx);
    if (mod && e.key.toLowerCase() === "b") {
      e.preventDefault();
      bold();
    } else if (mod && e.key.toLowerCase() === "i") {
      e.preventDefault();
      italic();
    } else if (e.key === "Tab" && (BULLET_PREFIX.test(uncentered(fullLine)) || body.slice(el.selectionStart, el.selectionEnd).includes("\n"))) {
      // Tab / Shift+Tab nests or un-nests dot lines.
      e.preventDefault();
      apply((t, a, b) => indentLines(t, a, b, e.shiftKey));
    } else if (e.key === "Enter" && !e.shiftKey && !mod) {
      // Continue a dot list (at the same depth) on Enter; Enter on an empty dot steps out a level, then ends the list.
      const line = body.slice(lineStart, el.selectionStart);
      const m = /^(\s*)((?:::\s+)?[-*•]\s+)/.exec(line);
      if (!m || el.selectionStart !== el.selectionEnd) return;
      e.preventDefault();
      if (line.trim() === m[2].trim()) {
        if (m[1].length) apply((t, a, b) => indentLines(t, a, b, true));
        else apply((t, a) => ({ text: t.slice(0, lineStart) + t.slice(a), start: lineStart, end: lineStart }));
      } else {
        apply((t, a, b) => {
          const ins = "\n" + m[1] + m[2];
          return { text: t.slice(0, a) + ins + t.slice(b), start: a + ins.length, end: a + ins.length };
        });
      }
    }
  };

  const linked = new Set(imageLinks(body));
  const space = tldrSpaceWarning(props.sizeWith({ ...note, title: title.trim(), body, images: images.length ? images : undefined }));
  const openLinked = (id: string) => {
    const i = images.findIndex((x) => x.id === id);
    if (i >= 0) setViewing(i);
  };

  return (
    <form
      className="card tldr__note tldr__note--edit"
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={onDrop}
      onSubmit={(e) => {
        e.preventDefault();
        // First press shows the preview, the second one publishes.
        if (!preview) return setPreview(true);
        const now = new Date().toISOString();
        // A new note has no dates yet. An older note without a publish date keeps its last known date as one.
        const publishedAt = props.note.publishedAt ?? (props.note.updatedAt || now);
        props.onSave({ ...props.note, title: title.trim(), body, publishedAt, updatedAt: now, images: images.length ? images : undefined });
      }}
    >
      <input
        className="tldr__titleinput"
        autoFocus
        value={title}
        maxLength={120}
        placeholder="Title"
        onChange={(e) => setTitle(e.target.value)}
        // Enter in the title must never publish by accident.
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        aria-label="Title"
      />
      <div className="minitabs fmtbar__mode" role="tablist">
        <button type="button" role="tab" aria-selected={!preview} onClick={() => setPreview(false)}>
          Write
        </button>
        <button type="button" role="tab" aria-selected={preview} onClick={() => setPreview(true)}>
          Preview
        </button>
      </div>
      <div className="editor">
        <div className="fmtbar" role="toolbar" aria-label="Format selected text" aria-orientation="vertical">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="fmtbtn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={actions[f.id]}
              title={f.title}
              disabled={preview}
            >
              <span className="fmtbtn__icon" aria-hidden="true">
                {f.icon}
              </span>
              {f.label}
            </button>
          ))}
          <span className="fmtbar__sep" />
          <button
            type="button"
            className="fmtbtn"
            onClick={() => fileInput.current?.click()}
            disabled={images.length >= MAX_IMAGES}
            title="Add images (you can also paste or drop them into the text box)"
          >
            <span className="fmtbtn__icon" aria-hidden="true">
              {Icon.image}
            </span>
            Images
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            hidden
            onChange={(e) => {
              void addFiles([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </div>
        {preview && (
          <div className="tldr__body tldr__preview">{body.trim() ? renderMarkdown(body, { onImage: openLinked }) : <p className="muted">Nothing to preview.</p>}</div>
        )}
        {/* Only hidden in the preview, so it keeps the size it was dragged to. */}
        <textarea
          ref={area}
          hidden={preview}
          className="notepad notepad--editor"
          value={body}
          maxLength={20_000}
          placeholder={"Write your notes, select text, then use the buttons on the side to format it.\n\n- Dots make a list\n  - two spaces (or Tab) nest a dot under the one above\n\n# Big heading\n-# small subtext\n:: centered text\n--- horizontal line (alone on its line)"}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={onKey}
          onPaste={onPaste}
          aria-label="Note"
        />
      </div>

      {(images.length > 0 || uploading > 0) && (
        <div className="tldr__images">
          <p className="small muted">Images · select text, then press “Link” on an image to link that text to it.</p>
          <Thumbs
            images={images}
            onOpen={setViewing}
            tools={(img, i) => (
              <div className="thumb__tools">
                <button
                  type="button"
                  className={`thumb__tool ${linked.has(img.id) ? "is-on" : ""}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => linkImage(img, i)}
                  disabled={preview}
                  title={linked.has(img.id) ? "Linked in the text. Click to link the selected text too" : "Link the selected text to this image"}
                >
                  {Icon.link} Link
                </button>
                <button
                  type="button"
                  className="thumb__tool thumb__tool--danger"
                  onClick={() => setImages((cur) => cur.filter((x) => x.id !== img.id))}
                  aria-label={`Remove image ${i + 1}`}
                  title="Remove image"
                >
                  <CloseIcon />
                </button>
              </div>
            )}
          />
          {uploading > 0 && (
            <p className="small muted tldr__uploading">
              Uploading {uploading} image{uploading === 1 ? "" : "s"}…
              <button type="button" className="btn btn--ghost tldr__stop" onClick={stopUploads}>
                Stop
              </button>
            </p>
          )}
        </div>
      )}
      {uploadError && <p className="roster__error small">{uploadError}</p>}
      {space && <SpaceWarning {...space} />}

      <div className="addform__buttons">
        <button
          className="btn"
          type="submit"
          // A double click on Preview must not go straight through to Publish.
          onClick={(e) => e.detail > 1 && e.preventDefault()}
          disabled={props.saving || uploading > 0 || (!title.trim() && !body.trim() && !images.length) || (preview && space?.level === "full")}
        >
          {props.saving ? "Publishing…" : preview ? "Publish" : "Preview"}
        </button>
        <button className="btn btn--ghost" type="button" onClick={cancel} disabled={props.saving}>
          {preview ? "Back to writing" : "Cancel"}
        </button>
        {changed && <span className="small muted tldr__saved">Draft saved on this device</span>}
      </div>
      {viewing !== null && images[viewing] && <Lightbox images={images} index={viewing} onIndex={setViewing} onClose={closeViewer} />}
    </form>
  );
}

/* ---------- Note ---------- */

/** Copies a link that opens the TL;DR page at this note. */
function ShareButton({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const share = async () => {
    const url = `${window.location.origin}/news/tldr?note=${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("Copy this link:", url); // Clipboard blocked: show the link instead.
    }
  };
  return (
    <button className="notetool notetool--label" onClick={() => void share()} title="Copy a link to this note">
      {Icon.share}
      <span aria-live="polite">{copied ? "Copied ✓" : "Share"}</span>
    </button>
  );
}

/** "Published Dec 4, 2026 · Edited Dec 19, 2026"; the second part only once the note has been edited. */
export function NoteDates({ note }: { note: Pick<Note, "publishedAt" | "updatedAt"> }) {
  const published = note.publishedAt ?? note.updatedAt;
  if (!published) return null;
  const date = (iso: string) => <time dateTime={iso}>{dateFmt.format(new Date(iso))}</time>;
  return (
    <p className="muted small">
      Published {date(published)}
      {note.updatedAt && note.updatedAt !== published && <> · Edited {date(note.updatedAt)}</>}
    </p>
  );
}

function NoteCard(props: {
  note: Note;
  canEdit: boolean;
  /** Opened from a share link to this note: scroll to it and highlight it. */
  linked: boolean;
  first: boolean;
  last: boolean;
  saving: boolean;
  onEdit: () => void;
  onMove: (d: number) => void;
  onDelete: () => void;
}) {
  const { note: n } = props;
  const images = n.images ?? [];
  const [viewing, setViewing] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const closeViewer = useCallback(() => setViewing(null), []);
  const openLinked = (id: string) => {
    const i = images.findIndex((x) => x.id === id);
    if (i >= 0) setViewing(i);
  };

  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (props.linked) card.current?.scrollIntoView({ block: "start" });
  }, [props.linked]);

  // The delete button asks once inline; the question goes away after a few seconds.
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(t);
  }, [confirm]);

  return (
    <article ref={card} className={`card tldr__note ${props.linked ? "is-linked" : ""}`}>
      <header className="tldr__head">
        <div className="tldr__headtext">
          {n.title && <h2 className="tldr__title">{n.title}</h2>}
          <NoteDates note={n} />
        </div>
        <div className="notetools" role="group" aria-label="Note actions">
          <ShareButton id={n.id} />
          {props.canEdit && (
            <>
              <button className="notetool notetool--label" onClick={props.onEdit} title="Edit note">
                {Icon.edit}
                Edit
              </button>
              <button className="notetool" onClick={() => props.onMove(-1)} disabled={props.first || props.saving} title="Move up" aria-label="Move up">
                {Icon.up}
              </button>
              <button className="notetool" onClick={() => props.onMove(1)} disabled={props.last || props.saving} title="Move down" aria-label="Move down">
                {Icon.down}
              </button>
              <button
                className={`notetool notetool--danger ${confirm ? "is-confirm" : ""}`}
                onClick={() => (confirm ? props.onDelete() : setConfirm(true))}
                disabled={props.saving}
                title={confirm ? "Click again to delete" : "Delete note"}
                aria-label={confirm ? "Confirm delete" : "Delete note"}
              >
                {Icon.trash}
                {confirm && "Delete?"}
              </button>
            </>
          )}
        </div>
      </header>
      {n.body && <div className="tldr__body">{renderMarkdown(n.body, { onImage: openLinked })}</div>}
      {images.length > 0 && <Thumbs images={images} onOpen={setViewing} />}
      {viewing !== null && images[viewing] && <Lightbox images={images} index={viewing} onIndex={setViewing} onClose={closeViewer} />}
    </article>
  );
}

const newNote = (id: string): Note => ({ id, title: "", body: "", updatedAt: "" });

const noteName = (n: Note) => n.title.trim() || "Untitled note";

/** Which way the notes move on a switch: to an older note ("prev") they come in from the left, to a newer one from the right. */
type Slide = "prev" | "next" | null;

/** Which note is shown, and its neighbours. Notes are newest first, so "previous" is the older one (next in the list). */
export function noteSlots<T extends { id: string }>(notes: T[], currentId: string | null) {
  const found = notes.findIndex((n) => n.id === currentId);
  const i = found < 0 ? 0 : found;
  return { current: notes[i] as T | undefined, prev: notes[i + 1] as T | undefined, next: notes[i - 1] as T | undefined, index: i };
}

/**
 * ← [previous] [current] [next] →: switches between notes, one note shown at a time.
 * All pills sit on one strip (oldest on the left) and the strip slides, so on a switch the pills glide over one place
 * and the new current one takes the middle and the glow. Only three pills fit in the window (one on phones).
 */
function NoteSwitcher({ notes, index, onPick }: { notes: Note[]; index: number; onPick: (id: string) => void }) {
  const prev = notes[index + 1];
  const next = notes[index - 1];
  const strip = [...notes].reverse();
  const at = notes.length - 1 - index; // the current note's place on the strip
  const arrow = (to: Note | undefined, label: string, d: string) => (
    <button type="button" className="noteswitch__arrow" onClick={() => to && onPick(to.id)} disabled={!to} aria-label={label} title={label}>
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
        <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
  const empty = <span className="noteswitch__pill noteswitch__pill--empty" aria-hidden="true" />;
  return (
    <nav className="noteswitch" aria-label="Switch notes">
      {arrow(prev, "Previous note", "M12.5 4.5 7 10l5.5 5.5")}
      <div className="noteswitch__view">
        <div className="noteswitch__track" style={{ "--at": at } as CSSProperties}>
          {empty}
          {strip.map((x, k) => {
            const off = k - at;
            const current = off === 0;
            const shown = Math.abs(off) <= 1;
            return (
              <button
                key={x.id}
                type="button"
                className={`noteswitch__pill ${current ? "noteswitch__pill--current" : ""}`}
                aria-current={current || undefined}
                // Pills slid out of the window can't be reached by keyboard or screen readers.
                aria-hidden={shown ? undefined : true}
                tabIndex={shown && !current ? undefined : -1}
                onClick={() => !current && onPick(x.id)}
                title={current ? noteName(x) : `${off < 0 ? "Previous" : "Next"} note: ${noteName(x)}`}
              >
                {noteName(x)}
              </button>
            );
          })}
          {empty}
        </div>
      </div>
      {arrow(next, "Next note", "M7.5 4.5 13 10l-5.5 5.5")}
    </nav>
  );
}

/** Past the middle of what can be scrolled, on a page long enough to scroll at all. */
export function pastHalfway(scrollY: number, scrollHeight: number, viewHeight: number) {
  const room = scrollHeight - viewHeight;
  return room > 0 && scrollY > room / 2;
}

/** Floating "back to top" button, shown once the page is scrolled more than halfway down. */
function ToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const check = () => setShow(pastHalfway(window.scrollY, document.documentElement.scrollHeight, window.innerHeight));
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return (
    // Zero-height rail that sticks to the bottom of the window, so the button rides along beside the note column.
    <div className="totop-rail">
      <button
        type="button"
        className={`totop ${show ? "is-shown" : ""}`}
        aria-label="Back to top"
        title="Back to top"
        tabIndex={show ? 0 : -1}
        aria-hidden={!show}
        onClick={() => window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" })}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>
    </div>
  );
}

/** TL;DR notes. Shown as a tab on the News page (`embedded`), so it has no page heading of its own there. */
export function Tldr({ embedded = false }: { embedded?: boolean }) {
  const { status } = useAuth();
  const [data, setData] = useState<TldrResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Note | null>(null);
  const [saving, setSaving] = useState(false);
  const [linkedId] = useState(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("note")));
  const [currentId, setCurrentId] = useState<string | null>(linkedId);
  const [slide, setSlide] = useState<Slide>(null);
  /** Show another note; the address follows, so a reload or a copied link opens the same note. */
  const pick = (id: string) => {
    setCurrentId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("note", id);
    window.history.replaceState(window.history.state, "", url);
  };

  // Reload when sign-in settles so the owner gets edit controls.
  useEffect(() => {
    if (status === "loading") return;
    api<TldrResponse>("/api/tldr")
      .then((d) => {
        setData(d);
        if (!d.canEdit) return;
        // Reopen what was being written when the page was left.
        const open = draftsToOpen(loadDrafts(), d.notes.map((n) => n.id));
        if (open.unpublished) setDraft((cur) => cur ?? newNote(open.unpublished!));
        if (open.editing) setEditing((cur) => cur ?? open.editing!);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load notes"));
  }, [status]);

  /** `finished` is the note being published or deleted: its draft is dropped and its editor closed. Other open editors stay. */
  const save = async (notes: Note[], finished?: string) => {
    setSaving(true);
    try {
      setData(await api<TldrResponse>("/api/tldr", { method: "PUT", body: JSON.stringify({ notes }) }));
      if (finished) {
        clearDraft(finished);
        setEditing((cur) => (cur === finished ? null : cur));
        setDraft((cur) => (cur?.id === finished ? null : cur));
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  const notes = data?.notes ?? [];
  const canEdit = !!data?.canEdit;
  // Size of the save if this note were published now (new notes go first, edited ones keep their place).
  const sizeWith = (n: Note) => tldrBytes(notes.some((x) => x.id === n.id) ? notes.map((x) => (x.id === n.id ? n : x)) : [n, ...notes]);
  const space = canEdit && !draft && !editing ? tldrSpaceWarning(tldrBytes(notes)) : null;
  // An editor reopened from a draft brings its note into view.
  const slots = noteSlots(notes, editing ?? currentId);
  const { current: n, index: i } = slots; // the note shown and its place in the list
  /** Switch with the slide animation; older notes sit further down the list. */
  const go = (id: string) => {
    const to = notes.findIndex((x) => x.id === id);
    setSlide(to > i ? "prev" : to < i ? "next" : null);
    pick(id);
  };
  const move = (i: number, d: number) => {
    const next = [...notes];
    const [n] = next.splice(i, 1);
    next.splice(i + d, 0, n);
    void save(next);
  };

  const Wrap = embedded ? "div" : "section";
  return (
    <Wrap className={embedded ? "tldr__page" : "page page--narrow page--tldr"}>
      {embedded ? (
        <p className="muted news__lead">Short notes of the latest news by Bozy.</p>
      ) : (
        <header className="page__head">
          <h1>TL;DR</h1>
          <p className="muted">Short notes of the latest news by Bozy.</p>
        </header>
      )}

      {error && <p className="roster__error">{error}</p>}
      {!data && !error && <p className="empty">Loading…</p>}
      {data && notes.length === 0 && !draft && <p className="empty">Nothing here yet.</p>}

      {space && <SpaceWarning {...space} />}
      {canEdit && !draft && (
        <button className="addbtn" onClick={() => setDraft(newNote(uid()))}>
          + Add note
        </button>
      )}
      {draft && (
        <NoteEditor
          note={draft}
          saving={saving}
          sizeWith={sizeWith}
          onCancel={() => setDraft(null)}
          onSave={(n) => {
            pick(n.id);
            void save([n, ...notes], n.id);
          }}
        />
      )}

      {n && notes.length > 1 && <NoteSwitcher notes={notes} index={i} onPick={go} />}

      {/* Keyed by the note, so each switch plays the slide-in again. */}
      <div className={`tldr ${slide ? `is-slide-${slide}` : ""}`} key={n?.id}>
        {n &&
          (editing === n.id ? (
            <NoteEditor key={n.id} note={n} saving={saving} sizeWith={sizeWith} onCancel={() => setEditing(null)} onSave={(next) => void save(notes.map((x) => (x.id === n.id ? next : x)), n.id)} />
          ) : (
            <NoteCard
              key={n.id}
              note={n}
              canEdit={canEdit}
              // Only on arrival from a shared link, not when switching back to that note later.
              linked={n.id === linkedId && !slide}
              first={i === 0}
              last={i === notes.length - 1}
              saving={saving}
              onEdit={() => setEditing(n.id)}
              onMove={(d) => move(i, d)}
              onDelete={() => {
                // Carry on with the older note, or the newer one if this was the oldest.
                const after = slots.prev ?? slots.next;
                if (after) pick(after.id);
                void save(notes.filter((x) => x.id !== n.id), n.id);
              }}
            />
          ))}
      </div>
      <ToTop />
    </Wrap>
  );
}
