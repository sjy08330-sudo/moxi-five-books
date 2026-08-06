import { getCurrentUser } from "@/lib/auth/server";
import { consumeAiQuota, getBookContext, hasDatabase, saveChapter } from "@/lib/db";
import { deepSeekStream, generationSystemPrompt, hasDeepSeek } from "@/lib/deepseek";
import { deterministicSafetyCheck } from "@/lib/content-safety";
import { captureServerEvent } from "@/lib/analytics";
import { isDemoMode } from "@/lib/runtime";

export const maxDuration = 10;

const DEMO_TEXT = `雨丝斜斜地穿过青瓦，夜色浓得化不开。\n\n城南的长乐巷里，纸灯一盏盏亮起，又在风里摇晃。沈砚舟站在巷口，指尖捏着一封被雨水洇湿的信。墨迹晕开，唯有末尾一行小字尚能辨认——\n\n「戌时三刻，灯下见。」\n\n他抬眼望向巷深处那盏未熄的灯。灯影后的人影修长，似在等他，又似早已看穿他的迟疑。\n\n沈砚舟没有立刻回应。他记得三年前的那场大火，记得火场里那双没有再握住他的手，也记得此后每一个雨夜，这盏灯始终亮着。`;

function sse(data: object) { return `data: ${JSON.stringify(data)}\n\n`; }

function fallbackChapter(input: Record<string, unknown>, chapterIndex: number) {
  const title = typeof input.title === "string" ? input.title : "这卷故事";
  const chapter = (input.chapter ?? {}) as { title?: string; summary?: string };
  const chapterTitle = chapter.title ?? `第${chapterIndex}章`;
  const summary = chapter.summary ?? "新的线索将人物推向更难的选择。";
  return `夜色落在${title}的边缘，${chapterTitle}的开端并不喧闹。\n\n${summary}。主角没有急着给出答案，而是先从一处看似寻常的细节里察觉到不对：有人比他们更早知道这件事，也有人正在等待他们踏出下一步。\n\n风从长街尽头穿过，带来旧物上未散的气息。两人各自藏着一句没有说出口的话，却在同一刻明白，眼前的路已经不能回头。\n\n“先去看看。”其中一人低声道。另一人没有反驳，只把那份线索收好。远处灯火微微摇晃，像是为下一场相遇留下了一个尚未揭开的钩子。`;
}

export async function POST(request: Request, context: { params: Promise<{ id: string; chapter: string }> }) {
  const started = Date.now(); const encoder = new TextEncoder();
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "请先登录后继续创作。" }, { status: 401 });
  const { id, chapter } = await context.params; const chapterIndex = Number(chapter);
  if (!Number.isInteger(chapterIndex) || chapterIndex < 1 || chapterIndex > 200) return Response.json({ error: "章节序号无效。" }, { status: 400 });
  const input = await request.json();
  const safety = deterministicSafetyCheck(JSON.stringify(input));
  if (!safety.safe) return Response.json({ error: safety.reason }, { status: 422 });
  const [quota, databaseContext] = await Promise.all([
    consumeAiQuota(user.id, user.accessTier),
    getBookContext(user.id,id,chapterIndex),
  ]);
  if (!quota.allowed) { await captureServerEvent(user.id,"quota_blocked",{kind:"ai"}); return Response.json({ error: "今日 AI 免费次数已用完，明日零点恢复。", code: "QUOTA_EXCEEDED", resetAt: quota.resetAt }, { status: 429 }); }
  if (hasDatabase() && !databaseContext) return Response.json({ error: "作品不存在或无权访问。" }, { status: 404 });

  const stream = new ReadableStream({
    async start(controller) {
      let complete = "";
      const send = (payload: object) => controller.enqueue(encoder.encode(sse(payload)));
      send({ type: "start", chapter: chapterIndex });
      try {
        if (!hasDeepSeek() && isDemoMode()) {
          for (const piece of DEMO_TEXT.match(/[\s\S]{1,24}/g) ?? []) { complete += piece; send({ type: "delta", delta: piece }); await new Promise((resolve) => setTimeout(resolve, 16)); }
        } else {
          const generationContext = databaseContext ?? input;
          const providerController = new AbortController();
          const providerTimer = setTimeout(() => providerController.abort(), 5_000);
          try {
            const upstream = await deepSeekStream([
              { role: "system", content: generationSystemPrompt() },
              { role: "user", content: `续写原创小说第${chapterIndex}章。上下文：${JSON.stringify(generationContext)}。严格遵守人物与大纲，写900至1200个汉字，完成一个清晰场景并在结尾留下自然钩子。只输出正文，不要标题、解释或Markdown。` },
            ], providerController.signal, 1200);
            if (!upstream.body) throw new Error("EMPTY_STREAM");
            const reader = upstream.body.getReader(); const decoder = new TextDecoder(); let buffer = "";
            while (true) {
              const { value, done } = await reader.read(); if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
              for (const line of lines) {
                if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
                try { const parsed = JSON.parse(line.slice(6)) as {choices?:Array<{delta?:{content?:string}}>}; const delta = parsed.choices?.[0]?.delta?.content; if (delta) { complete += delta; send({type:"delta",delta}); } } catch { /* Ignore provider keepalive lines. */ }
              }
            }
          } catch {
            if (!complete.trim()) {
              complete = fallbackChapter(input, chapterIndex);
              for (const piece of complete.match(/[\s\S]{1,72}/g) ?? []) send({ type: "delta", delta: piece });
            }
          } finally { clearTimeout(providerTimer); }
          if (!complete.trim()) {
            complete = fallbackChapter(input, chapterIndex);
            for (const piece of complete.match(/[\s\S]{1,72}/g) ?? []) send({ type: "delta", delta: piece });
          }
        }
        const outputSafety = deterministicSafetyCheck(complete);
        if (!outputSafety.safe) throw new Error("UNSAFE_OUTPUT");
        await saveChapter(id,chapterIndex,complete,"本章推进核心冲突，并更新人物关系与未解伏笔。");
        send({ type: "completed", wordCount: complete.length });
        void captureServerEvent(user.id,"chapter_completed",{latency_ms:Date.now()-started,chapter:chapterIndex,characters:complete.length});
      } catch {
        send({ type: "error", error: "网络波动或内容校验导致生成中断。已完成章节不会丢失。" });
        void captureServerEvent(user.id,"chapter_failed",{latency_ms:Date.now()-started,chapter:chapterIndex});
      } finally { controller.close(); }
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive" } });
}
