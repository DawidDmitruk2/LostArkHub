/**
 * Link previews for shared raid groups (/share/<id>) and TL;DR notes (/news/tldr?note=<id>).
 *
 * Discord, Slack and other apps build their preview from meta tags in the page's HTML and don't run JavaScript,
 * so the Worker serves /share/<id> itself: it takes the normal app page and puts the groups' summary into the
 * title, Open Graph and theme-color tags. Browsers then load the app as usual.
 */
import { raidById } from "../src/data/plannerRaids.ts";
import type { Env } from "./api";
import { SHARE_ID, type SharedGroup, type SharedMember, type SharePayload } from "./share.ts";
import type { TldrNote } from "./social.ts";

interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

/** Discord's embed accent (its side bar takes the page's theme-color). */
const EMBED_COLOR = "#e0b75a";
const MAX_DESCRIPTION = 340;

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const SUPPORTS = new Set(["Paladin", "Valkyrie", "Bard", "Artist"]);
const isSupport = (m: SharedMember) => (m.role ? m.role === "support" : !!m.className && SUPPORTS.has(m.className));

function raidLabel(g: SharedGroup): string {
  const raid = raidById(g.raidId);
  const mode = raid?.modes[g.mode];
  return [raid?.name ?? "Raid", mode?.label].filter(Boolean).join(" ") + (mode?.ilvl ? ` (${mode.ilvl})` : "");
}

const memberText = (m: SharedMember) => `${m.name}${isSupport(m) ? " 🛡" : ""}`;

function partyLine(g: SharedGroup, p: number): string {
  const party = g.slots.slice(p * 4, p * 4 + 4);
  const people = party.filter((m): m is SharedMember => !!m).map(memberText);
  const open = party.length - people.length;
  return `${g.size === 8 ? `Party ${p + 1}: ` : ""}${people.join(", ") || "no one yet"}${open ? ` · ${open} open` : ""}`;
}

const filled = (g: SharedGroup) => g.slots.filter(Boolean).length;

/** Title and description for the preview card. */
export function shareSummary(data: Pick<SharePayload, "groups">): { title: string; description: string } {
  const groups = data.groups;
  if (groups.length === 1) {
    const g = groups[0];
    const name = g.title || raidById(g.raidId)?.name || "Raid group";
    const head = [`⚔ ${raidLabel(g)}`, g.when && `🗓 ${g.when}`, `👥 ${filled(g)}/${g.size}`].filter(Boolean).join(" · ");
    const parties = Array.from({ length: g.size / 4 }, (_, p) => partyLine(g, p));
    return { title: `${name} · raid group`, description: clip([head, ...parties].join("\n")) };
  }
  const lines = groups.map((g) => `• ${[g.title || raidById(g.raidId)?.name || "Group", raidLabel(g), g.when, `${filled(g)}/${g.size}`].filter(Boolean).join(" · ")}`);
  return { title: `${groups.length} raid groups`, description: clip(lines.join("\n")) };
}

function clip(text: string): string {
  if (text.length <= MAX_DESCRIPTION) return text;
  const cut = text.slice(0, MAX_DESCRIPTION);
  return `${cut.slice(0, cut.lastIndexOf("\n") > 200 ? cut.lastIndexOf("\n") : cut.lastIndexOf(" "))}\n…`;
}

