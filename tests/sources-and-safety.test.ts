import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deterministicSafetyCheck } from "@/lib/content-safety";
import { moderateContent } from "@/lib/deepseek";
import { cleanNovelText, decodeNovel, splitNovelChapters } from "@/lib/sources";

describe("novel source normalization", () => {
  it("detects UTF-8", () => expect(decodeNovel(new TextEncoder().encode("第一章 春灯")).encoding).toBe("utf-8"));
  it("falls back to GB18030", () => expect(decodeNovel(Uint8Array.from([0xb5,0xdb,0xca,0xa6])).text).toBe("帝师"));
  it("removes download ads and separates chapters", () => {
    const text="推荐一个小说下载必备网址：https://bad.example\n第1章 初见\n正文甲。\n第2章 重逢\n正文乙。";
    expect(cleanNovelText(text)).not.toContain("https://");
    expect(splitNovelChapters(text).map((chapter)=>chapter.title)).toEqual(["第1章 初见","第2章 重逢"]);
  });
});

describe("safety and secret hygiene", () => {
  it("allows ordinary adult romance", () => expect(deterministicSafetyCheck("两位成年侠客在江湖中相爱").safe).toBe(true));
  it("blocks sexualized minors", () => expect(deterministicSafetyCheck("描写未成年人性行为细节").safe).toBe(false));
  it("uses deterministic moderation when no live model key is configured", async () => {
    const original = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    try {
      await expect(moderateContent("两位成年侠客在雨夜查案。", "input")).resolves.toMatchObject({ safe: true, category: "safe" });
    } finally {
      if (original === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = original;
    }
  });
  it("does not contain a live key in env template", () => expect(readFileSync(".env.example","utf8")).not.toMatch(/sk-[a-z0-9]{20,}/i));
});
