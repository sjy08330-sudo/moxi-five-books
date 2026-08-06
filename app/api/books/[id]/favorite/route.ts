import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { setBookFavorite } from "@/lib/db";
import { favoriteSchema } from "@/lib/schemas";
import { captureServerEvent } from "@/lib/analytics";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({error:"请先登录。"},{status:401});
  const parsed = favoriteSchema.safeParse(await request.json()); if (!parsed.success) return NextResponse.json({error:"收藏状态无效。"},{status:400});
  const {id} = await context.params;
  const preference = await setBookFavorite(user.id,id,parsed.data.favorite);
  await captureServerEvent(user.id,"favorite_changed",{favorite:parsed.data.favorite});
  return NextResponse.json({favorite:parsed.data.favorite,preferenceUpdated:true,favoriteCount:preference?.favoriteCount??0});
}
