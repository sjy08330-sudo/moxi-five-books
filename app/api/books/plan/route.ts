import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { consumeAiQuota, getStyleGuidance, persistBook } from "@/lib/db";
import { deepSeekJson, generationSystemPrompt, hasDeepSeek, moderateContent } from "@/lib/deepseek";
import { deterministicSafetyCheck } from "@/lib/content-safety";
import { planResponseSchema, storyDraftSchema } from "@/lib/schemas";
import { normalizeVector } from "@/lib/story";
import { captureServerEvent } from "@/lib/analytics";
import { isDemoMode } from "@/lib/runtime";

function demoPlan(chapterCount: number) {
  const titles = ["夜雨寄灯","旧案重提","纸上玄机","风声鹤唳","同道相疑","长街问雪","局中之局","故人来信","真相将明","春灯照故人","山门旧约","雪夜孤舟","两难之间","灯火将熄","此心如故","暗潮回声","未寄之书","人间清醒","万山归路","长夜将明"];
  return {
    title: "春灯照故人", logline: "一封会在雨夜改写的旧信，让两位故人重返三年前未结的火案。",
    worldRules: ["旧信只在雨夜显出新字", "每次改写都会抹去一段见证者记忆", "真相必须由两位主角共同确认"],
    protagonistA: "沈砚舟｜提刑官，寡言而敏锐", protagonistB: "谢停云｜药铺掌柜，温和却藏着旧案", coreElement: "一封每逢雨夜便会改写内容的旧信",
    outline: Array.from({ length: chapterCount }, (_, index) => ({ index: index + 1, title: titles[index]!, summary: `第${index + 1}章推进旧案线索，并让两位主角的信任发生一次不可逆的变化。` })),
    styleVector: normalizeVector([.1,.9,.1,.68,.63,.55,.72,.6,.45,.7,.58,.42,.18,.68,.76,.74,.83,.8,.38,.42,.36,.53,.59,.86]),
  };
}

export async function POST(request: Request) {
  const started = Date.now();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "请先登录后开始创作。" }, { status: 401 });
  const parsed = storyDraftSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "创作设置不完整，请检查章节数与题材。" }, { status: 400 });
  const safety = deterministicSafetyCheck(JSON.stringify(parsed.data));
  if (!safety.safe) return NextResponse.json({ error: safety.reason }, { status: 422 });
  try {
    const inputModeration = await moderateContent(JSON.stringify(parsed.data), "input");
    if (!inputModeration.safe) return NextResponse.json({ error: "创作设置未通过内容安全审核，请调整后重试。" }, { status: 422 });
  } catch {
    return NextResponse.json({ error: "AI 审核服务暂时没有回应，请稍后重试。" }, { status: 502 });
  }
  const quota = await consumeAiQuota(user.id, user.accessTier);
  if (!quota.allowed) { await captureServerEvent(user.id,"quota_blocked",{kind:"ai"}); return NextResponse.json({ error: "今日 AI 免费次数已用完，明日零点恢复。", code: "QUOTA_EXCEEDED", resetAt: quota.resetAt }, { status: 429 }); }
  try {
    const styleGuidance=await getStyleGuidance(user.id);
    const result = !hasDeepSeek() && isDemoMode() ? demoPlan(parsed.data.chapterCount) : await deepSeekJson([
      { role: "system", content: generationSystemPrompt() },
      { role: "user", content: `为以下原创小说设置生成全书规划：${JSON.stringify(parsed.data)}。用户收藏推导出的抽象偏好（只参考倾向，不复用内容）：${JSON.stringify(styleGuidance)}。输出 JSON 字段 title、logline、worldRules、protagonistA、protagonistB、coreElement、outline、styleVector。用户本次显式设置优先于历史偏好。outline 必须恰好 ${parsed.data.chapterCount} 章，每章含 index/title/summary。styleVector 必须恰好24个0到1数字，依次表示第一人称、第三人称限知、全知、对白密度、短句、短段、场景节奏、世界观、专业细节、感官意象、抒情、幽默、现代梗、戏剧张力、悬念、感情主轴、慢热、关系推拉、群像、成长升级、动作、权谋、日常、情绪克制。不得借用任何已有小说角色和情节。` },
    ], planResponseSchema, 6000);
    const outputModeration = await moderateContent(JSON.stringify(result), "output");
    if (!outputModeration.safe) return NextResponse.json({ error: "本次设定未通过内容安全审核，请更换元素后重试。" }, { status: 422 });
    const plan = { ...result, id: crypto.randomUUID(), styleVector: normalizeVector(result.styleVector) };
    await persistBook(user.id, parsed.data, plan);
    await captureServerEvent(user.id,"plan_completed",{latency_ms:Date.now()-started,chapters:parsed.data.chapterCount});
    return NextResponse.json({ ...plan, quota });
  } catch {
    await captureServerEvent(user.id,"plan_failed",{latency_ms:Date.now()-started});
    return NextResponse.json({ error: "大纲生成失败，请稍后重试；你的设置已保留。" }, { status: 502 });
  }
}
