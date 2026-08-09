export type ServerEvent = "plan_completed" | "plan_failed" | "chapter_completed" | "chapter_interrupted" | "chapter_failed" | "quota_blocked" | "favorite_changed";

export async function captureServerEvent(userId: string, event: ServerEvent, properties: Record<string, string | number | boolean> = {}) {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";
  if (!key) return;
  await fetch(`${host}/capture/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ api_key: key, event, distinct_id: userId, properties }) }).catch(() => undefined);
}
