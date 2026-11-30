import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseNews } from "./news";

const html = readFileSync(new URL("./__fixtures__/news.html", import.meta.url), "utf8");

describe("parseNews", () => {
  it("parses the official news markup", () => {
    const items = parseNews(html);
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      title: "Echoes of Thunder Release Notes",
      url: "https://www.playlostark.com/en-us/news/articles/echoes-of-thunder-release-notes",
      date: "2026-11-17",
      category: "General",
      summary: expect.stringContaining("Kazeros Raid Act 3 Extreme"),
      image: expect.stringMatching(/^https:\/\/images\.ctfassets\.net\//),
    });
    expect(items[0].summary).not.toMatch(/Read More|</);
  });

  it("decodes entities and falls back to the slug for missing titles", () => {
    const items = parseNews(
      `<div class="ags-SlotModule ags-SlotModule--blog"><a href="/en-us/news/articles/team-update-q-a">` +
        `<span class="ags-SlotModule-contentContainer-date">Bad date</span>` +
        `<div class="ags-SlotModule-contentContainer-text">Tom &amp; Jerry&#39;s &quot;news&quot;<div class="ags-SlotModule-contentContainer-detailsLink">Read More</div></div></a></div>`,
    );
    expect(items[0]).toMatchObject({ title: "Team update q a", date: "", summary: `Tom & Jerry's "news"`, image: "" });
  });

  it("returns nothing for unrelated HTML", () => {
    expect(parseNews("<html><body>Maintenance</body></html>")).toEqual([]);
  });
});
