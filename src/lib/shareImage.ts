/**
 * Draws raid groups as a picture to paste or download: a small version of the group cards from the site. Up to four
 * groups fit in one row; more go in rows below, so the picture gets taller.
 */
import { classIcon } from "../data/classes";
import { raidById } from "../data/plannerRaids";

export interface ImageMember {
  name: string;
  className?: string;
  ilvl?: number;
  role?: "dps" | "support";
}

export interface ImageGroup {
  raidId: string;
  mode: number;
  size: 4 | 8;
  title: string;
  when: string;
  slots: (ImageMember | null)[];
}

const IMAGE_W = 1200;
const ONE_ROW_H = 675;
const TOP = 78;
const M = 36;
const GAP = 16;

/** Cards per row, and the picture's height, for `n` groups. */
export function imageLayout(n: number): { cols: number; rows: number; cardH: number; height: number } {
  const cols = n <= 4 ? n : n <= 6 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const cardH = ONE_ROW_H - TOP - M + 6;
  return { cols, rows, cardH, height: TOP + rows * cardH + (rows - 1) * GAP + M - 6 };
}

const C = {
  bg: "#07080d",
  card: "#11141d",
  slot: "#0b0d14",
  border: "rgba(255,255,255,0.09)",
  text: "#e9ebf2",
  muted: "#8b93a8",
  gold: "#e0b75a",
  gold2: "#f3d58f",
  support: "#4ade80",
  dps: "#f87171",
};
const FONT = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SUPPORT_CLASSES = new Set(["Paladin", "Valkyrie", "Bard", "Artist"]);
const isSupport = (m: ImageMember) => (m.role ? m.role === "support" : !!m.className && SUPPORT_CLASSES.has(m.className));

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Text cut with "…" to fit `max` pixels. */
export function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, o: { size: number; weight?: number; color: string; max?: number; align?: CanvasTextAlign }) {
  ctx.font = `${o.weight ?? 500} ${o.size}px ${FONT}`;
  ctx.fillStyle = o.color;
  ctx.textAlign = o.align ?? "left";
  ctx.textBaseline = "middle";
  ctx.fillText(o.max ? fit(ctx, s, o.max) : s, x, y);
}

function raidLine(g: ImageGroup): string {
  const raid = raidById(g.raidId);
  const mode = raid?.modes[g.mode];
  return [raid?.name, mode?.label, mode?.ilvl].filter(Boolean).join(" · ");
}

/** Class icons (white) by class name; one that can't be loaded is left out. */
type Icons = Map<string, HTMLImageElement>;
export async function loadIcons(classNames: (string | undefined)[]): Promise<Icons> {
  const names = new Set(classNames.filter((c): c is string => !!c));
  const icons: Icons = new Map();
  await Promise.all(
    [...names].map(async (name) => {
      const src = classIcon(name);
      if (!src) return;
      const img = new Image();
      img.src = src;
      await img.decode().then(() => icons.set(name, img), () => undefined);
    }),
  );
  return icons;
}

