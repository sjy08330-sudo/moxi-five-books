import { getCurrentUser } from "@/lib/auth/server";
import { consumeAiQuota, getBookContext, hasDatabase, saveChapter } from "@/lib/db";
import { deepSeekStream, generationSystemPrompt, hasDeepSeek, moderateContent } from "@/lib/deepseek";
import { deterministicSafetyCheck } from "@/lib/content-safety";
import { captureServerEvent } from "@/lib/analytics";
import { isDemoMode } from "@/lib/runtime";

const DEMO_TEXT = `雨丝斜斜地穿过青瓦，夜色浓得化不开。\n\n城南的长乐巷里，纸灯一盏盏亮起，又在风里摇晃。沈砚舟站在巷口，指尖捏着一封被雨水洇湿的信。墨迹晕开，唯有末尾一行小字尚能辨认——\n\n「戌时三刻，灯下见。」\n\n他抬眼望向巷深处那盏未熄的灯。灯影后的人影修长，似在等他，又似早已看穿他的迟疑。\n\n沈砚舟没有立刻回应。他记得三年前的那场大火，记得火场里那双没有再握住他的手，也记得此后每一个雨夜，这盏灯始终亮着。`;

function sse(data: object) { return `data: ${JSON.stringify(data)}\n\n`; }

export async function POST(request: Request, context: { params: Promise<{ id: string; chapter: string }> }) {
  const started = Date.now(); const encoder = new TextEncoder();
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "请先登录后继续创作。" }, { status: 401 });
  const { id, chapter } = await context.params; const chapterIndex = Number(chapter);
  if (!Number.isInteger(chapterIndex) || chapterIndex < 1 || chapterIndex > 200) return Response.json({ error: "章节序号无效。" }, { status: 400 });
  const input = await request.json();
  const safety = deterministicSafetyCheck(JSON.stringify(input));
  if (!safety.safe) return Response.json({ error: safety.reason }, { status: 422 });
  try {
    const inputModeration = await moderateContent(JSON.stringify(input), "input");
    if (!inputModeration.safe) return Response.json({ error: "续写要求未通过内容安全审核，请调整后重试。" }, { status: 422 });
  } catch {
    return Response.json({ error: "AI 审核服务暂时没有回应，请稍后重试。" }, { status: 502 });
  }
  const quota = await consumeAiQuota(user.id, user.accessTier);
  if (!quota.allowed) { await captureServerEvent(user.id,"quota_blocked",{kind:"ai"}); return Response.json({ error: "今日 AI 免费次数已用完，明日零点恢复。", code: "QUOTA_EXCEEDED", resetAt: quota.resetAt }, { status: 429 }); }
  const databaseContext = await getBookContext(user.id,id,chapterIndex);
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
          const upstream = await deepSeekStream([
            { role: "system", content: generationSystemPrompt() },
            { role: "user", content: `续写原创小说第${chapterIndex}章。上下文：${JSON.stringify(generationContext)}。要求：严格遵守大纲与人物状态；延续已建立的抽象节奏和情绪特征但不模仿具体作者；2500至5000个汉字；有完整场景推进并在章末留下自然钩子；只输出章节正文，不要标题、解释或Markdown。` },
          ], request.signal);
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
        }
        const outputSafety = deterministicSafetyCheck(complete);
        if (!outputSafety.safe) throw new Error("UNSAFE_OUTPUT");
        const outputModeration = await moderateContent(complete, "output");
        if (!outputModeration.safe) throw new Error("UNSAFE_OUTPUT");
        await saveChapter(id,chapterIndex,complete,"本章推进核心冲突，并更新人物关系与未解伏笔。");
        send({ type: "completed", wordCount: complete.length });
        await captureServerEvent(user.id,"chapter_completed",{latency_ms:Date.now()-started,chapter:chapterIndex,characters:complete.length});
      } catch {
        send({ type: "error", error: "网络波动或内容校验导致生成中断。已完成章节不会丢失。" });
        await captureServerEvent(user.id,"chapter_failed",{latency_ms:Date.now()-started,chapter:chapterIndex});
      } finally { controller.close(); }
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive" } });
}
