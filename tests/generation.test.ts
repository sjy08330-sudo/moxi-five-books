import { describe, expect, it } from "vitest";
import { appendContinuation, decideGenerationEnd, hasNaturalEnding, MAX_AUTOMATIC_CONTINUATIONS } from "@/lib/generation";

describe("chapter generation completion guard", () => {
  it("never marks a sentence fragment as completed", () => {
    expect(decideGenerationEnd("stop", "沈青梧沉默了片刻，忽然笑了：\n\n“那就奇怪了。我碰")).toBe("interrupted");
  });

  it("requires both an explicit normal finish and a natural sentence ending", () => {
    expect(decideGenerationEnd("length", "雨停了。" )).toBe("interrupted");
    expect(decideGenerationEnd("stop", "雨停了。" )).toBe("completed");
    expect(hasNaturalEnding("他说：“明日再见。”")).toBe(true);
  });

  it("joins continuations without duplicating an exact overlap", () => {
    const previous = "沈青梧推开房门，看见桌上放着一封信。";
    const continued = "桌上放着一封信。信封上没有署名。";
    expect(appendContinuation(previous, continued)).toBe("沈青梧推开房门，看见桌上放着一封信。信封上没有署名。");
  });

  it("does not delete prose when no exact overlap exists", () => {
    expect(appendContinuation("他转身离开。", "风从巷口吹进来。" )).toBe("他转身离开。风从巷口吹进来。");
  });

  it("keeps automatic continuation attempts bounded", () => {
    expect(MAX_AUTOMATIC_CONTINUATIONS).toBe(3);
  });
});
