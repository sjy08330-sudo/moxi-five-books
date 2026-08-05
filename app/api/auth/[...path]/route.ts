import { getNeonAuth } from "@/lib/auth/server";

async function unavailable() { return Response.json({error:"Neon Auth 尚未配置。开发演示模式无需登录。"},{status:503}); }

export async function GET(request: Request, context: {params:Promise<{path:string[]}>}) {
  const auth=getNeonAuth(); if(!auth) return unavailable();
  return auth.handler().GET(request,context);
}
export async function POST(request: Request, context: {params:Promise<{path:string[]}>}) {
  const auth=getNeonAuth(); if(!auth) return unavailable();
  return auth.handler().POST(request,context);
}
