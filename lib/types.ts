export type LengthMode = "short" | "medium" | "long" | "serial";
export type ChapterCount = 5 | 10 | 15 | 20;
export type FontChoice = "song" | "wenkai" | "source-serif";

export type StoryDraft = {
  genres: string[];
  relationships: string[];
  dynamics: string[];
  tone: string;
  perspective: string;
  ending: string;
  protagonistA: string;
  protagonistB: string;
  coreElement: string;
  customElements: string[];
  lengthMode: LengthMode;
  chapterCount: ChapterCount;
  font: FontChoice;
};

export type OutlineChapter = { index: number; title: string; summary: string };

export type BookPlan = {
  id: string;
  title: string;
  logline: string;
  worldRules: string[];
  protagonistA: string;
  protagonistB: string;
  coreElement: string;
  outline: OutlineChapter[];
  styleVector: number[];
};

export type Chapter = {
  id: string;
  index: number;
  title: string;
  content: string;
  summary: string;
  status: "pending" | "generating" | "complete" | "interrupted" | "failed";
};

export type LibraryBook = {
  id: string;
  title: string;
  genres: string[];
  relationship: string;
  totalChapters: number;
  completedChapters: number;
  targetWords: number;
  currentWords: number;
  status: "serial" | "complete";
  favorite: boolean;
  updatedAt: string;
  font: FontChoice;
};

export type ApiError = { error: string; code?: string; retryAfter?: string };
