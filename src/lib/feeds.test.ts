import { describe, expect, it } from "vitest";
import { isLivestream, noticeLabel, parseKrNotices, parseYouTubeFeed } from "./feeds";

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
