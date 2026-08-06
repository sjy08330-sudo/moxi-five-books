import { NextResponse } from "next/server";
import { z } from "zod";
import { registerAccount } from "@/lib/auth/server";

export const runtime = "nodejs";
const schema = z.object({ username: z.string(), password: z.string() });

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "请输入用户名和密码。" }, { status: 400 });
    const user = await registerAccount(parsed.data.username, parsed.data.password);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "注册失败，请稍后重试。";
    const status = message.includes("用户名") || message.includes("密码") ? 400 : 503;
    return NextResponse.json({ error: message }, { status });
  }
}
