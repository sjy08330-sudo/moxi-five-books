import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { listUserBooks } from "@/lib/db";

export async function GET(request: Request) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({error:"请先登录。"},{status:401});
  const filter = new URL(request.url).searchParams.get("filter") ?? "all";
  const rows=await listUserBooks(user.id,filter) as Array<Record<string,unknown>>;
  return NextResponse.json({books:rows.map((row)=>({id:row.id,title:row.title,genres:row.genres,relationship:row.relationship,totalChapters:row.chapter_count,completedChapters:row.completed_chapters,targetWords:row.target_words,currentWords:row.current_words,status:row.status,favorite:row.favorite,updatedAt:row.updated_at,font:row.font}))});
}
