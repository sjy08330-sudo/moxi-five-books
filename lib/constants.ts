import type { ChapterCount, FontChoice, LengthMode, StoryDraft } from "./types";

export const GENRES = [
  "都市豪门", "校园青春", "修真仙侠", "武侠江湖", "古风宫廷", "悬疑刑侦",
  "科幻末世", "娱乐圈", "电竞", "民国", "无限流", "西幻",
  "年代种田", "灵异志怪", "体育竞技", "美食生活", "职场商战", "历史权谋",
  "赛博朋克", "神话志异", "公路冒险", "小镇群像", "自定义世界",
] as const;

export const RELATIONSHIPS = ["无CP", "BG", "BL", "GL", "多CP", "单向暗恋", "双向奔赴", "先婚后爱", "破镜重圆"] as const;
export const DYNAMICS = ["沙雕幽默", "甜宠", "虐恋", "爽文逆袭", "权谋算计", "热血燃", "悬疑烧脑", "温馨治愈", "暗黑", "群像日常", "宿敌", "师徒", "兄弟情", "家族群像"] as const;
export const TONES = ["轻松", "温暖", "克制", "沉重", "虐心", "热血", "悬疑", "治愈", "荒诞", "诗意"] as const;
export const PERSPECTIVES = ["第一人称", "第三人称-限知", "第三人称-全知", "双视角"] as const;
export const ENDINGS = ["HE", "BE", "开放式", "不确定", "多结局"] as const;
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
  genres: ["悬疑刑侦"],
  relationships: ["无CP"],
  dynamics: ["悬疑烧脑"],
  tone: "温暖",
  perspective: "第三人称-限知",
  ending: "HE",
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
