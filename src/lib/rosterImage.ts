/** Draws the shared roster as it looks in a Discord message: plain lines with class icons on a dark background. */
import type { RosterLine } from "./rosterText";
import { fit, loadIcons } from "./shareImage";

const SCALE = 2;
const PAD = 16;
const LINE = 24;
const GAP = 14;
const ICON = 22;
const MIN_W = 260;
const MAX_W = 640;
const FONT = '500 16px "Inter", system-ui, -apple-system, "Segoe UI", Roboto, "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

export async function drawRoster(lines: RosterLine[]): Promise<HTMLCanvasElement | null> {
  const [icons] = await Promise.all([loadIcons(lines.map((l) => l.className)), document.fonts?.ready]);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.font = FONT;
  const indent = (l: RosterLine) => (l.className ? ICON + 5 : 0);
  const width = Math.min(MAX_W, Math.max(MIN_W, ...lines.map((l) => indent(l) + l.parts.reduce((w, p) => w + ctx.measureText(p.text).width, 0) + PAD * 2)));
  const blank = (l: RosterLine) => !l.parts.some((p) => p.text.trim());
  canvas.width = Math.ceil(width * SCALE);
  canvas.height = (lines.reduce((h, l) => h + (blank(l) ? GAP : LINE), 0) + PAD * 2) * SCALE;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#1a1a1e";
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.font = FONT;
  ctx.textBaseline = "middle";
  let y = PAD;
  for (const l of lines) {
    const h = blank(l) ? GAP : LINE;
    const icon = l.className ? icons.get(l.className) : undefined;
    if (icon) {
      const k = ICON / Math.max(icon.naturalWidth, icon.naturalHeight);
      const [w, ih] = [icon.naturalWidth * k, icon.naturalHeight * k];
      ctx.drawImage(icon, PAD + (ICON - w) / 2, y + (h - ih) / 2, w, ih);
    }
    let x = PAD + indent(l);
    for (const p of l.parts) {
      const room = width - PAD - x;
      if (room <= 0) break;
      const s = fit(ctx, p.text, room + 1);
      ctx.fillStyle = p.url ? "#4e9bf5" : "#e3e4e8";
      ctx.fillText(s, x, y + h / 2 + 1);
      x += ctx.measureText(s).width;
    }
    y += h;
  }
  return canvas;
}
