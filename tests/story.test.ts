import { describe, expect, it } from "vitest";
import { CHAPTER_COUNTS, DYNAMICS, ENDINGS, GENRES, PERSPECTIVES, RELATIONSHIPS, TONES } from "@/lib/constants";
import { blendPreference, createRandomDraft, estimateWords, normalizeChapterCount, normalizeVector, sanitizeStoryDraft } from "@/lib/story";
import { planResponseSchema } from "@/lib/schemas";

describe("chapter count regression", () => {
  it("exposes exactly 5/10/15/20", () => expect(CHAPTER_COUNTS).toEqual([5,10,15,20]));
  it("defaults missing and invalid values to 10", () => {
    expect(normalizeChapterCount(undefined)).toBe(10);
    expect(normalizeChapterCount(0)).toBe(10);
    expect(normalizeChapterCount(15)).toBe(15);
  });
  it("always randomizes to a valid non-empty chapter count", () => {
    for (const random of [0,.1,.4,.7,.999]) {
      const draft=createRandomDraft(()=>random);
      expect(CHAPTER_COUNTS).toContain(draft.chapterCount);
      expect(RELATIONSHIPS).toContain(draft.relationships[0]);
      expect(DYNAMICS).toContain(draft.dynamics[0]);
      expect(PERSPECTIVES).toContain(draft.perspective);
      expect(ENDINGS).toContain(draft.ending);
    }
  });
  it("offers a commercially useful range of story controls", () => {
    expect(GENRES.length).toBeGreaterThanOrEqual(20);
    expect(RELATIONSHIPS.length).toBeGreaterThanOrEqual(8);
    expect(DYNAMICS.length).toBeGreaterThanOrEqual(12);
    expect(TONES.length).toBeGreaterThanOrEqual(8);
  });
  it("repairs stale browser drafts before they reach the creator API", () => {
    const draft = sanitizeStoryDraft({ genres: [], dynamics: [], chapterCount: 99, customElements: Array(9).fill("旧设定") });
    expect(draft.genres).toEqual(["悬疑刑侦"]);
    expect(draft.dynamics).toEqual(["悬疑烧脑"]);
    expect(draft.chapterCount).toBe(10);
    expect(draft.customElements).toHaveLength(6);
  });
  it("accepts a model's structured character card instead of discarding its outline", () => {
    const plan = planResponseSchema.parse({
      title: "暗河回声", logline: "一桩旧案逼两人重返暗河。", worldRules: ["线索有代价"],
      protagonistA: { name: "陆沉舟", identity: "刑警" }, protagonistB: { name: "谢知微", identity: "记者" }, coreElement: { name: "数字符号" },
      outline: [{ title: "暗河浮尸", summary: "一具浮尸带来旧案编号。" }], styleVector: Array(24).fill(0.5),
    });
    expect(plan.protagonistA).toContain("陆沉舟");
    expect(plan.coreElement).toBe("数字符号");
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
