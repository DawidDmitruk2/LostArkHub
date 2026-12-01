/**
 * POST /api/tldr/translate  (admins) body: raw image, content-type image/*.
 * Finds Korean text in the image with Google Cloud Vision and translates it to English with Google Translate.
 * Returns the text boxes; the browser paints the English text over the image before uploading it.
 *
 * Needs GOOGLE_TRANSLATE_KEY: a Google Cloud API key with the Cloud Vision API and Cloud Translation API enabled
 * (set it with `wrangler secret put GOOGLE_TRANSLATE_KEY`). Without it the endpoint answers 503 and images upload as-is.
 */
import { configured, getSession, isAdmin, json, sameOrigin, type Env } from "./api";

export interface TranslatedBlock {
  /** Box in image pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Number of text lines in the original, to size the English text. */
  lines: number;
  text: string;
}

const MAX_BYTES = 1_500_000;
const TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힣]/;

interface Vertex {
  x?: number;
  y?: number;
}
interface Symbol {
  text?: string;
  property?: { detectedBreak?: { type?: string } };
}
interface Paragraph {
  boundingBox?: { vertices?: Vertex[] };
  words?: { symbols?: Symbol[] }[];
}
interface VisionResponse {
  responses?: { fullTextAnnotation?: { pages?: { blocks?: { paragraphs?: Paragraph[] }[] }[] }; error?: { message?: string } }[];
  error?: { message?: string };
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Paragraph text plus how many lines it spans, rebuilt from Vision's symbols and break markers. */
export function paragraphText(p: Paragraph): { text: string; lines: number } {
  let text = "";
  let lines = 1;
  let lineBreakPending = false;
  for (const w of p.words ?? []) {
    for (const s of w.symbols ?? []) {
      // A line break only counts once more text follows it.
      if (lineBreakPending) lines++;
      lineBreakPending = false;
      text += s.text ?? "";
      const br = s.property?.detectedBreak?.type;
      if (br === "SPACE" || br === "SURE_SPACE") text += " ";
      else if (br === "EOL_SURE_SPACE" || br === "LINE_BREAK") {
        text += " ";
        lineBreakPending = true;
      } else if (br === "HYPHEN") lineBreakPending = true;
    }
  }
  return { text: text.trim(), lines };
}

/** Korean paragraphs with their bounding boxes. */
export function koreanParagraphs(vision: VisionResponse): (Omit<TranslatedBlock, "text"> & { source: string })[] {
  const out: (Omit<TranslatedBlock, "text"> & { source: string })[] = [];
  for (const page of vision.responses?.[0]?.fullTextAnnotation?.pages ?? []) {
    for (const block of page.blocks ?? []) {
      for (const p of block.paragraphs ?? []) {
        const { text, lines } = paragraphText(p);
        if (!HANGUL.test(text)) continue;
        const v = p.boundingBox?.vertices ?? [];
        const xs = v.map((q) => q.x ?? 0);
        const ys = v.map((q) => q.y ?? 0);
        if (!xs.length) continue;
        const x = Math.min(...xs);
        const y = Math.min(...ys);
        out.push({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, lines, source: text });
      }
    }
  }
  return out;
}

export async function handleTranslateImage(req: Request, env: Env, f: typeof fetch = fetch): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, { allow: "POST" });
  if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  const s = await getSession(req, env);
  if (!isAdmin(env, s?.session.user)) return json({ error: "Only the site owner can translate images" }, 403);
  if (!env.GOOGLE_TRANSLATE_KEY) return json({ error: "Image translation isn't set up (GOOGLE_TRANSLATE_KEY is missing)", unconfigured: true }, 503);

  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!TYPES.has(type)) return json({ error: "Use a PNG, JPEG, WebP or GIF image" }, 415);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES) return json({ error: "Image is empty or too large" }, 413);

  const key = encodeURIComponent(env.GOOGLE_TRANSLATE_KEY);
  const visionRes = await f(`https://vision.googleapis.com/v1/images:annotate?key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      requests: [{ image: { content: toBase64(bytes) }, features: [{ type: "DOCUMENT_TEXT_DETECTION" }], imageContext: { languageHints: ["ko", "en"] } }],
    }),
  });
  const vision = (await visionRes.json().catch(() => ({}))) as VisionResponse;
  const visionError = vision.error?.message ?? vision.responses?.[0]?.error?.message;
  if (!visionRes.ok || visionError) return json({ error: `Google Vision: ${visionError ?? visionRes.status}` }, 502);

  const found = koreanParagraphs(vision);
  if (found.length === 0) return json({ blocks: [] });

  const trRes = await f(`https://translation.googleapis.com/language/translate/v2?key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ q: found.map((b) => b.source), source: "ko", target: "en", format: "text" }),
  });
  const tr = (await trRes.json().catch(() => ({}))) as { data?: { translations?: { translatedText?: string }[] }; error?: { message?: string } };
  if (!trRes.ok || !tr.data?.translations) return json({ error: `Google Translate: ${tr.error?.message ?? trRes.status}` }, 502);

  const blocks: TranslatedBlock[] = found.map(({ source: _, ...b }, i) => ({ ...b, text: tr.data!.translations![i]?.translatedText ?? "" }));
  return json({ blocks: blocks.filter((b) => b.text) });
}
