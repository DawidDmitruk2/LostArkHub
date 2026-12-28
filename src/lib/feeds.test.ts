import { describe, expect, it } from "vitest";
import { englishUrl, isLivestream, mergeBalance, noticeLabel, parseKrNotices, parseMaxrollBalance, parseYouTubeFeed, translateUrl } from "./feeds";

const FEED = `<?xml version="1.0"?><feed><title>로스트아크 LOST ARK</title>
<entry><yt:videoId>abc123</yt:videoId><title>[LIVE] 로스트아크 On Air l 2026.11.20 19:00</title><published>2026-11-20T11:37:17+00:00</published>
<media:group><media:community><media:statistics views="45210"/></media:community></media:group></entry>
<entry><yt:videoId>def456</yt:videoId><title>[로스트아크｜OST] 페투스 안 크라그마 &amp; more</title><published>2026-11-01T00:00:00+00:00</published></entry>
</feed>`;

const NOTICES = `
<li><a href="/News/Notice/Views/13598?page=1&amp;searchtype=1">
  <div class="list__category" aria-label="카테고리"><span class="icon icon--notice">공지</span></div>
  <div class="list__subject"><span class="list__title">11월 18일(수) 업데이트 내역 안내(내용 수정)</span></div>
  <div class="list__date"><span class="tz-convert" data-utc="2026-11-18T00:59:48Z">2026.11.18</span></div></a></li>
<li><a href="/News/Notice/Views/13560?page=1">
  <div class="list__category"><span class="icon icon--check">점검</span></div>
  <div class="list__subject"><span class="list__title">10월 3일(토) 로스트아크 임시 점검 안내</span></div>
  <div class="list__date"><span data-utc="2026-10-02T00:00:00Z"></span></div></a></li>
<li><a href="/News/Notice/Views/13559?page=1">
  <div class="list__category"><span class="icon icon--notice">공지</span></div>
  <div class="list__subject"><span class="list__title">모험가 여러분 안녕하세요, 로스트아크 디렉터 전재학입니다.</span></div>
  <div class="list__date"><span data-utc="2026-10-02T01:00:00Z"></span></div></a></li>`;

describe("Korean feeds", () => {
  it("parses the YouTube channel feed", () => {
    const v = parseYouTubeFeed(FEED);
    expect(v).toHaveLength(2);
    expect(v[0]).toEqual({
      id: "abc123",
      title: "[LIVE] 로스트아크 On Air l 2026.11.20 19:00",
      url: "https://www.youtube.com/watch?v=abc123",
      published: "2026-11-20T11:37:17+00:00",
      thumbnail: "https://i.ytimg.com/vi/abc123/hqdefault.jpg",
      views: 45210,
    });
    expect(v[1].title).toContain("& more");
    expect(v.filter((x) => isLivestream(x.title)).map((x) => x.id)).toEqual(["abc123"]);
  });

  it("keeps update/balance notices and drops maintenance", () => {
    const n = parseKrNotices(NOTICES);
    expect(n.map((x) => x.url)).toEqual([
      "https://lostark.game.onstove.com/News/Notice/Views/13598",
      "https://lostark.game.onstove.com/News/Notice/Views/13559",
    ]);
    expect(n[0]).toMatchObject({ label: "Nov 18 Update notes", date: "2026-11-18T00:59:48Z" });
    expect(n[1].label).toBe("Director's letter");
    expect(noticeLabel("12월 3일(수) 클래스 밸런스 패치 안내")).toBe("Dec 3 Balance update");
  });
});

const post = (title: string, slug: string, date: string, image: string) =>
  `{"id":"1","post_title":"${title}","excerpt":"x","post_date_unix":${Date.parse(date) / 1000},"post_modified_unix":1999999999,"images":{"full":{"source_url":"${image}"}},"permalink":"https://maxroll.gg/lost-ark/news/${slug}"}`;
const MAXROLL = `<script>'{"posts":[${[
  post("KR State of the Game 2026 Stream Summary", "kr-state-of-the-game", "2026-11-20T12:00:00Z", "https://x/sotg.webp"),
  post("KR Balance Patch - October 2026", "kr-balance-patch-october-2026", "2026-10-14T12:00:00Z", "https://x/oct.webp"),
  post("KR Balance Patch - November 2026", "kr-balance-patch-november-2026", "2026-11-18T12:00:00Z", "https://x/nov.webp"),
].join(",")}]}'</script>`;

describe("balance patches", () => {
  const mx = parseMaxrollBalance(MAXROLL);

  it("reads Maxroll's balance articles, newest first", () => {
    expect(mx.map((p) => p.url)).toEqual([
      "https://maxroll.gg/lost-ark/news/kr-balance-patch-november-2026",
      "https://maxroll.gg/lost-ark/news/kr-balance-patch-october-2026",
    ]);
    expect(mx[0]).toMatchObject({ title: "KR Balance Patch - November 2026", source: "maxroll", image: "https://x/nov.webp" });
    expect(mx[0].date.slice(0, 10)).toBe("2026-11-18");
  });

  const kr = (date: string) => ({ title: "12월 9일(수) 업데이트 내역 안내", label: "Dec 9 Update notes", url: "https://lostark.game.onstove.com/News/Notice/Views/1", date });

  it("keeps only Maxroll links when Maxroll covers the newest Korean patch", () => {
    expect(mergeBalance(mx, [kr("2026-11-18T00:59:48Z")])).toEqual(mx);
    expect(mergeBalance(mx, [kr("2026-11-20T00:00:00Z")])).toEqual(mx);
  });

  it("puts a newer Korean patch first, linked through Google Translate", () => {
    const out = mergeBalance(mx, [kr("2026-12-09T01:00:00Z"), kr("2026-11-18T00:00:00Z")]);
    expect(out).toHaveLength(3);
    expect(out[0]).toMatchObject({
      source: "korea",
      title: "Dec 9 Update notes",
      url: translateUrl("https://lostark.game.onstove.com/News/Notice/Views/1"),
      original: "https://lostark.game.onstove.com/News/Notice/Views/1",
    });
  });
});

it("encodes Korean letters and spaces in translated links", () => {
  expect(translateUrl("https://a.kr/가 나")).toContain(encodeURIComponent("https://a.kr/%EA%B0%80%20%EB%82%98"));
});

it("opens Korean links through Google Translate and leaves the rest alone", () => {
  expect(englishUrl("https://mokoko.co.kr/guide/infuse")).toBe(translateUrl("https://mokoko.co.kr/guide/infuse"));
  for (const u of ["https://maxroll.gg/lost-ark", translateUrl("https://loagg.com/tier"), "/guides/infusion"]) expect(englishUrl(u)).toBe(u);
});
