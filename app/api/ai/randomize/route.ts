import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { consumeAiQuota } from "@/lib/db";
import { deepSeekJson, generationSystemPrompt, hasDeepSeek } from "@/lib/deepseek";
import { deterministicSafetyCheck } from "@/lib/content-safety";
import { randomResponseSchema, storyDraftSchema } from "@/lib/schemas";
import { isDemoMode } from "@/lib/runtime";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "请先登录后再随机生成。" }, { status: 401 });
  const body = await request.json();
  const parsed = storyDraftSchema.safeParse(body.draft);
  if (!parsed.success) return NextResponse.json({ error: "抽签设置不完整。" }, { status: 400 });
  const safety = deterministicSafetyCheck(JSON.stringify(parsed.data));
  if (!safety.safe) return NextResponse.json({ error: safety.reason }, { status: 422 });
  const quota = await consumeAiQuota(user.id, user.accessTier);
  if (!quota.allowed) return NextResponse.json({ error: "今日 AI 免费次数已用完，明日零点恢复。", code: "QUOTA_EXCEEDED", resetAt: quota.resetAt }, { status: 429 });
  if (!hasDeepSeek() && isDemoMode()) return NextResponse.json({ protagonistA: "沈砚舟｜提刑官，寡言而敏锐", protagonistB: "谢停云｜药铺掌柜，温和却藏着旧案", coreElement: "一封每逢雨夜便会改写内容的旧信" });
  try {
    const result = await deepSeekJson([
      { role: "system", content: generationSystemPrompt() },
      { role: "user", content: `这是一次有抽卡惊喜感但逻辑自洽的故事设定。根据 ${JSON.stringify(parsed.data)} 生成两位主角和一个核心元素。只输出 JSON：protagonistA、protagonistB、coreElement。` },
    ], randomResponseSchema, 800);
    return NextResponse.json({ ...result, quota });
  } catch { return NextResponse.json({ error: "抽签未成，请稍后再试。" }, { status: 502 }); }
}
