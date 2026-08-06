import { clearPreference, getUserBook, persistBook, saveChapter, setBookFavorite, updateBookFont } from "../lib/db";
import type { BookPlan, StoryDraft } from "../lib/types";
import { neon } from "@neondatabase/serverless";

process.loadEnvFile(".env.local");
process.env.NEXT_PUBLIC_DEMO_MODE = "false";

const userId = "integration-test-user";
const id = crypto.randomUUID();

const draft: StoryDraft = {
  genres: ["悬疑刑侦"],
  relationships: ["BL"],
  dynamics: ["悬疑烧脑", "宿敌"],
  tone: "温暖克制",
  perspective: "第三人称-限知",
  ending: "HE",
  protagonistA: "沈砚",
  protagonistB: "谢临川",
  coreElement: "一盏记得前世的灯",
  customElements: [],
  lengthMode: "short",
  chapterCount: 5,
  font: "song",
};

const plan: BookPlan = {
  id,
  title: "Neon 集成测试卷",
  logline: "仅用于验证数据库写入链路。",
  worldRules: ["测试规则一", "测试规则二"],
  protagonistA: draft.protagonistA,
  protagonistB: draft.protagonistB,
  coreElement: draft.coreElement,
  outline: Array.from({ length: 5 }, (_, index) => ({
    index: index + 1,
    title: `第${index + 1}章`,
    summary: "测试摘要",
  })),
  styleVector: Array(24).fill(0.2),
};

async function main() {
  try {
    await persistBook(userId, draft, plan);
    const created = await getUserBook(userId, id);
    if (!created || created.chapters.length !== 5) throw new Error("BOOK_PERSIST_FAILED");

    await setBookFavorite(userId, id, true);
    if (!(await updateBookFont(userId, id, "wenkai"))) throw new Error("FONT_UPDATE_FAILED");
    await saveChapter(id, 1, "夜雨落在旧城的青瓦上。", "两位主角在旧城相遇。 ");

    const updated = await getUserBook(userId, id);
    if (!updated || updated.chapters[0]?.status !== "complete") throw new Error("CHAPTER_SAVE_FAILED");
    await clearPreference(userId);
    console.log(`NEON_INTEGRATION_OK chapters=${updated.chapters.length}`);
  } finally {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl) {
      const sql = neon(databaseUrl);
      await sql.transaction([
        sql.query("DELETE FROM books WHERE user_id=$1", [userId]),
        sql.query("DELETE FROM daily_usage WHERE user_id=$1", [userId]),
        sql.query("DELETE FROM preference_profiles WHERE user_id=$1", [userId]),
        sql.query("DELETE FROM profiles WHERE user_id=$1", [userId]),
      ]);
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "UNKNOWN_ERROR");
  process.exitCode = 1;
});
