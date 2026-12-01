import { describe, expect, it } from "vitest";
import { koreanParagraphs, paragraphText } from "./translate";

const sym = (text: string, br?: string) => ({ text, ...(br ? { property: { detectedBreak: { type: br } } } : {}) });

describe("image translation", () => {
  it("rebuilds paragraph text and counts its lines", () => {
    const p = {
      words: [
        { symbols: [sym("레"), sym("이"), sym("드", "SPACE")] },
        { symbols: [sym("보"), sym("상", "EOL_SURE_SPACE")] },
        { symbols: [sym("골"), sym("드", "LINE_BREAK")] },
      ],
    };
    expect(paragraphText(p)).toEqual({ text: "레이드 보상 골드", lines: 2 });
  });

  it("keeps only Korean paragraphs, with their boxes", () => {
    const vision = {
      responses: [
        {
          fullTextAnnotation: {
            pages: [
              {
                blocks: [
                  {
                    paragraphs: [
                      { boundingBox: { vertices: [{ x: 10, y: 20 }, { x: 110, y: 20 }, { x: 110, y: 50 }, { x: 10, y: 50 }] }, words: [{ symbols: [sym("보"), sym("상")] }] },
                      { boundingBox: { vertices: [{ x: 0, y: 0 }, { x: 5, y: 5 }] }, words: [{ symbols: [sym("x"), sym("2")] }] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
    };
    expect(koreanParagraphs(vision)).toEqual([{ x: 10, y: 20, w: 100, h: 30, lines: 1, source: "보상" }]);
  });
});
