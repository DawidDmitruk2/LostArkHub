/**
 * Translate Korean text inside an image: the server finds and translates the text (Google Vision + Translate),
 * then this paints each English translation over the Korean, on a patch of the surrounding background colour.
 */

export interface TranslatedBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  lines: number;
  text: string;
}

export interface TranslateResult {
  blob: Blob;
  /** Number of text areas translated. */
  translated: number;
  /** Why nothing was translated, when it failed. */
  note?: string;
}

type RGB = [number, number, number];

const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const luminance = ([r, g, b]: RGB) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const css = ([r, g, b]: RGB) => `rgb(${r} ${g} ${b})`;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

/** Background = median colour of a thin ring just outside the box; text = the inside pixel furthest from it. */
function sampleColours(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): { bg: RGB; fg: RGB } {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const x0 = Math.max(0, x - 3);
  const y0 = Math.max(0, y - 3);
  const x1 = Math.min(W, x + w + 3);
  const y1 = Math.min(H, y + h + 3);
  const data = ctx.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  const rw = data.width;
  const at = (px: number, py: number): RGB => {
    const i = (py * rw + px) * 4;
    return [data.data[i], data.data[i + 1], data.data[i + 2]];
  };
  const ring: RGB[] = [];
  for (let px = 0; px < data.width; px += 2) {
    ring.push(at(px, 0), at(px, data.height - 1));
  }
  for (let py = 0; py < data.height; py += 2) {
    ring.push(at(0, py), at(data.width - 1, py));
  }
  const bg: RGB = [median(ring.map((c) => c[0])), median(ring.map((c) => c[1])), median(ring.map((c) => c[2]))];

  let fg: RGB = luminance(bg) > 0.55 ? [20, 20, 20] : [245, 245, 245];
  let best = 0;
  const step = Math.max(1, Math.floor(Math.min(data.width, data.height) / 24));
  for (let py = 3; py < data.height - 3; py += step) {
    for (let px = 3; px < data.width - 3; px += step) {
      const c = at(px, py);
      const d = dist(c, bg);
      if (d > best) {
        best = d;
        fg = c;
      }
    }
  }
  // Faint text (or a failed sample) would be unreadable: fall back to plain black/white.
  if (best < 90) fg = luminance(bg) > 0.55 ? [20, 20, 20] : [245, 245, 245];
  return { bg, fg };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const FONT = (size: number) => `600 ${size}px Inter, "Segoe UI", Arial, sans-serif`;

/** Paint translated blocks onto a canvas holding the image. */
export function paintBlocks(ctx: CanvasRenderingContext2D, blocks: TranslatedBlock[]) {
  // Sample every box first so painting one doesn't change the colours read for its neighbours.
  const colours = blocks.map((b) => sampleColours(ctx, b.x, b.y, b.w, b.h));
  blocks.forEach((b, i) => {
    const { bg, fg } = colours[i];
    const pad = Math.max(2, Math.round(Math.min(b.h / b.lines, 40) * 0.12));
    ctx.fillStyle = css(bg);
    ctx.fillRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);

    // Biggest font (up to the original line height) whose wrapped text fits the box.
    const maxSize = Math.max(8, Math.round((b.h / b.lines) * 0.9));
    const width = Math.max(b.w, 20);
    let size = maxSize;
    let lines: string[] = [];
    for (; size >= 8; size--) {
      ctx.font = FONT(size);
      lines = wrap(ctx, b.text, width);
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (lines.length * size * 1.15 <= b.h + pad * 2 && widest <= width + pad * 2) break;
    }
    size = Math.max(8, size);
    ctx.font = FONT(size);
    const lineH = size * 1.15;
    const total = lines.length * lineH;
    // Text that still doesn't fit gets a backing that grows downward with it.
    if (total > b.h + pad * 2) ctx.fillRect(b.x - pad, b.y - pad, b.w + pad * 2, total + pad * 2);
    ctx.fillStyle = css(fg);
    ctx.textBaseline = "middle";
    const top = b.y + Math.max(0, (b.h - total) / 2);
    lines.forEach((l, n) => ctx.fillText(l, b.x, top + lineH * n + lineH / 2, width + pad * 2));
  });
}

/** Translate the Korean text in an image. Returns the original blob when there's nothing to translate or it fails. */
export async function translateImage(blob: Blob): Promise<TranslateResult> {
  if (blob.type === "image/gif" || typeof createImageBitmap === "undefined") return { blob, translated: 0, note: "Animated images aren't translated." };
  const res = await fetch("/api/tldr/translate", { method: "POST", credentials: "same-origin", headers: { "content-type": blob.type }, body: blob });
  const out = (await res.json().catch(() => null)) as { blocks?: TranslatedBlock[]; error?: string } | null;
  if (!res.ok || !out?.blocks) return { blob, translated: 0, note: out?.error ?? `Translation failed (${res.status})` };
  if (out.blocks.length === 0) return { blob, translated: 0 };

  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { blob, translated: 0, note: "This browser can't edit images." };
  ctx.drawImage(bmp, 0, 0);
  paintBlocks(ctx, out.blocks);
  let painted: Blob | null = null;
  for (const q of [0.88, 0.75, 0.6]) {
    painted = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", q));
    if (painted && painted.size <= 1_500_000) break;
  }
  return painted ? { blob: painted, translated: out.blocks.length } : { blob, translated: 0, note: "Couldn't save the translated image." };
}