/** Swap the page's title/description/theme-color for the share's, and add Open Graph tags. */
export function withPreview(html: string, meta: { title: string; description: string; url: string; image?: string }): string {
  const t = escapeHtml(meta.title);
  // Newlines are kept as &#10; so the preview shows one line per party / group.
  const d = escapeHtml(meta.description).replace(/\n/g, "&#10;");
  const tags = [
    `<title>${t} · Lost Ark Hub</title>`,
    `<meta name="description" content="${d}" />`,
    `<meta name="theme-color" content="${EMBED_COLOR}" />`,
    `<meta property="og:site_name" content="Lost Ark Hub" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${escapeHtml(meta.url)}" />`,
    ...(meta.image
      ? [
          // A big picture of the groups, drawn when the link was made. Discord shows it under the title.
          `<meta property="og:image" content="${escapeHtml(meta.image)}" />`,
          `<meta property="og:image:type" content="image/png" />`,
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
          `<meta property="og:image:alt" content="${t}" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
          `<meta name="twitter:image" content="${escapeHtml(meta.image)}" />`,
        ]
      : [`<meta name="twitter:card" content="summary" />`]),
  ].join("\n    ");
  return html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/<meta name="(description|theme-color)"[^>]*>\s*/gi, "")
    .replace(/<meta property="og:[^"]*"[^>]*>\s*/gi, "")
    .replace(/<\/head>/i, `  ${tags}\n  </head>`);
}

/** GET /share/<id>: the app page, with a preview of the shared groups when the link is valid. */
export async function handleSharePage(req: Request, env: Env & { ASSETS: Fetcher }): Promise<Response> {
  const page = await env.ASSETS.fetch(req);
  const id = new URL(req.url).pathname.split("/")[2]?.toLowerCase() ?? "";
  const type = page.headers.get("content-type") ?? "";
  if (!page.ok || !type.includes("text/html") || !SHARE_ID.test(id) || !env.LAH_KV) return page;
  const raw = await env.LAH_KV.get(`share:${id}`);
  if (!raw) return page;
  let data: SharePayload;
  try {
    data = JSON.parse(raw) as SharePayload;
  } catch {
    return page;
  }
  if (!Array.isArray(data.groups) || data.groups.length === 0) return page;
  const summary = shareSummary(data);
  const image = data.image ? new URL(`/api/share/${id}/image.png`, req.url).toString() : undefined;
  // With a picture, keep the text short (the picture shows the groups); without one, the text lists them.
  const description = image ? summary.description.split("\n")[0] : summary.description;
  return previewPage(page, { title: summary.title, description, url: req.url, image });
}

/** The app page with its preview tags replaced. */
async function previewPage(page: Response, meta: Parameters<typeof withPreview>[1]): Promise<Response> {
  const html = withPreview(await page.text(), meta);
  const headers = new Headers(page.headers);
  headers.delete("content-length");
  headers.delete("etag");
  headers.set("cache-control", "public, max-age=300");
  return new Response(html, { status: 200, headers });
}

/** A note's text without its formatting marks (see src/lib/markdown.tsx). */
export function plainNote(body: string): string {
  return body
    .replace(/\r\n?/g, "\n")
    .replace(/\[([^\]\n]+)\]\((?:https?:\/\/[^\s)]+|img:[\w-]+)\)/g, "$1")
    .replace(/^([ \t]*)::(?:[ \t]+|$)/gm, "$1")
    .replace(/^[ \t]*-{3,}[ \t]*$/gm, "")
    .replace(/^\s*(?:#{1,3}|-#)\s+/gm, "")
    .replace(/^(\s*)[-*•]\s+/gm, "$1• ")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\+\+(.+?)\+\+/g, "$1")
    .replace(/\*(?!\s)(.+?)\*/g, "$1")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

/** GET /news/tldr?note=<id>: the app page, with a preview of that note when it exists. */
export async function handleNotePage(req: Request, env: Env & { ASSETS: Fetcher }): Promise<Response> {
  const page = await env.ASSETS.fetch(req);
  const id = new URL(req.url).searchParams.get("note");
  if (!id || !page.ok || !page.headers.get("content-type")?.includes("text/html") || !env.LAH_KV) return page;
  let note: TldrNote | undefined;
  try {
    const stored = JSON.parse((await env.LAH_KV.get("tldr")) ?? "null") as { notes?: TldrNote[] } | null;
    note = stored?.notes?.find((n) => n.id === id);
  } catch {
    return page;
  }
  if (!note) return page;
  return previewPage(page, { title: note.title || "TL;DR", description: clip(plainNote(note.body)), url: req.url });
}
