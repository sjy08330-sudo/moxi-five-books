import { createNeonAuth } from "@neondatabase/auth/next/server";
import { isAuthRequired, isDemoMode } from "@/lib/runtime";

let authInstance: ReturnType<typeof createNeonAuth> | null = null;

export function getNeonAuth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!baseUrl || !secret) return null;
  authInstance ??= createNeonAuth({ baseUrl, cookies: { secret }, logLevel: "warn" });
  return authInstance;
}

export async function getCurrentUser() {
  if (isDemoMode() || !isAuthRequired()) {
    return { id: "demo-user", name: "试墨人", email: "demo@moxi.local" };
  }
  const auth = getNeonAuth();
  if (!auth) {
    return null;
  }
  const result = await auth.getSession();
  return result.data?.user ?? null;
}
