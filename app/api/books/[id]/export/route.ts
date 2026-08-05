import { getCurrentUser } from "@/lib/auth/server";
import { getBookExport } from "@/lib/db";

export async function GET(request: Request, context: {params:Promise<{id:string}>}) {
  const user = await getCurrentUser(); if (!user) return Response.json({error:"请先登录。"},{status:401});
  const {id}=await context.params; const data=await getBookExport(user.id,id); if(!data) return Response.json({error:"作品不存在。"},{status:404});
  const format=new URL(request.url).searchParams.get("format")==="md"?"md":"txt"; const gap="\r\n\r\n";
  const content=[data.book.title,...data.chapters.flatMap((chapter)=>[`${format==="md"?"## ":""}第${chapter.chapter_index}章 ${chapter.title}`,chapter.content])].join(gap);
  return new Response(content,{headers:{"content-type":"text/plain; charset=utf-8","content-disposition":`attachment; filename*=UTF-8''${encodeURIComponent(data.book.title)}.${format}`}});
}
