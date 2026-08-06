"use client";

type ProductEvent = "random_completed" | "ai_field_completed" | "plan_started" | "unlock_applied" | "mobile_page_swiped" | "favorite_toggled" | "font_changed" | "book_exported";

export function captureProductEvent(event: ProductEvent, properties: Record<string, string | number | boolean> = {}) {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return;
  void import("posthog-js").then(({ default: posthog }) => posthog.capture(event, properties)).catch(() => undefined);
}
