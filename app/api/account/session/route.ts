import { getCurrentUser } from "@/lib/auth/server";
import { getAiQuotaStatus } from "@/lib/db";

export const runtime = "nodejs";
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ user: null, quota: null });
  return Response.json({ user, quota: await getAiQuotaStatus(user.id, user.accessTier) });
}
