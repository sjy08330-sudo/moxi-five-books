import { z } from "zod";
import { CHAPTER_COUNTS, GENRES, TONES } from "./constants";

export const storyDraftSchema = z.object({
  genres: z.array(z.string().min(1).max(20)).min(1).max(4),
  relationships: z.array(z.string().min(1).max(20)).min(1).max(2).default(["无CP"]),
  dynamics: z.array(z.string().min(1).max(20)).min(1).max(3).default(["温馨治愈"]),
  tone: z.string().min(1).max(20),
  perspective: z.string().min(1).max(30).default("第三人称-限知"),
  ending: z.string().min(1).max(20).default("HE"),
  protagonistA: z.string().max(120).default(""),
  protagonistB: z.string().max(120).default(""),
  coreElement: z.string().max(160).default(""),
  customElements: z.array(z.string().min(1).max(40)).max(6).default([]),
  lengthMode: z.enum(["short", "medium", "long", "serial"]),
  chapterCount: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]),
  font: z.enum(["song", "wenkai", "source-serif"]),
}).superRefine((draft, context) => {
  if (!CHAPTER_COUNTS.includes(draft.chapterCount)) context.addIssue({ code: "custom", message: "章节数无效", path: ["chapterCount"] });
  if (draft.genres.some((genre) => genre.length > 20)) context.addIssue({ code: "custom", message: "题材名称过长", path: ["genres"] });
});

export const suggestSchema = z.object({ field: z.enum(["protagonistA", "protagonistB", "coreElement"]), draft: storyDraftSchema });
export const favoriteSchema = z.object({ favorite: z.boolean() });

export const planResponseSchema = z.object({
  title: z.string().min(1).max(30),
  logline: z.string().min(1).max(160),
  worldRules: z.array(z.string().min(1).max(160)).min(2).max(8),
  protagonistA: z.string().min(1).max(120),
  protagonistB: z.string().min(1).max(120),
  coreElement: z.string().min(1).max(160),
  outline: z.array(z.object({ index: z.number().int().positive(), title: z.string().min(1).max(30), summary: z.string().min(1).max(220) })),
  styleVector: z.array(z.number().min(0).max(1)).length(24),
});

export const randomResponseSchema = z.object({ protagonistA: z.string().min(1).max(120), protagonistB: z.string().min(1).max(120), coreElement: z.string().min(1).max(160) });

export const SAFE_CATALOG = { genres: GENRES, tones: TONES };
