import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { getUserBook, updateBookFont } from "@/lib/db";
import { z } from "zod";

export async function GET(_request:Request,context:{params:Promise<{id:string}>}){
  const user=await getCurrentUser();if(!user)return NextResponse.json({error:"请先登录。"},{status:401});
  const {id}=await context.params;const data=await getUserBook(user.id,id);if(!data)return NextResponse.json({error:"作品不存在或无权访问。"},{status:404});
  const book=data.book;
  return NextResponse.json({book:{id:book.id,title:book.title,genres:book.genres,relationship:book.relationship,totalChapters:book.chapter_count,completedChapters:book.completed_chapters,targetWords:book.target_words,currentWords:book.current_words,status:book.status,favorite:book.favorite,updatedAt:book.updated_at,font:book.font},chapters:data.chapters.map((chapter)=>({id:chapter.id,index:chapter.chapter_index,title:chapter.title,content:chapter.content,summary:chapter.summary,status:chapter.status}))});
}

export async function PATCH(request:Request,context:{params:Promise<{id:string}>}){
  const user=await getCurrentUser();if(!user)return NextResponse.json({error:"请先登录。"},{status:401});
  const parsed=z.object({font:z.enum(["song","wenkai","source-serif"])}).safeParse(await request.json());if(!parsed.success)return NextResponse.json({error:"字体设置无效。"},{status:400});
  const {id}=await context.params;const updated=await updateBookFont(user.id,id,parsed.data.font);if(!updated)return NextResponse.json({error:"作品不存在或无权访问。"},{status:404});
  return NextResponse.json({font:parsed.data.font});
}
