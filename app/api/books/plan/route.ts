import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { consumeAiQuota, getStyleGuidance, persistBook } from "@/lib/db";
import { deepSeekJson, generationSystemPrompt, hasDeepSeek } from "@/lib/deepseek";
import { deterministicSafetyCheck } from "@/lib/content-safety";
import { planResponseSchema, storyDraftSchema } from "@/lib/schemas";
import { normalizeVector, sanitizeStoryDraft } from "@/lib/story";
import { captureServerEvent } from "@/lib/analytics";
import { isDemoMode } from "@/lib/runtime";
import type { StoryDraft } from "@/lib/types";
import type { z } from "zod";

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

function textSeed(value: string) {
  return [...value].reduce((seed, char) => ((seed * 31) + char.codePointAt(0)!) >>> 0, 7);
}

function shortName(value: string, fallback: string) {
  return (value.split(/[｜，,。；;\s]/)[0] || fallback).slice(0, 8);
}

/** A distinct, input-aware outline for the rare case that the provider is unavailable. */
function fastPlan(draft: StoryDraft) {
  const genre = draft.genres[0] ?? "古风";
  const anchor = draft.coreElement.trim() || "失踪线索";
  const anchorTag = anchor.replace(/[，。；、｜].*$/, "").slice(-5) || "谜团";
  const protagonistA = draft.protagonistA.trim() || "顾长安｜擅长观察细节的来客";
  const protagonistB = draft.protagonistB.trim() || "谢知微｜守着秘密的同行者";
  const a = shortName(protagonistA, "主角甲");
  const b = shortName(protagonistB, "主角乙");
  const relation = draft.relationships.filter((item) => item !== "无CP").join("、") || "同行关系";
  const custom = draft.customElements[0] || `${genre}旧地`;
  const beats = ["现身", "留痕", "试探", "失约", "对峙", "裂缝", "追踪", "换局", "守夜", "抉择", "回声", "迷航", "密约", "险渡", "证词", "暗门", "归处", "旧梦", "合局", "余波"];
  const actions = [
    `${a}在${custom}发现${anchorTag}的异常，决定暂不声张。`,
    `${b}带来相反的证据，两人第一次对线索产生分歧。`,
    `一名意外来客指出${anchorTag}曾被人刻意掩藏。`,
    `${a}为求证冒险越界，却让${b}被卷入代价。`,
    `两人借${relation}的默契设局，逼出一个关键反应。`,
    `新证据推翻先前判断，${anchorTag}的来处愈发可疑。`,
    `${b}独自追查留下破绽，${a}不得不改写原计划。`,
    `敌手抢先一步，迫使两人以失去某物换取线索。`,
    `沉默多时的证人开口，揭开一段被删去的往事。`,
    `${a}与${b}必须决定是否公开${anchorTag}背后的真相。`,
    `决定的余震扩散，旧盟友与新立场同时浮出水面。`,
    `线索指向错误终点，两人踏入一场精心布置的误导。`,
    `${b}交出一直隐瞒的部分记忆，关系被重新定义。`,
    `危机逼近，${a}以一次冒险换来短暂主动权。`,
    `被遗忘的记录补全拼图，真正的对手终于显影。`,
    `两人回到故事起点，在同一地点看见不同答案。`,
    `${anchorTag}的规则被破解，但新的代价随之出现。`,
    `最后的误会消散，必须选择留下、离开或并肩前行。`,
    `所有伏笔汇拢，双方在最不愿面对的处境中交锋。`,
    `这一卷收束在新的承诺里，并为下一段故事留下入口。`,
  ];
  const seed = textSeed(`${genre}|${anchor}|${protagonistA}|${protagonistB}`);
  return {
    title: `${anchorTag}·${genre}卷`.slice(0, 30),
    logline: `${a}与${b}因${anchor}相遇，在${relation}与真相之间不断改写各自的选择。`.slice(0, 160),
    worldRules: [`${anchorTag}每次出现都会留下新的代价。`, `${a}与${b}掌握的信息永远不能完全重合。`, `关于${anchorTag}的关键选择会改变两人的关系。`],
    protagonistA,
    protagonistB,
    coreElement: anchor,
    outline: Array.from({ length: draft.chapterCount }, (_, index) => ({
      index: index + 1,
      title: `${anchorTag}${beats[index]!}`.slice(0, 12),
      summary: actions[index]!,
    })),
    styleVector: normalizeVector(Array.from({ length: 24 }, (_, index) => .18 + ((seed + index * 37) % 71) / 100)),
  };
}

function conciseChapterTitle(value: string, genre: string, fallback: string) {
  const title = value
    .replace(/第\s*\d+\s*章/g, "")
    .replace(new RegExp(genre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), "")
    .replace(/^(本章|章节|故事|中的|里的|之)/, "")
    .replace(/[：:，,。！？!\s]/g, "")
    .trim();
  return (title.length > 8 ? title.slice(-8) : title) || fallback;
}

type ProviderPlan = z.infer<typeof planResponseSchema>;

function normalizeProviderPlan(result: ProviderPlan, draft: StoryDraft) {
  const backup = fastPlan(draft);
  const used = new Set<string>();
  const outline = Array.from({ length: draft.chapterCount }, (_, index) => {
    const source = result.outline[index];
    const fallback = backup.outline[index]!;
    let title = conciseChapterTitle(source?.title ?? "", draft.genres[0] ?? "", fallback.title);
    if (used.has(title)) title = `${title.slice(0, 6)}·${index + 1}`;
    used.add(title);
    return { index: index + 1, title, summary: (source?.summary?.trim().slice(0, 45) || fallback.summary) };
  });
  return {
    ...result,
    title: result.title.trim() || backup.title,
    logline: result.logline.trim() || backup.logline,
    protagonistA: result.protagonistA.trim() || backup.protagonistA,
    protagonistB: result.protagonistB.trim() || backup.protagonistB,
    coreElement: result.coreElement.trim() || backup.coreElement,
    worldRules: Array.from({ length: 3 }, (_, index) => result.worldRules[index]?.trim().slice(0, 30) || backup.worldRules[index]!),
    outline,
    styleVector: result.styleVector,
  };
}

export async function POST(request: Request) {
  const started = Date.now();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "请先登录后开始创作。" }, { status: 401 });
  const payload = await request.json().catch(() => null);
  const parsed = storyDraftSchema.safeParse(sanitizeStoryDraft(payload));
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
    result = !hasDeepSeek() && isDemoMode() ? demoPlan(parsed.data.chapterCount) : normalizeProviderPlan(await deepSeekJson([
      { role: "system", content: generationSystemPrompt() },
      { role: "user", content: `为以下原创小说设置生成精简全书规划：${JSON.stringify(parsed.data)}。抽象偏好仅参考倾向：${JSON.stringify(styleGuidance)}。只输出 JSON 字段 title、logline、worldRules、protagonistA、protagonistB、coreElement、outline、styleVector。必须补全两位主角和核心元素；outline 必须恰好 ${parsed.data.chapterCount} 章，每章只含 title、summary，title 为4到8字且不含题材前缀，summary 不超过45字；worldRules 恰好3条、每条不超过30字。styleVector 必须恰好24个0到1数字。不得借用已有小说角色和情节。` },
    ], planResponseSchema, 900, 9_200), parsed.data);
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
