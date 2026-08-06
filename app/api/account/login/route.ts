import { NextResponse } from "next/server";
import { z } from "zod";
import { loginAccount } from "@/lib/auth/server";

export const runtime = "nodejs";
const schema = z.object({ username: z.string(), password: z.string() });

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "请输入用户名和密码。" }, { status: 400 });
    return NextResponse.json({ user: await loginAccount(parsed.data.username, parsed.data.password) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "登录失败，请稍后重试。";
    return NextResponse.json({ error: message }, { status: message.includes("不正确") || message.includes("需为") ? 401 : 503 });
  }
}
