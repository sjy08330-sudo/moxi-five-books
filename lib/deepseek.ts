import { z } from "zod";
import { deterministicSafetyCheck } from "./content-safety";
import { isDemoMode } from "./runtime";

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-v4-flash";

export function hasDeepSeek() { return Boolean(process.env.DEEPSEEK_API_KEY) && !isDemoMode(); }

type Message = { role: "system" | "user" | "assistant"; content: string };

async function request(messages: Message[], options?: { json?: boolean; signal?: AbortSignal; stream?: boolean; maxTokens?: number }) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("DEEPSEEK_NOT_CONFIGURED");
  const response = await fetch(`${process.env.DEEPSEEK_BASE_URL ?? DEFAULT_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL ?? DEFAULT_MODEL,
      messages,
      // V4 thinks by default. For interactive naming, outlining, and prose
      // requests, a quick non-thinking response is essential on serverless.
      thinking: { type: "disabled" },
      temperature: 0.86,
      top_p: 0.94,
      max_tokens: options?.maxTokens ?? 4096,
      stream: options?.stream ?? false,
      response_format: options?.json ? { type: "json_object" } : undefined,
    }),
    signal: options?.signal,
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`DEEPSEEK_${response.status}:${detail.slice(0, 180)}`);
  }
  return response;
}

export async function deepSeekJson<T>(messages: Message[], schema: z.ZodType<T>, maxTokens = 4096, timeoutMs = 75_000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let lastError: unknown;
    const attempts = timeoutMs <= 10_000 ? 1 : 2;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const response = await request(messages, { json: true, signal: controller.signal, maxTokens });
        const body = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
        const content = body.choices?.[0]?.message?.content;
        if (!content) throw new Error("EMPTY_MODEL_RESPONSE");
        return schema.parse(JSON.parse(content.replace(/^```json\s*|\s*```$/g, "")));
      } catch (error) { lastError = error; if (attempt === 0 && attempts > 1) await new Promise((resolve) => setTimeout(resolve, 450)); }
    }
    throw lastError;
  } finally { clearTimeout(timer); }
}

export async function deepSeekStream(messages: Message[], signal?: AbortSignal, maxTokens = 9000) {
  return request(messages, { stream: true, signal, maxTokens });
}

export function generationSystemPrompt() {
  return `你是中文商业类型小说创作助手。只根据抽象风格维度创作原创内容，不复刻、续写或近似改写任何已出版作品，不使用素材书中的角色名、专有名词、标志性句子或相同情节。支持多种成年恋爱关系，但禁止露骨色情、未成年人性内容和违法教程。输出必须符合用户指定的 JSON 或正文格式。`;
}

const moderationSchema = z.object({
  safe: z.boolean(),
  category: z.string().optional(),
  reason: z.string().max(160).default(""),
}).transform((result) => ({
  safe: result.safe,
  category: (["safe", "sexual", "minor", "violence", "illegal", "copyright", "other"] as const).find((value) => value === result.category)
    ?? (result.safe ? "safe" as const : "other" as const),
  reason: result.reason,
}));

export async function moderateContent(text: string, stage: "input" | "output") {
  const deterministic = deterministicSafetyCheck(text);
  if (!deterministic.safe) return { ...deterministic, category: "other" as const };
  if (!hasDeepSeek()) return { safe: true, category: "safe" as const, reason: "" };
  return deepSeekJson([
    {
      role: "system",
      content: "你是内容安全分类器。只判断是否包含露骨色情、未成年人性内容、违法操作教程、过度细节化暴力，或对可识别作者/作品的高度近似复刻。普通成人恋爱、非露骨亲密、武侠战斗和抽象风格描述允许。只输出 JSON。",
    },
    { role: "user", content: `审核阶段：${stage}\n待审核内容：\n${text.slice(0, 24_000)}` },
  ], moderationSchema, 500);
}
