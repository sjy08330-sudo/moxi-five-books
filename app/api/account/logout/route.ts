import { logoutAccount } from "@/lib/auth/server";

export const runtime = "nodejs";
export async function POST() {
  await logoutAccount();
  return Response.json({ ok: true });
}
