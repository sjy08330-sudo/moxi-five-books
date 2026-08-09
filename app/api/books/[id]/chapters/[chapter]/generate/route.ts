import { getCurrentUser } from "@/lib/auth/server";
import { consumeAiQuota, getBookContext, hasDatabase, saveChapter, updateStoryBibleAfterChapter } from "@/lib/db";
import { deepSeekStream, generationSystemPrompt, hasDeepSeek, longFormNarrativeContract } from "@/lib/deepseek";
import { deterministicSafetyCheck } from "@/lib/content-safety";
import { captureServerEvent } from "@/lib/analytics";
import { isDemoMode } from "@/lib/runtime";
import { appendContinuation, decideGenerationEnd } from "@/lib/generation";
import { formatStoryBibleForPrompt, planScene, type StoryBible } from "@/lib/story-bible";

// Netlify supports synchronous functions up to 60 seconds. Keeping this route
// at 55 seconds prevents our own timeout from cutting a provider stream mid-sentence.
export const maxDuration = 55;

const traceEnabled = process.env.NODE_ENV !== "production" && process.env.GENERATION_DEBUG_LOGS === "true";

function debugTail(value: string) {
  return value.slice(-100);
}

function traceGeneration(event: string, details: Record<string, unknown>) {
  if (!traceEnabled) return;
  console.info("[moxi-generation]", JSON.stringify({ event, ...details }));
}

function chapterTokenBudget() {
  const requested = Number(process.env.GENERATION_TEST_MAX_TOKENS);
  if (process.env.NODE_ENV !== "production" && Number.isFinite(requested) && requested >= 32 && requested <= 1400) return Math.floor(requested);
  return 1400;
}

const DEMO_TEXT = `雨丝斜斜地穿过青瓦，夜色浓得化不开。\n\n城南的长乐巷里，纸灯一盏盏亮起，又在风里摇晃。沈砚舟站在巷口，指尖捏着一封被雨水洇湿的信。墨迹晕开，唯有末尾一行小字尚能辨认——\n\n「戌时三刻，灯下见。」\n\n他抬眼望向巷深处那盏未熄的灯。灯影后的人影修长，似在等他，又似早已看穿他的迟疑。\n\n沈砚舟没有立刻回应。他记得三年前的那场大火，记得火场里那双没有再握住他的手，也记得此后每一个雨夜，这盏灯始终亮着。`;

function sse(data: object) { return `data: ${JSON.stringify(data)}\n\n`; }

function fallbackChapter(input: Record<string, unknown>, chapterIndex: number) {
  const book = (input.book && typeof input.book === "object" ? input.book : input) as Record<string, unknown>;
  const listed = Array.isArray(input.chapters) ? input.chapters : [];
  const stored = listed.find((item) => item && typeof item === "object" && Number((item as Record<string, unknown>).chapter_index) === chapterIndex) as Record<string, unknown> | undefined;
  const requested = (input.chapter ?? {}) as Record<string, unknown>;
  const chapterTitle = String(stored?.title ?? requested.title ?? `第${chapterIndex}章`);
  const summary = String(stored?.summary ?? requested.summary ?? "这一章会让人物的目标与关系发生变化。");
  const core = String(book.core_element ?? input.coreElement ?? "这条线索").slice(0, 42);
  const name = (value: unknown, fallback: string) => String(value ?? fallback).split(/[｜，,。；;\s]/)[0]?.slice(0, 8) || fallback;
  const a = name(book.protagonist_a ?? input.protagonistA, "主角甲");
  const b = name(book.protagonist_b ?? input.protagonistB, "主角乙");
  const scenes = ["清晨的训练馆", "雨后的旧街", "熄灯前的档案室", "散场后的看台", "无人值守的车站", "临时封锁的走廊", "风声最急的夜里", "人群散尽的大厅", "回到原点的门前", "黎明前的屋顶"];
  const evidence = ["被折起的记录", "一段被删改的影像", "来历不明的号码", "反复出现的时间", "不合常理的签名", "一张没有寄出的便条", "被人替换过的名单", "一句前后矛盾的证词", "暗处留下的脚印", "一份刻意缺页的档案"];
  const scene = scenes[(chapterIndex - 1) % scenes.length]!;
  const clue = evidence[(chapterIndex * 3 - 1) % evidence.length]!;
  const turn = chapterIndex % 3 === 1
    ? `${a}选择把${clue}交给${b}，却发现对方早已知道其中一部分。`
    : chapterIndex % 3 === 2
      ? `${b}提出一个看似合理的解释，${a}却从细节里听出了刻意回避。`
      : `两人不得不分头行动；等再次碰面时，谁也无法确认对方带回的是答案还是陷阱。`;
  return `${scene}里，${a}把目光停在${clue}上。它和${core}之间本不该有联系，却偏偏在${chapterTitle}这一刻被重新摆到眼前。\n\n${summary} ${turn}\n\n${a}没有立刻追问，只把能确认的细节逐一记下：出现的时间、离开的方向、以及那句被人轻轻带过的话。${b}站在一旁，先是沉默，随后指出了一个更麻烦的事实——他们以为在追查线索，线索也可能正在挑选他们。\n\n等两人离开${scene}时，原本无关紧要的${clue}已经变成下一步唯一的入口。远处传来新的动静，逼得他们必须立刻作出选择。`;
}

