import { neon } from "@neondatabase/serverless";
import { blendPreference, normalizeVector } from "./story";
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
  await sql.transaction([
    sql.query(`INSERT INTO books (id,user_id,title,status,genres,relationship,length_mode,chapter_count,target_words,font,protagonist_a,protagonist_b,core_element,logline,world_rules,style_vector)
      VALUES ($1,$2,$3,'serial',$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15::vector)`,
      [plan.id,userId,plan.title,JSON.stringify(draft.genres),draft.relationships.join(" · "),draft.lengthMode,draft.chapterCount,({short:2000,medium:3500,long:5000,serial:4500}[draft.lengthMode])*draft.chapterCount,draft.font,plan.protagonistA,plan.protagonistB,plan.coreElement,plan.logline,JSON.stringify(plan.worldRules),vector]),
    sql.query(`INSERT INTO book_volumes (book_id,volume_index,title,chapter_count,outline) VALUES ($1,1,'第一卷',$2,$3::jsonb)`, [plan.id,draft.chapterCount,JSON.stringify(plan.outline)]),
    ...plan.outline.map((chapter) => sql.query(`INSERT INTO chapters (book_id,volume_index,chapter_index,title,status,summary) VALUES ($1,1,$2,$3,'pending',$4)`, [plan.id,chapter.index,chapter.title,chapter.summary])),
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

export async function getBookContext(userId: string, bookId: string, chapterIndex: number) {
  if (!hasDatabase()) return null;
  const sql = sqlClient();
  const books = await sql.query(`SELECT id,title,genres,relationship,protagonist_a,protagonist_b,core_element,logline,world_rules FROM books WHERE id=$1 AND user_id=$2`, [bookId,userId]) as Array<Record<string, unknown>>;
  if (!books[0]) return null;
  const chapters = await sql.query(`SELECT chapter_index,title,content,summary,status FROM chapters WHERE book_id=$1 AND chapter_index <= $2 ORDER BY chapter_index`, [bookId,chapterIndex]) as Array<Record<string, unknown>>;
  return { book: books[0], chapters };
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
