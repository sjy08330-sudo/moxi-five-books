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
          const providerTimer = setTimeout(() => providerController.abort(), 8_100);
          try {
            const upstream = await deepSeekStream([
              { role: "system", content: generationSystemPrompt() },
              { role: "user", content: `续写原创小说第${chapterIndex}章。上下文：${JSON.stringify(generationContext)}。本章必须围绕当前章节标题与摘要推进，和已完成章节在场景、冲突、线索、开头句式上明显不同；不要复述前章。写700至900个汉字，完成一个具体场景、发生一次不可逆变化，并以自然钩子收束。只输出正文，不要标题、解释或Markdown。` },
            ], providerController.signal, 1000);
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
              complete = fallbackChapter(generationContext as Record<string, unknown>, chapterIndex);
              for (const piece of complete.match(/[\s\S]{1,72}/g) ?? []) send({ type: "delta", delta: piece });
            }
          } finally { clearTimeout(providerTimer); }
          if (!complete.trim()) {
            complete = fallbackChapter(generationContext as Record<string, unknown>, chapterIndex);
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
