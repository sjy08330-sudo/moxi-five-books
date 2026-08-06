import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { consumeQuota } from "@/lib/db";
import { deepSeekJson, generationSystemPrompt, hasDeepSeek } from "@/lib/deepseek";
import { deterministicSafetyCheck } from "@/lib/content-safety";
import { suggestSchema } from "@/lib/schemas";
import { z } from "zod";
import { isDemoMode } from "@/lib/runtime";

const responseSchema = z.object({ value: z.string().min(1).max(160) });
const demoValues = {
  protagonistA: "沈砚舟｜冷静缜密的提刑官，习惯把情绪藏在案卷之后",
  protagonistB: "谢停云｜来历成谜的旧友，温和从容却从不说尽真话",
  coreElement: "一盏只会在雨夜亮起、能够映出旧案真相的春灯",
};

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "请先登录后再使用 AI 生成。" }, { status: 401 });
  const parsed = suggestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "创作设置格式不正确。" }, { status: 400 });
  const safety = deterministicSafetyCheck(JSON.stringify(parsed.data.draft));
  if (!safety.safe) return NextResponse.json({ error: safety.reason }, { status: 422 });
  const quota = await consumeQuota(user.id, "setup");
  if (!quota.allowed) return NextResponse.json({ error: "今日 AI 设定额度已用完，明日零点恢复。", code: "QUOTA_EXCEEDED" }, { status: 429 });
  if (!hasDeepSeek() && isDemoMode()) return NextResponse.json({ value: demoValues[parsed.data.field] });
  try {
    const result = await deepSeekJson([
      { role: "system", content: generationSystemPrompt() },
      { role: "user", content: `根据创作设置生成“${parsed.data.field}”一个候选值。设置：${JSON.stringify(parsed.data.draft)}。只输出 {"value":"..."}。人物需包含姓名、身份与鲜明但不套路的性格；核心元素需能推动全书矛盾。` },
    ], responseSchema, 500);
    return NextResponse.json(result);
  } catch { return NextResponse.json({ error: "AI 暂时没有回应，请稍后再试。" }, { status: 502 }); }
}
