import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseServerStatus } from "./serverStatus";

const html = readFileSync(new URL("./__fixtures__/server-status.html", import.meta.url), "utf8");

describe("server status", () => {
  it("reads both regions as online", () => {
    expect(parseServerStatus(html)).toEqual({ NA: "online", CE: "online" });
  });

  it("marks a whole region as maintenance when any one server is", () => {
    const i = html.indexOf('id="Europe Central"');
    const ce = html.slice(i).replace("server-status--good", "server-status--maintenance");
    expect(parseServerStatus(html.slice(0, i) + ce)).toEqual({ NA: "online", CE: "maintenance" });
  });

  it("marks a region offline when its servers are gone from the page", () => {
    const start = html.indexOf('id="North America"');
    const end = html.indexOf('<div id="Europe Central"');
    const emptied = html.slice(0, start) + 'id="North America" role="tabpanel">\n</div>\n' + html.slice(end);
    expect(parseServerStatus(emptied)).toEqual({ NA: "offline", CE: "online" });
    expect(parseServerStatus("<html></html>")).toEqual({ NA: "offline", CE: "offline" });
  });
});
