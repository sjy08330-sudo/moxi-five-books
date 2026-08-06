import { CHAPTER_COUNTS, DEFAULT_DRAFT, DYNAMICS, ENDINGS, GENRES, LENGTH_CONFIG, PERSPECTIVES, RELATIONSHIPS, TONES } from "./constants";
import type { ChapterCount, LengthMode, StoryDraft } from "./types";

export function normalizeChapterCount(value: unknown): ChapterCount {
  const numeric = Number(value);
  return CHAPTER_COUNTS.includes(numeric as ChapterCount) ? (numeric as ChapterCount) : 10;
}

export function estimateWords(lengthMode: LengthMode, chapterCount: ChapterCount) {
  const center = LENGTH_CONFIG[lengthMode].perChapter * chapterCount;
  return {
    center,
    min: Math.round(center * 0.8 / 1000) * 1000,
    max: Math.round(center * 1.2 / 1000) * 1000,
  };
}

export function formatChineseCount(value: number) {
  if (value >= 10000) {
    const tenThousands = value / 10000;
    return `${Number.isInteger(tenThousands) ? tenThousands : tenThousands.toFixed(1)}万`;
  }
  return value.toLocaleString("zh-CN");
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)]!;
}

export function createRandomDraft(random: () => number = Math.random): StoryDraft {
  const first = pick(GENRES, random);
  let second = pick(GENRES, random);
  if (second === first) second = GENRES[(GENRES.indexOf(first) + 3) % GENRES.length]!;
  return {
    ...DEFAULT_DRAFT,
    genres: [first, second],
    relationships: [pick(RELATIONSHIPS, random)],
    dynamics: [pick(DYNAMICS, random), pick(DYNAMICS, random)].filter((value, index, all) => all.indexOf(value) === index),
    tone: pick(TONES, random),
    perspective: pick(PERSPECTIVES, random),
    ending: pick(ENDINGS, random),
    lengthMode: pick(["short", "medium", "long", "serial"] as const, random),
    chapterCount: pick(CHAPTER_COUNTS, random),
    font: pick(["song", "wenkai", "source-serif"] as const, random),
  };
}

export function normalizeVector(values: number[]) {
  const vector = values.slice(0, 24);
  while (vector.length < 24) vector.push(0);
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return magnitude === 0 ? vector : vector.map((value) => value / magnitude);
}

export function blendPreference(current: number[], incoming: number[]) {
  const a = normalizeVector(current);
  const b = normalizeVector(incoming);
  return normalizeVector(a.map((value, index) => 0.75 * value + 0.25 * (b[index] ?? 0)));
}