/** One player row (or an open spot). */
function slot(ctx: CanvasRenderingContext2D, icons: Icons, m: ImageMember | null, x: number, y: number, w: number, h: number) {
  rr(ctx, x, y, w, h, 9);
  if (!m) {
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, "Open spot", x + w / 2, y + h / 2, { size: Math.round(h * 0.33), color: "rgba(139,147,168,0.7)", align: "center" });
    return;
  }
  const sup = isSupport(m);
  ctx.fillStyle = C.slot;
  ctx.fill();
  ctx.strokeStyle = sup ? "rgba(95,208,138,0.45)" : C.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const pad = Math.round(h * 0.28);
  const icon = m.className ? icons.get(m.className) : undefined;
  const size = Math.round(h * 0.56);
  if (icon) {
    const k = size / Math.max(icon.naturalWidth, icon.naturalHeight);
    const [iw, ih] = [icon.naturalWidth * k, icon.naturalHeight * k];
    ctx.drawImage(icon, x + pad * 0.8 + (size - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  const tx = x + pad * 1.6 + size;
  const flex = !!m.className && SUPPORT_CLASSES.has(m.className);
  const pillW = flex ? Math.round(h * 1.45) : 0;
  const maxText = w - (tx - x) - pad - (pillW ? pillW + 8 : 0);
  text(ctx, m.name, tx, y + h * 0.36, { size: Math.round(h * 0.34), weight: 700, color: C.text, max: maxText });
  const sub = [m.className, m.ilvl].filter(Boolean).join(" · ") || "Class unknown";
  text(ctx, sub, tx, y + h * 0.72, { size: Math.round(h * 0.26), color: C.muted, max: maxText });
  if (flex) {
    const ph = Math.round(h * 0.42);
    const px = x + w - pad - pillW;
    const py = y + (h - ph) / 2;
    rr(ctx, px, py, pillW, ph, ph / 2);
    ctx.strokeStyle = sup ? C.support : C.dps;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, sup ? "Support" : "DPS", px + pillW / 2, py + ph / 2 + 1, { size: Math.round(ph * 0.52), weight: 700, color: sup ? C.support : C.dps, align: "center" });
  }
}

/** A group card. `wide` puts the two parties side by side (used when one group fills the picture). */
function card(ctx: CanvasRenderingContext2D, icons: Icons, g: ImageGroup, x: number, y: number, w: number, h: number, wide: boolean, timed: boolean) {
  rr(ctx, x, y, w, h, 16);
  ctx.fillStyle = C.card;
  ctx.fill();
  ctx.strokeStyle = C.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const pad = wide ? 28 : 18;
  const filled = g.slots.filter(Boolean).length;
  const titleSize = wide ? 34 : 24;
  const countW = wide ? 74 : 58;
  text(ctx, g.title || raidById(g.raidId)?.name || "Raid group", x + pad, y + pad + titleSize / 2, { size: titleSize, weight: 800, color: C.text, max: w - pad * 2 - countW - 8 });
  // x/8 pill
  const ch = wide ? 34 : 28;
  rr(ctx, x + w - pad - countW, y + pad + titleSize / 2 - ch / 2, countW, ch, ch / 2);
  ctx.fillStyle = filled === g.size ? C.support : "rgba(255,255,255,0.07)";
  ctx.fill();
  text(ctx, `${filled}/${g.size}`, x + w - pad - countW / 2, y + pad + titleSize / 2 + 1, { size: wide ? 20 : 16, weight: 700, color: filled === g.size ? "#07140c" : C.muted, align: "center" });
  text(ctx, raidLine(g), x + pad, y + pad + titleSize + (wide ? 22 : 16), { size: wide ? 20 : 15, color: C.muted, max: w - pad * 2 });
  // The raid time gets its own big line. When only some groups have one, the others leave the space empty so the cards line up.
  const timeSize = wide ? 34 : 22;
  const timeH = timed ? timeSize + 12 : 0;
  if (g.when) {
    const ty = y + pad + titleSize + (wide ? 44 : 32) + timeH / 2;
    const cr = timeSize * 0.42;
    const cx = x + pad + cr + 1;
    ctx.strokeStyle = C.gold2;
    ctx.lineWidth = wide ? 3 : 2;
    ctx.beginPath();
    ctx.arc(cx, ty, cr, 0, Math.PI * 2);
    ctx.moveTo(cx, ty - cr * 0.55);
    ctx.lineTo(cx, ty);
    ctx.lineTo(cx + cr * 0.4, ty + cr * 0.25);
    ctx.stroke();
    text(ctx, g.when, cx + cr + timeSize * 0.35, ty, { size: timeSize, weight: 800, color: C.gold2, max: w - pad * 2 - cr * 2 - timeSize * 0.4 });
  }

  const top = y + pad + titleSize + (wide ? 50 : 36) + timeH;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = C.border;
  ctx.beginPath();
  ctx.moveTo(x + pad, top);
  ctx.lineTo(x + w - pad, top);
  ctx.stroke();

  const parties = g.size === 8 ? [g.slots.slice(0, 4), g.slots.slice(4, 8)] : [g.slots.slice(0, 4)];
  const gap = wide ? 10 : 6;
  const labelH = g.size === 8 || wide ? (wide ? 30 : 22) : 0;
  if (wide) {
    // Parties side by side; a 4-player group uses a 2 × 2 grid.
    const cols = g.size === 8 ? 2 : 2;
    const colW = (w - pad * 2 - 20 * (cols - 1)) / cols;
    const rows = g.size === 8 ? 4 : 2;
    const room = y + h - pad - (top + 14 + labelH);
    // Rows grow to fill the card (a 4-player group has only two rows), and the grid is centred vertically.
    const rowH = Math.min(g.size === 8 ? 70 : 104, (room - gap * (rows - 1)) / rows);
    const areaTop = top + 14 + labelH + Math.max(0, (room - (rowH * rows + gap * (rows - 1))) / 2) * (g.size === 8 ? 0 : 1);
    parties.forEach((party, p) => {
      if (g.size === 8) {
        const sx = x + pad + p * (colW + 20);
        const supports = party.filter((m) => m && isSupport(m)).length;
        text(ctx, `Party ${p + 1}`, sx, top + 14 + labelH / 2, { size: 17, weight: 600, color: C.muted });
        text(ctx, `${supports} support${supports === 1 ? "" : "s"}`, sx + colW, top + 14 + labelH / 2, { size: 17, weight: 600, color: supports === 1 ? C.support : C.muted, align: "right" });
        party.forEach((m, i) => slot(ctx, icons, m, sx, areaTop + i * (rowH + gap), colW, rowH));
      } else {
        const supports = party.filter((m) => m && isSupport(m)).length;
        text(ctx, `${supports} support${supports === 1 ? "" : "s"}`, x + w - pad, top + 14 + labelH / 2, { size: 17, weight: 600, color: supports === 1 ? C.support : C.muted, align: "right" });
        party.forEach((m, i) => slot(ctx, icons, m, x + pad + (i % 2) * (colW + 20), areaTop + Math.floor(i / 2) * (rowH + gap), colW, rowH));
      }
    });
    return;
  }
  // Narrow card: one column, party 2 under party 1.
  const rowsTotal = g.size;
  const labels = parties.length;
  const areaTop = top + 10;
  const avail = y + h - pad - areaTop - labels * labelH - gap * (rowsTotal - 1);
  const rowH = Math.min(52, avail / rowsTotal);
  let cy = areaTop;
  parties.forEach((party, p) => {
    if (labelH) {
      text(ctx, g.size === 8 ? `Party ${p + 1}` : "Party", x + pad, cy + labelH / 2, { size: 13, weight: 600, color: C.muted });
      cy += labelH;
    }
    for (const m of party) {
      slot(ctx, icons, m, x + pad, cy, w - pad * 2, rowH);
      cy += rowH + gap;
    }
  });
}

/** Draw the picture as a PNG, or null if the browser can't. */
export async function drawShareImage(groups: ImageGroup[]): Promise<Blob | null> {
  if (typeof document === "undefined" || groups.length === 0) return null;
  const timed = groups.some((g) => g.when);
  const { cols, cardH, height } = imageLayout(groups.length);
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const [icons] = await Promise.all([loadIcons(groups.flatMap((g) => g.slots.map((m) => m?.className))), document.fonts?.ready]);

  // Background like the site: near-black with a soft gold glow.
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, IMAGE_W, height);
  const glow = ctx.createRadialGradient(IMAGE_W * 0.85, -60, 0, IMAGE_W * 0.85, -60, 700);
  glow.addColorStop(0, "rgba(224,183,90,0.13)");
  glow.addColorStop(1, "rgba(224,183,90,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, IMAGE_W, height);

  // Brand line.
  ctx.save();
  ctx.translate(M + 11, 40);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 3;
  ctx.strokeRect(-8, -8, 16, 16);
  ctx.fillStyle = C.gold;
  ctx.fillRect(-3.5, -3.5, 7, 7);
  ctx.restore();
  text(ctx, "Lost Ark Hub", M + 32, 41, { size: 24, weight: 700, color: C.gold });
  text(ctx, groups.length === 1 ? "Raid group" : `${groups.length} raid groups`, IMAGE_W - M, 41, { size: 20, weight: 600, color: C.muted, align: "right" });

  if (groups.length === 1) card(ctx, icons, groups[0], M, TOP, IMAGE_W - M * 2, cardH, true, timed);
  else {
    const w = (IMAGE_W - M * 2 - GAP * (cols - 1)) / cols;
    groups.forEach((g, i) => card(ctx, icons, g, M + (i % cols) * (w + GAP), TOP + Math.floor(i / cols) * (cardH + GAP), w, cardH, false, timed));
  }
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}
