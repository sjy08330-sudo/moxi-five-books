import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { clearPreference } from "@/lib/db";

export async function DELETE(){
  const user=await getCurrentUser();if(!user)return NextResponse.json({error:"请先登录。"},{status:401});
  await clearPreference(user.id);return NextResponse.json({cleared:true});
}
