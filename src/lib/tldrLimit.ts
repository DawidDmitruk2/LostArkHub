/**
 * Room for all TL;DR notes together. Every save sends all notes at once (images are stored separately and don't count),
 * and the Worker turns away a save bigger than this. The editor warns from WARN_AT on, so the owner sees it coming.
 */
export const MAX_TLDR_BYTES = 512 * 1024;
export const TLDR_WARN_AT = 0.85;

/** Size in bytes of the save request for these notes: the same body the editor PUTs to /api/tldr. */
export const tldrBytes = (notes: unknown[]): number => new TextEncoder().encode(JSON.stringify({ notes })).length;

/** Images are stored one by one, outside the notes. GIFs can't be shrunk before upload (that would stop the animation), so they get more room. */
export const MAX_IMAGE_BYTES = 1_500_000;
export const MAX_GIF_BYTES = 8_000_000;
export const maxImageBytes = (type: string) => (type === "image/gif" ? MAX_GIF_BYTES : MAX_IMAGE_BYTES);
export const imageLimitText = (type: string) => `max ${maxImageBytes(type) / 1_000_000} MB${type === "image/gif" ? " for a GIF" : ""}`;

const kb = (bytes: number) => Math.ceil(bytes / 1024);

/** The warning to show for notes of this size, or null while there's plenty of room. */
export function tldrSpaceWarning(bytes: number): { level: "warn" | "full"; text: string } | null {
  const used = bytes / MAX_TLDR_BYTES;
  if (used < TLDR_WARN_AT) return null;
  const of = `${kb(bytes)} of ${kb(MAX_TLDR_BYTES)} KB`;
  if (used > 1)
    return { level: "full", text: `Too much text to publish (${of}). Shorten this note or delete old notes to free ${kb(bytes - MAX_TLDR_BYTES)} KB.` };
  return { level: "warn", text: `TL;DR notes are ${Math.floor(used * 100)}% full (${of}). Delete old notes to make room.` };
}
