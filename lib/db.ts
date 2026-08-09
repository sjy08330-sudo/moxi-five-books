import { neon } from "@neondatabase/serverless";
import { blendPreference, normalizeVector } from "./story";
import { applyCompletedChapterToBible, compactCanon, createInitialStoryBible, type StoryBible } from "./story-bible";
import type { BookPlan, StoryDraft } from "./types";
import type { AccessTier } from "./auth/server";

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL);
}

function sqlClient() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_NOT_CONFIGURED");
  return neon(process.env.DATABASE_URL);
}

export function quotaLimit(accessTier: AccessTier) {
  return accessTier === "unlimited" ? null : accessTier === "five" ? 5 : 3;
}

export function assistQuotaStatus() {
  return { allowed: true, limit: null, count: 0, remaining: null, resetAt: null, kind: "assist" as const };
}

export async function getAiQuotaStatus(userId: string, accessTier: AccessTier) {
  const limit = quotaLimit(accessTier);
  if (limit === null) return { limit: null, used: 0, remaining: null, resetAt: null };
  if (!hasDatabase()) return { limit, used: 0, remaining: limit, resetAt: "明日 00:00" };
  const rows = await sqlClient().query(
    `SELECT count FROM daily_usage
     WHERE user_id=$1 AND usage_date=(now() AT TIME ZONE 'Asia/Shanghai')::date AND kind='ai'`,
    [userId],
  ) as Array<{ count: number }>;
  const used = rows[0]?.count ?? 0;
  return { limit, used, remaining: Math.max(0, limit - used), resetAt: "明日 00:00" };
}

export async function consumeAiQuota(userId: string, accessTier: AccessTier) {
  const limit = quotaLimit(accessTier);
  if (limit === null) return { allowed: true, limit: null, count: 0, remaining: null, resetAt: null };
  if (!hasDatabase()) return { allowed: false, limit, count: limit, remaining: 0, resetAt: "明日 00:00" };
  const sql = sqlClient();
  const rows = await sql.query(
    `INSERT INTO daily_usage (user_id, usage_date, kind, count)
     VALUES ($1, (now() AT TIME ZONE 'Asia/Shanghai')::date, 'ai', 1)
     ON CONFLICT (user_id, usage_date, kind) DO UPDATE SET count = daily_usage.count + 1, updated_at = now()
     WHERE daily_usage.count < $2
     RETURNING count`, [userId, limit],
  ) as Array<{ count: number }>;
  const count = rows[0]?.count ?? limit;
  return { allowed: rows.length > 0, limit, count, remaining: Math.max(0, limit - count), resetAt: "明日 00:00" };
}

export async function persistBook(userId: string, draft: StoryDraft, plan: BookPlan) {
  if (!hasDatabase()) return;
  const sql = sqlClient();
  const vector = `[${normalizeVector(plan.styleVector).join(",")}]`;
  const bible = createInitialStoryBible(draft, plan);
  await sql.transaction([
    sql.query(`INSERT INTO books (id,user_id,title,status,genres,relationship,length_mode,chapter_count,target_words,font,protagonist_a,protagonist_b,core_element,logline,world_rules,style_vector)
      VALUES ($1,$2,$3,'serial',$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15::vector)`,
      [plan.id,userId,plan.title,JSON.stringify(draft.genres),draft.relationships.join(" · "),draft.lengthMode,draft.chapterCount,({short:2000,medium:3500,long:5000,serial:4500}[draft.lengthMode])*draft.chapterCount,draft.font,plan.protagonistA,plan.protagonistB,plan.coreElement,plan.logline,JSON.stringify(plan.worldRules),vector]),
    sql.query(`INSERT INTO book_volumes (book_id,volume_index,title,chapter_count,outline) VALUES ($1,1,'第一卷',$2,$3::jsonb)`, [plan.id,draft.chapterCount,JSON.stringify(plan.outline)]),
    ...plan.outline.map((chapter) => sql.query(`INSERT INTO chapters (book_id,volume_index,chapter_index,title,status,summary) VALUES ($1,1,$2,$3,'pending',$4)`, [plan.id,chapter.index,chapter.title,chapter.summary])),
    sql.query(`INSERT INTO story_bibles (book_id,version,data) VALUES ($1,2,$2::jsonb)`, [plan.id,JSON.stringify(bible)]),
    sql.query(`INSERT INTO chapter_memories (book_id,canon,unresolved_hooks) VALUES ($1,$2::jsonb,$3::jsonb)`, [plan.id,JSON.stringify(compactCanon(bible)),JSON.stringify(bible.unresolved)]),
  ]);
}

