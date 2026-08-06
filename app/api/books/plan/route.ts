import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { consumeAiQuota, getStyleGuidance, persistBook } from "@/lib/db";
import { deepSeekJson, generationSystemPrompt, hasDeepSeek } from "@/lib/deepseek";
import { deterministicSafetyCheck } from "@/lib/content-safety";
import { planResponseSchema, storyDraftSchema } from "@/lib/schemas";
import { normalizeVector } from "@/lib/story";
import { captureServerEvent } from "@/lib/analytics";
import { isDemoMode } from "@/lib/runtime";
import type { StoryDraft } from "@/lib/types";

export const maxDuration = 10;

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

function fastPlan(draft: StoryDraft) {
  const chapterTitles = ["初见端倪", "旧事浮现", "误会横生", "暗线交错", "风雨同舟", "真相近前", "人心两难", "局中反转", "长夜将明", "灯火相逢", "山门旧约", "雪夜孤舟", "两难之间", "灯火将熄", "此心如故", "暗潮回声", "未寄之书", "人间清醒", "万山归路", "长夜将明"];
  const genre = draft.genres[0] ?? "古风";
  const anchor = draft.coreElement.trim() || "一件来历不明的旧物";
  const protagonistA = draft.protagonistA.trim() || "顾长安｜擅长观察细节的异乡来客";
  const protagonistB = draft.protagonistB.trim() || "谢知微｜守着秘密却愿意同行的故人";
  return {
    title: `${genre}·${anchor.replace(/[，。；、｜].*$/, "").slice(0, 12)}`.slice(0, 30),
    logline: `围绕${anchor}展开的${genre}故事，让两位主角在一次次选择中靠近真相。`.slice(0, 160),
    worldRules: ["每一条线索都需要付出代价才能换取。", "人物关系的变化会反过来影响主线判断。", "真相要由主角亲自选择是否揭开。"],
    protagonistA,
    protagonistB,
    coreElement: anchor,
    outline: Array.from({ length: draft.chapterCount }, (_, index) => ({
      index: index + 1,
      title: chapterTitles[index]!,
      summary: `围绕${anchor}推进一层新线索，让主角的目标、关系或处境发生一次明确变化。`,
    })),
    styleVector: normalizeVector([.15,.8,.1,.6,.58,.5,.7,.58,.45,.65,.55,.38,.12,.66,.72,.7,.72,.7,.42,.48,.38,.46,.55,.8]),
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
  const [quota, styleGuidance] = await Promise.all([
    consumeAiQuota(user.id, user.accessTier),
    getStyleGuidance(user.id),
  ]);
  if (!quota.allowed) { await captureServerEvent(user.id,"quota_blocked",{kind:"ai"}); return NextResponse.json({ error: "今日 AI 免费次数已用完，明日零点恢复。", code: "QUOTA_EXCEEDED", resetAt: quota.resetAt }, { status: 429 }); }
  let result;
  let fallback = false;
  try {
    result = !hasDeepSeek() && isDemoMode() ? demoPlan(parsed.data.chapterCount) : await deepSeekJson([
      { role: "system", content: generationSystemPrompt() },
      { role: "user", content: `为以下原创小说设置生成精简全书规划：${JSON.stringify(parsed.data)}。抽象偏好仅参考倾向：${JSON.stringify(styleGuidance)}。只输出 JSON 字段 title、logline、worldRules、protagonistA、protagonistB、coreElement、outline、styleVector。outline 必须恰好 ${parsed.data.chapterCount} 章，每章 title 不超过12字、summary 不超过45字；worldRules 恰好3条、每条不超过30字。styleVector 必须恰好24个0到1数字。不得借用已有小说角色和情节。` },
    ], planResponseSchema, 1600, 8_000);
    if (!deterministicSafetyCheck(JSON.stringify(result)).safe) throw new Error("UNSAFE_OUTPUT");
  } catch {
    fallback = true;
    result = fastPlan(parsed.data);
  }
  try {
    const plan = { ...result, id: crypto.randomUUID(), styleVector: normalizeVector(result.styleVector) };
    await persistBook(user.id, parsed.data, plan);
    await captureServerEvent(user.id,"plan_completed",{latency_ms:Date.now()-started,chapters:parsed.data.chapterCount});
    return NextResponse.json({ ...plan, quota, fallback });
  } catch {
    await captureServerEvent(user.id,"plan_failed",{latency_ms:Date.now()-started});
    return NextResponse.json({ error: "作品暂时无法保存，请稍后重试；你的设置已保留。" }, { status: 502 });
  }
}
