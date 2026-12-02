import { describe, expect, it } from "vitest";
import { parseLiveDetails, parseStreamsPageIds } from "./feeds";

const NOW = Date.parse("2026-12-02T12:00:00Z");
const watch = (details: object, extra = "") =>
  `<html><head><meta name="title" content="[LIVE] 로스트아크 On Air l 2026.12.04 &amp; more"></head><script>var x={"microformat":{"liveBroadcastDetails":${JSON.stringify(details)}}${extra}}</script></html>`;

describe("live streams", () => {
  it("reads on-air and scheduled broadcasts, and ignores finished ones", () => {
    expect(parseLiveDetails(watch({ isLiveNow: true, startTimestamp: "2026-12-02T11:00:00+00:00" }), "abcdefghijk", NOW)).toMatchObject({
      state: "live",
      title: "[LIVE] 로스트아크 On Air l 2026.12.04 & more",
      start: "2026-12-02T11:00:00.000Z",
      url: "https://www.youtube.com/watch?v=abcdefghijk",
    });
    expect(parseLiveDetails(watch({ isLiveNow: false, startTimestamp: "2026-12-04T10:00:00+00:00" }), "x", NOW)?.state).toBe("upcoming");
    expect(parseLiveDetails(watch({ isLiveNow: false, startTimestamp: "2026-11-20T09:30:09+00:00", endTimestamp: "2026-11-20T11:31:53+00:00" }), "x", NOW)).toBeNull();
    // A schedule that slipped by days never happened.
    expect(parseLiveDetails(watch({ isLiveNow: false, startTimestamp: "2026-11-01T10:00:00+00:00" }, ',"isUpcoming":true'), "x", NOW)).toBeNull();
    expect(parseLiveDetails("<html>no data</html>", "x", NOW)).toBeNull();
  });

  it("takes the first video ids from the streams tab without repeats", () => {
    const html = '"videoId":"aaaaaaaaaaa" "videoId":"aaaaaaaaaaa" "videoId":"bbbbbbbbbbb" "videoId":"ccccccccccc" "videoId":"ddddddddddd"';
    expect(parseStreamsPageIds(html, 3)).toEqual(["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"]);
  });
});