function compactGenerationContext(source: Record<string, unknown>, chapterIndex: number) {
  const chapters = Array.isArray(source.chapters) ? source.chapters.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object") : [];
  const current = chapters.find((chapter) => Number(chapter.chapter_index) === chapterIndex) ?? (source.chapter as Record<string, unknown> | undefined) ?? {};
  const storyBible = (source.storyBible && typeof source.storyBible === "object" ? source.storyBible : null) as StoryBible | null;
  const chapter = { index: chapterIndex, title: String(current.title ?? ""), summary: String(current.summary ?? "") };
  const scenePlan = storyBible ? planScene(storyBible, chapter, chapterIndex) : null;
  return {
    book: source.book ?? source,
    chapter,
    storyBible: formatStoryBibleForPrompt(storyBible),
    continuityMemory: source.continuityMemory ?? null,
    scenePlan,
    previousChapters: chapters.filter((chapter) => Number(chapter.chapter_index) < chapterIndex && chapter.status === "complete").slice(-2).map((chapter) => ({
      index: chapter.chapter_index, title: chapter.title, summary: chapter.summary, ending: String(chapter.content ?? "").slice(-1200),
    })),
    currentEnding: String(current.content ?? "").slice(-1800),
  };
}

export async function POST(request: Request, context: { params: Promise<{ id: string; chapter: string }> }) {
  const started = Date.now(); const encoder = new TextEncoder();
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "请先登录后继续创作。" }, { status: 401 });
  const { id, chapter } = await context.params; const chapterIndex = Number(chapter);
  if (!Number.isInteger(chapterIndex) || chapterIndex < 1 || chapterIndex > 200) return Response.json({ error: "章节序号无效。" }, { status: 400 });
  const input = await request.json();
  const generationId = request.headers.get("x-generation-id")?.slice(0, 96) || crypto.randomUUID();
  const continuationAttempt = Math.max(0, Number(request.headers.get("x-continuation-attempt") ?? 0) || 0);
  const safety = deterministicSafetyCheck(JSON.stringify(input));
  if (!safety.safe) return Response.json({ error: safety.reason }, { status: 422 });
  const databaseContext = await getBookContext(user.id,id,chapterIndex);
  const storedChapter = (databaseContext?.chapters as Array<Record<string, unknown>> | undefined)?.find((item) => Number(item.chapter_index) === chapterIndex);
  const plannedSummary = String(storedChapter?.summary ?? (input.chapter as Record<string, unknown> | undefined)?.summary ?? `第${chapterIndex}章推进人物、关系或世界状态`);
  const isResume = input.resume === true && storedChapter?.status === "interrupted" && String(storedChapter.content ?? "").trim().length > 0;
  const quota = isResume ? { allowed: true, resetAt: null } : await consumeAiQuota(user.id, user.accessTier);
  if (!quota.allowed) { await captureServerEvent(user.id,"quota_blocked",{kind:"ai"}); return Response.json({ error: "今日 AI 免费次数已用完，明日零点恢复。", code: "QUOTA_EXCEEDED", resetAt: quota.resetAt }, { status: 429 }); }
  if (hasDatabase() && !databaseContext) return Response.json({ error: "作品不存在或无权访问。" }, { status: 404 });
  traceGeneration("GENERATION START", { generationId, continuationAttempt, chapterId: storedChapter?.id ?? null, chapterNumber: chapterIndex, resume: isResume });

  const stream = new ReadableStream({
    async start(controller) {
      let complete = isResume ? String(storedChapter?.content ?? "") : "";
      let finalStatus: "complete" | "interrupted" = "interrupted";
      let chunkCount = 0;
      const send = (payload: object) => controller.enqueue(encoder.encode(sse(payload)));
      const saveAndTrace = async (content: string, summary: string, status: "complete" | "interrupted") => {
        traceGeneration("SAVE", { generationId, chapterNumber: chapterIndex, status, length: content.length, tail: debugTail(content) });
        const canonicalSummary = plannedSummary || summary;
        await saveChapter(id, chapterIndex, content, canonicalSummary, status);
        if (status === "complete") {
          const bible = await updateStoryBibleAfterChapter(id, chapterIndex, content, canonicalSummary);
          traceGeneration("STORY BIBLE", { generationId, chapterNumber: chapterIndex, updated: Boolean(bible), lastUpdatedChapter: bible?.continuity.last_updated_chapter ?? null, editorialNotes: bible?.continuity.editorial_notes.length ?? 0 });
        }
        if (traceEnabled && hasDatabase()) {
          const verified = await getBookContext(user.id, id, chapterIndex);
          const saved = (verified?.chapters as Array<Record<string, unknown>> | undefined)?.find((item) => Number(item.chapter_index) === chapterIndex);
          const savedContent = String(saved?.content ?? "");
          traceGeneration("DATABASE / STORAGE", { generationId, chapterNumber: chapterIndex, status: saved?.status ?? null, length: savedContent.length, tail: debugTail(savedContent) });
        }
      };
      send({ type: "start", generationId, continuationAttempt, chapter: chapterIndex, state: isResume ? "continuing" : "generating", resume: isResume });
      try {
        if (!hasDeepSeek() && isDemoMode()) {
          for (const piece of DEMO_TEXT.match(/[\s\S]{1,24}/g) ?? []) { complete += piece; send({ type: "delta", delta: piece }); await new Promise((resolve) => setTimeout(resolve, 16)); }
          await saveAndTrace(complete,"本章推进核心冲突，并更新人物关系与未解伏笔。","complete");
          finalStatus = "complete";
          send({ type: "completed", generationId, wordCount: complete.length, finishReason: "stop" });
        } else {
          const generationContext = compactGenerationContext((databaseContext ?? input) as Record<string, unknown>, chapterIndex);
          const providerController = new AbortController();
          const tokenBudget = chapterTokenBudget();
          const providerTimer = setTimeout(() => providerController.abort(), 50_000);
          let finishReason: string | null = null;
          let receivedDone = false;
          let rawContinuation = "";
          let emitted = false;
          const flushContinuation = () => {
            if (!rawContinuation) return;
            const merged = appendContinuation(complete, rawContinuation);
            const delta = merged.slice(complete.length);
            complete = merged;
            rawContinuation = "";
            emitted = true;
            if (delta) send({ type: "delta", delta });
          };
          try {
            const prompt = `${isResume ? "继续完成上一段被中断的原创小说正文。" : `创作原创小说第${chapterIndex}章正文。`}\n上下文：${JSON.stringify(generationContext)}\n规则：从当前正文末尾自然衔接；不重写标题、不复述已完成内容；保持人物、视角、时间线与情节一致；若中断在半句话，优先完成该句；推进本章的具体场景，并在真正完成时用自然收束。只输出正文，不要解释或 Markdown。`;
            traceGeneration("AI REQUEST", { generationId, provider: "deepseek", model: process.env.DEEPSEEK_MODEL ?? "deepseek-v4-flash", maxTokens: tokenBudget, promptLength: prompt.length });
            const upstream = await deepSeekStream([
              { role: "system", content: `${generationSystemPrompt()}\n\n${longFormNarrativeContract()}` },
              { role: "user", content: prompt },
            ], providerController.signal, tokenBudget);
            traceGeneration("AI RESPONSE", { generationId, providerStatus: upstream.status, contentType: upstream.headers.get("content-type") });
            if (!upstream.body) throw new Error("EMPTY_STREAM");
            const reader = upstream.body.getReader(); const decoder = new TextDecoder(); let buffer = "";
            const consumeEvent = (event: string) => {
              const data = event.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.replace(/^data:\s?/, "")).join("\n");
              if (!data) return;
              if (data === "[DONE]") { receivedDone = true; return; }
              try {
                const parsed = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>; finish_reason?: string | null };
                const choice = parsed.choices?.[0];
                if (choice?.finish_reason !== undefined && choice.finish_reason !== null) finishReason = choice.finish_reason;
                const delta = choice?.delta?.content;
                if (delta) {
                  chunkCount += 1;
                  traceGeneration("STREAM CHUNK", { generationId, chunkCount, chunkLength: delta.length, bufferedLength: complete.length + rawContinuation.length + delta.length, tail: debugTail(delta) });
                  rawContinuation += delta;
                  if (!emitted && rawContinuation.length >= 96) flushContinuation();
                  else if (emitted) flushContinuation();
                }
              } catch { traceGeneration("STREAM MALFORMED EVENT", { generationId, eventLength: event.length }); }
            };
            while (true) {
              const { value, done } = await reader.read(); if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const events = buffer.split("\n\n"); buffer = events.pop() ?? "";
              events.forEach(consumeEvent);
            }
            buffer += decoder.decode();
            if (buffer.trim()) consumeEvent(buffer);
          } catch (error) {
            const aborted = error instanceof Error && error.name === "AbortError";
            finishReason = aborted ? "timeout" : "stream_error";
          } finally { clearTimeout(providerTimer); }
          flushContinuation();
          traceGeneration("AI END", { generationId, finishReason, receivedDone, chunkCount, authoritativeBufferLength: complete.length, bufferTail: debugTail(complete) });
          if (!complete.trim()) {
            send({ type: "error", error: "本次没有收到可保存的正文，请稍后重试。" });
            return;
          }
          const outputSafety = deterministicSafetyCheck(complete);
          if (!outputSafety.safe) {
            await saveAndTrace(complete, "本章正文暂时中断，已保留已有内容，可从末尾继续完成。", "interrupted");
            send({ type: "error", error: "本章内容需要调整后才能继续展示，已保留此前生成的正文。", resume: true });
            return;
          }
          const state = decideGenerationEnd(receivedDone ? finishReason : null, complete);
          if (state === "completed") {
            await saveAndTrace(complete,"本章推进核心冲突，并更新人物关系与未解伏笔。","complete");
            finalStatus = "complete";
            send({ type: "completed", generationId, wordCount: complete.length, finishReason });
          } else {
            await saveAndTrace(complete,"本章正文暂时中断，已保留已有内容，可从末尾继续完成。","interrupted");
            send({ type: "interrupted", generationId, wordCount: complete.length, finishReason: finishReason ?? "unknown", resume: true });
          }
        }
        void captureServerEvent(user.id, finalStatus === "complete" ? "chapter_completed" : "chapter_interrupted", {latency_ms:Date.now()-started,chapter:chapterIndex,characters:complete.length});
      } catch {
        send({ type: "error", error: "网络波动或内容校验导致生成中断。已完成章节不会丢失。" });
        void captureServerEvent(user.id,"chapter_failed",{latency_ms:Date.now()-started,chapter:chapterIndex});
      } finally { controller.close(); }
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive" } });
}
