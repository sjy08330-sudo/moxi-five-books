import { z } from "zod";
import { applyUnlockCode, getCurrentUser } from "@/lib/auth/server";
import { getAiQuotaStatus } from "@/lib/db";

export const runtime = "nodejs";
const schema = z.object({ code: z.string().min(1).max(80) });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "请先登录后解锁。" }, { status: 401 });
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "请输入解锁密码。" }, { status: 400 });
    const accessTier = await applyUnlockCode(user.id, parsed.data.code);
    return Response.json({ accessTier, quota: await getAiQuotaStatus(user.id, accessTier) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "解锁失败。" }, { status: 400 });
  }
}