export async function setBookFavorite(userId: string, bookId: string, favorite: boolean) {
  if (!hasDatabase()) return;
  const sql = sqlClient();
  if (favorite) await sql.query(`INSERT INTO favorites (user_id,book_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [userId,bookId]);
  else await sql.query(`DELETE FROM favorites WHERE user_id=$1 AND book_id=$2`, [userId,bookId]);
  const rows = await sql.query(`SELECT b.style_vector::text AS vector FROM favorites f JOIN books b ON b.id=f.book_id WHERE f.user_id=$1 ORDER BY f.created_at`, [userId]) as Array<{vector:string}>;
  if (rows.length === 0) {
    await sql.query(`DELETE FROM preference_profiles WHERE user_id=$1`, [userId]);
    return { favoriteCount: 0 };
  }
  let preference = Array(24).fill(0) as number[];
  for (const row of rows) {
    const vector = row.vector.replace(/[\[\]]/g, "").split(",").map(Number);
    preference = preference.some(Boolean) ? blendPreference(preference, vector) : normalizeVector(vector);
  }
  await sql.query(`INSERT INTO preference_profiles (user_id,style_vector,favorite_count,updated_at) VALUES ($1,$2::vector,$3,now()) ON CONFLICT(user_id) DO UPDATE SET style_vector=excluded.style_vector,favorite_count=excluded.favorite_count,updated_at=now()`, [userId,`[${preference.join(",")}]`,rows.length]);
  return { favoriteCount: rows.length };
}

export async function saveChapter(bookId: string, chapterIndex: number, content: string, summary: string, status: "complete" | "interrupted" = "complete") {
  if (!hasDatabase()) return;
  const sql = sqlClient();
  await sql.transaction([
    sql.query(`UPDATE chapters SET content=$3,summary=$4,status=$5,word_count=$6,updated_at=now() WHERE book_id=$1 AND chapter_index=$2`, [bookId,chapterIndex,content,summary,status,content.length]),
    sql.query(`UPDATE books SET current_words=(SELECT COALESCE(sum(word_count),0) FROM chapters WHERE book_id=$1),completed_chapters=(SELECT count(*) FROM chapters WHERE book_id=$1 AND status='complete'),updated_at=now() WHERE id=$1`, [bookId]),
  ]);
}

function parseStoryBible(value: unknown): StoryBible | null {
  if (!value) return null;
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return parsed && typeof parsed === "object" && "version" in parsed ? parsed as StoryBible : null;
  } catch { return null; }
}

function jsonStringList(value: unknown, fallback: string[]) {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string" && Boolean(item.trim()));
  if (typeof value === "string") {
    try { return jsonStringList(JSON.parse(value), fallback); } catch { return value ? [value] : fallback; }
  }
  return fallback;
}

/** Brings first-stage books into the new memory system on their next read. */
function bootstrapStoryBible(book: Record<string, unknown>, outline: unknown) {
  const chapterCount = [5, 10, 15, 20].includes(Number(book.chapter_count)) ? Number(book.chapter_count) as StoryDraft["chapterCount"] : 10;
  const lengthMode = ["short", "medium", "long", "serial"].includes(String(book.length_mode)) ? String(book.length_mode) as StoryDraft["lengthMode"] : "medium";
  const font = ["song", "wenkai", "source-serif"].includes(String(book.font)) ? String(book.font) as StoryDraft["font"] : "song";
  const draft: StoryDraft = {
    genres: jsonStringList(book.genres, ["都市情感"]), relationships: String(book.relationship ?? "无CP").split(/[·、/]/).filter(Boolean).slice(0, 2), dynamics: ["关系推进"], tone: "克制", perspective: "第三人称-限知", ending: "HE",
    protagonistA: String(book.protagonist_a ?? "主角甲"), protagonistB: String(book.protagonist_b ?? "主角乙"), coreElement: String(book.core_element ?? "核心事件"), customElements: [], lengthMode, chapterCount, font,
  };
  const chapters = Array.isArray(outline) ? outline.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object").map((item, index) => ({ index: Number(item.index) || index + 1, title: String(item.title ?? `第${index + 1}章`), summary: String(item.summary ?? "推进人物与关系状态") })) : [];
  const plan: BookPlan = {
    id: String(book.id), title: String(book.title), logline: String(book.logline ?? "人物被共同事件卷入新的选择"), worldRules: jsonStringList(book.world_rules, ["选择会留下后果"]), protagonistA: draft.protagonistA, protagonistB: draft.protagonistB, coreElement: draft.coreElement,
    outline: chapters.length ? chapters : Array.from({ length: chapterCount }, (_, index) => ({ index: index + 1, title: `第${index + 1}章`, summary: "推进人物与关系状态" })), styleVector: Array(24).fill(0),
  };
  return createInitialStoryBible(draft, plan);
}

/** Persists a compact canon after a completed chapter; chapter prose is never modified here. */
export async function updateStoryBibleAfterChapter(bookId: string, chapterIndex: number, content: string, summary: string) {
  if (!hasDatabase()) return null;
  const sql = sqlClient();
  const rows = await sql.query(`SELECT data FROM story_bibles WHERE book_id=$1`, [bookId]) as Array<{ data: unknown }>;
  const bible = parseStoryBible(rows[0]?.data);
  if (!bible) return null;
  const chapters = await sql.query(`SELECT chapter_index,title,summary FROM chapters WHERE book_id=$1 AND chapter_index=$2`, [bookId,chapterIndex]) as Array<{ chapter_index: number; title: string; summary: string }>;
  const chapter = chapters[0] ? { index: chapters[0].chapter_index, title: chapters[0].title, summary: summary || chapters[0].summary } : undefined;
  const updated = applyCompletedChapterToBible(bible, chapter, chapterIndex, content);
  await sql.transaction([
    sql.query(`UPDATE story_bibles SET data=$2::jsonb,version=2,updated_at=now() WHERE book_id=$1`, [bookId,JSON.stringify(updated)]),
    sql.query(`INSERT INTO chapter_memories (book_id,canon,unresolved_hooks,updated_at) VALUES ($1,$2::jsonb,$3::jsonb,now()) ON CONFLICT(book_id) DO UPDATE SET canon=excluded.canon,unresolved_hooks=excluded.unresolved_hooks,updated_at=now()`, [bookId,JSON.stringify(compactCanon(updated)),JSON.stringify(updated.unresolved)]),
  ]);
  return updated;
}

export async function getBookContext(userId: string, bookId: string, chapterIndex: number) {
  if (!hasDatabase()) return null;
  const sql = sqlClient();
  const books = await sql.query(`SELECT id,title,genres,relationship,protagonist_a,protagonist_b,core_element,logline,world_rules,length_mode,chapter_count,font FROM books WHERE id=$1 AND user_id=$2`, [bookId,userId]) as Array<Record<string, unknown>>;
  if (!books[0]) return null;
  const [chapters, bibles, memories, volumes] = await Promise.all([
    sql.query(`SELECT chapter_index,title,content,summary,status FROM chapters WHERE book_id=$1 AND chapter_index <= $2 ORDER BY chapter_index`, [bookId,chapterIndex]) as Promise<Array<Record<string, unknown>>>,
    sql.query(`SELECT data FROM story_bibles WHERE book_id=$1`, [bookId]),
    sql.query(`SELECT canon,unresolved_hooks FROM chapter_memories WHERE book_id=$1`, [bookId]),
    sql.query(`SELECT outline FROM book_volumes WHERE book_id=$1 AND volume_index=1`, [bookId]),
  ]);
  const bibleRows = bibles as Array<{ data: unknown }>;
  const memoryRows = memories as Array<{ canon: unknown; unresolved_hooks: unknown }>;
  const volumeRows = volumes as Array<{ outline: unknown }>;
  let storyBible = parseStoryBible(bibleRows[0]?.data);
  if (!storyBible) {
    storyBible = bootstrapStoryBible(books[0], volumeRows[0]?.outline);
    await sql.transaction([
      sql.query(`INSERT INTO story_bibles (book_id,version,data) VALUES ($1,2,$2::jsonb) ON CONFLICT(book_id) DO NOTHING`, [bookId,JSON.stringify(storyBible)]),
      sql.query(`INSERT INTO chapter_memories (book_id,canon,unresolved_hooks) VALUES ($1,$2::jsonb,$3::jsonb) ON CONFLICT(book_id) DO NOTHING`, [bookId,JSON.stringify(compactCanon(storyBible)),JSON.stringify(storyBible.unresolved)]),
    ]);
  }
  return { book: books[0], chapters, storyBible, continuityMemory: memoryRows[0] ?? null };
}

export async function listUserBooks(userId: string, filter: string) {
  if (!hasDatabase()) return [];
  const sql = sqlClient();
  const conditions = ["b.user_id=$1"];
  if (filter === "serial" || filter === "complete") conditions.push(`b.status='${filter}'`);
  if (filter === "favorite") conditions.push("f.user_id IS NOT NULL");
  return sql.query(`SELECT b.*, (f.user_id IS NOT NULL) AS favorite FROM books b LEFT JOIN favorites f ON f.book_id=b.id AND f.user_id=$1 WHERE ${conditions.join(" AND ")} ORDER BY b.updated_at DESC`, [userId]);
}

export async function getUserBook(userId: string, bookId: string) {
  if (!hasDatabase()) return null;
  const sql = sqlClient();
  const books = await sql.query(`SELECT b.*, (f.user_id IS NOT NULL) AS favorite FROM books b LEFT JOIN favorites f ON f.book_id=b.id AND f.user_id=$2 WHERE b.id=$1 AND b.user_id=$2`, [bookId,userId]) as Array<Record<string,unknown>>;
  if (!books[0]) return null;
  const chapters = await sql.query(`SELECT id,chapter_index,title,content,summary,status,word_count FROM chapters WHERE book_id=$1 ORDER BY volume_index,chapter_index`, [bookId]) as Array<Record<string,unknown>>;
  return {book:books[0],chapters};
}

export async function updateBookFont(userId:string,bookId:string,font:"song"|"wenkai"|"source-serif"){
  if(!hasDatabase())return true;
  const sql=sqlClient();
  const rows=await sql.query(`UPDATE books SET font=$3,updated_at=now() WHERE id=$1 AND user_id=$2 RETURNING id`,[bookId,userId,font]) as Array<{id:string}>;
  if(!rows[0])return false;
  await sql.query(`INSERT INTO profiles(user_id,preferred_font) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET preferred_font=excluded.preferred_font,updated_at=now()`,[userId,font]);
  return true;
}

export async function clearPreference(userId:string){
  if(!hasDatabase())return;
  const sql=sqlClient();
  await sql.query(`DELETE FROM preference_profiles WHERE user_id=$1`,[userId]);
}

export async function getStyleGuidance(userId:string){
  if(!hasDatabase())return [] as string[];
  const sql=sqlClient();
  const personalized=await sql.query(`SELECT b.logline,b.genres,b.relationship FROM books b WHERE b.user_id=$1 AND EXISTS(SELECT 1 FROM preference_profiles p WHERE p.user_id=$1) ORDER BY b.style_vector <=> (SELECT style_vector FROM preference_profiles WHERE user_id=$1) LIMIT 5`,[userId]) as Array<{logline:string;genres:string[];relationship:string}>;
  if(personalized.length)return personalized.map((row)=>`${Array.isArray(row.genres)?row.genres.join("、"):"原创"}；${row.relationship}；${row.logline}`);
  const presets=await sql.query(`SELECT name,description FROM style_presets ORDER BY code LIMIT 5`) as Array<{name:string;description:string}>;
  return presets.map((row)=>`${row.name}：${row.description}`);
}

export async function getBookExport(userId: string, bookId: string) {
  if (!hasDatabase()) return null;
  const sql = sqlClient();
  const books = await sql.query(`SELECT id,title FROM books WHERE id=$1 AND user_id=$2`, [bookId,userId]) as Array<{id:string;title:string}>;
  if (!books[0]) return null;
  const chapters = await sql.query(`SELECT chapter_index,title,content FROM chapters WHERE book_id=$1 AND status='complete' ORDER BY volume_index,chapter_index`, [bookId]) as Array<{chapter_index:number;title:string;content:string}>;
  return { book: books[0], chapters };
}
