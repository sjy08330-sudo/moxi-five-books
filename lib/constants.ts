import type { ChapterCount, FontChoice, LengthMode, StoryDraft } from "./types";

export const GENRES = [
  "幽默", "男同", "女同", "言情", "武侠", "修仙", "悬疑", "宫廷",
  "校园", "都市", "小镇群像", "无限流",
] as const;

export const TONES = ["轻松", "温暖", "虐心", "热血", "悬疑", "治愈"] as const;
export const CHAPTER_COUNTS: ChapterCount[] = [5, 10, 15, 20];

export const LENGTH_CONFIG: Record<LengthMode, { label: string; perChapter: number; hint: string }> = {
  short: { label: "短篇", perChapter: 2000, hint: "凝练成篇" },
  medium: { label: "中篇", perChapter: 3500, hint: "舒展成卷" },
  long: { label: "长篇", perChapter: 5000, hint: "铺陈成章" },
  serial: { label: "连载", perChapter: 4500, hint: "本卷完结后可续卷" },
};

export const FONT_OPTIONS: Array<{ value: FontChoice; label: string; sample: string }> = [
  { value: "song", label: "宋体", sample: "永和九年，岁在癸丑…" },
  { value: "wenkai", label: "霞鹜文楷", sample: "永和九年，岁在癸丑…" },
  { value: "source-serif", label: "思源宋体", sample: "永和九年，岁在癸丑…" },
];

export const DEFAULT_DRAFT: StoryDraft = {
  genres: ["悬疑"],
  tone: "温暖",
  protagonistA: "",
  protagonistB: "",
  coreElement: "",
  customElements: [],
  lengthMode: "medium",
  chapterCount: 10,
  font: "song",
};

export const DEMO_OUTLINE = [
  "夜雨寄灯", "旧案重提", "纸上玄机", "风声鹤唳", "同道相疑",
  "长街问雪", "局中之局", "故人来信", "真相将明", "春灯照故人",
];
