import { describe, expect, it } from "vitest";
import { applyCompletedChapterToBible, createInitialStoryBible, detectWritingSmell, planScene } from "@/lib/story-bible";
import type { BookPlan, StoryDraft } from "@/lib/types";

const draft: StoryDraft = {
  genres: ["悬疑刑侦", "都市豪门"], relationships: ["双向奔赴"], dynamics: ["悬疑烧脑"], tone: "克制", perspective: "第三人称-限知", ending: "HE",
  protagonistA: "陆沉，刑警", protagonistB: "苏见微，法医", coreElement: "一面旧铜镜", customElements: ["旧城区"], lengthMode: "medium", chapterCount: 5, font: "song",
};
const plan: BookPlan = {
  id: "00000000-0000-4000-8000-000000000001", title: "旧镜无声", logline: "一面旧铜镜让两名旧识重回未结案件。", worldRules: ["证据必须有来源", "每次隐瞒都有代价", "真相不能靠巧合"], protagonistA: draft.protagonistA, protagonistB: draft.protagonistB, coreElement: draft.coreElement,
  outline: [{ index: 1, title: "镜面裂纹", summary: "陆沉和苏见微因旧镜上的新痕迹被迫合作。" }, { index: 2, title: "雨夜证词", summary: "证人的日常安排被打断，关系第一次出现信息差。" }, { index: 3, title: "旧巷失约", summary: "一次失约让两人对承担方式产生分歧。" }, { index: 4, title: "灯下回声", summary: "被掩藏的记录让他们重新判断旧镜。" }, { index: 5, title: "镜背名字", summary: "真相揭开后，二人决定如何面对余波。" }],
  styleVector: Array(24).fill(0.5),
};

describe("second-stage Story Bible", () => {
  it("creates a complete per-book structured memory from the existing plan", () => {
    const bible = createInitialStoryBible(draft, plan);
    expect(bible.work.title).toBe("旧镜无声");
    expect(bible.characters).toHaveLength(3);
    expect(bible.character_arcs).toHaveLength(2);
    expect(bible.relationships[0]?.trust_level).toBeGreaterThan(0);
    expect(bible.foreshadowing[0]?.status).toBe("planned");
    expect(bible.motifs[0]?.motif).toBe("一面旧铜镜");
  });

  it("gives side characters an agenda and daily life without making it mandatory every chapter", () => {
    const bible = createInitialStoryBible(draft, plan);
    const first = planScene(bible, plan.outline[0], 1);
    const third = planScene(bible, plan.outline[2], 3);
    expect(first.side_character?.agenda).toBeTruthy();
    expect(first.daily_life?.detail).toBeTruthy();
    expect(third.daily_life).toBeUndefined();
  });

  it("evolves a motif and continuity only after a finished chapter", () => {
    const bible = createInitialStoryBible(draft, plan);
    const updated = applyCompletedChapterToBible(bible, plan.outline[0], 1, "陆沉把一面旧铜镜放在证物袋旁。苏见微没有立刻伸手，只先记下镜面裂纹的位置。");
    expect(updated.continuity.last_updated_chapter).toBe(1);
    expect(updated.motifs[0]?.appearances).toHaveLength(1);
    expect(updated.timeline.some((event) => event.chapter === 1)).toBe(true);
    expect(updated.scene_history[0]?.side_character).toBeTruthy();
  });

  it("flags direct explanations of character growth for the next chapter editor", () => {
    const report = detectWritingSmell("他终于明白，自己已经不是从前的自己。\n\n这一刻她意识到，一切都变了。");
    expect(report.score).toBeLessThan(100);
    expect(report.warnings.length).toBeGreaterThan(0);
    expect(report.editor_directives[0]).toContain("不要解释人物是否成长");
  });
});
