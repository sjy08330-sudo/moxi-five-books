import { describe, expect, it } from "vitest";
import { CHAPTER_COUNTS } from "@/lib/constants";
import { blendPreference, createRandomDraft, estimateWords, normalizeChapterCount, normalizeVector } from "@/lib/story";

describe("chapter count regression", () => {
  it("exposes exactly 5/10/15/20", () => expect(CHAPTER_COUNTS).toEqual([5,10,15,20]));
  it("defaults missing and invalid values to 10", () => {
    expect(normalizeChapterCount(undefined)).toBe(10);
    expect(normalizeChapterCount(0)).toBe(10);
    expect(normalizeChapterCount(15)).toBe(15);
  });
  it("always randomizes to a valid non-empty chapter count", () => {
    for (const random of [0,.1,.4,.7,.999]) expect(CHAPTER_COUNTS).toContain(createRandomDraft(()=>random).chapterCount);
  });
});

describe("length estimates", () => {
  it("maps medium ten chapters to 35k ±20%", () => expect(estimateWords("medium",10)).toEqual({center:35000,min:28000,max:42000}));
  it("keeps serial estimates scoped to the current volume", () => expect(estimateWords("serial",20).center).toBe(90000));
});

describe("preference vectors", () => {
  it("normalizes every vector to 24 dimensions", () => { const vector=normalizeVector([3,4]); expect(vector).toHaveLength(24); expect(Math.hypot(...vector)).toBeCloseTo(1); });
  it("weights the existing profile more strongly", () => { const result=blendPreference([1,...Array(23).fill(0)],[0,1,...Array(22).fill(0)]); expect(result[0]).toBeGreaterThan(result[1]!); });
});
