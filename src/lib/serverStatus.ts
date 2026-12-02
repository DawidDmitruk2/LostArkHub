/**
 * Server status from the official Lost Ark site. Every server in a region goes up and down together,
 * so the status is summed up per region: any server under maintenance marks the whole region as maintenance,
 * and a region with no servers listed is offline (the site drops servers while they are down).
 */
export const STATUS_SOURCE = "https://www.playlostark.com/en-gb/support/server-status";

export type RegionStatus = "online" | "maintenance" | "offline";
export const STATUS_REGIONS = ["NA", "CE"] as const;
export type StatusRegion = (typeof STATUS_REGIONS)[number];

export interface ServerStatusPayload {
  fetchedAt: string;
  regions: Record<StatusRegion, RegionStatus>;
}

/** Tab panel id on the official page for each region. */
const PANELS: Record<StatusRegion, string> = { NA: "North America", CE: "Europe Central" };

export function parseServerStatus(html: string): Record<StatusRegion, RegionStatus> {
  // Split the page into its region panels (each starts with an `id="<Region name>" role="tabpanel"` div).
  const starts = [...html.matchAll(/id="([^"]+)"\s+role="tabpanel"/g)].map((m) => ({ id: m[1], at: m.index ?? 0 }));
  const panel = (id: string): string => {
    const i = starts.findIndex((s) => s.id === id);
    if (i < 0) return "";
    const end = starts[i + 1]?.at ?? html.indexOf("ags-ServerStatus-content-lastUpdated", starts[i].at);
    return html.slice(starts[i].at, end > starts[i].at ? end : undefined);
  };
  const out = {} as Record<StatusRegion, RegionStatus>;
  for (const region of STATUS_REGIONS) {
    const states = [...panel(PANELS[region]).matchAll(/server-status--([a-z]+)/g)].map((m) => m[1]);
    out[region] = states.includes("maintenance") ? "maintenance" : states.length > 0 ? "online" : "offline";
  }
  return out;
}
