import { describe, expect, it } from "vitest";
import { assistQuotaStatus, quotaLimit } from "@/lib/db";

describe("AI usage tiers", () => {
  it("gives normal users three uses", () => expect(quotaLimit("free")).toBe(3));
  it("gives code-upgraded users five uses", () => expect(quotaLimit("five")).toBe(5));
  it("keeps owner-tier users unlimited", () => expect(quotaLimit("unlimited")).toBeNull());
  it("keeps character and element suggestions independent and unlimited", () => {
    expect(assistQuotaStatus()).toMatchObject({ allowed: true, limit: null, remaining: null, kind: "assist" });
  });
});
