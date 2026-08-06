import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CreatorStudio } from "@/components/creator-studio";
import { getCurrentUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function StudioPage() {
  if (!(await getCurrentUser())) redirect("/auth/sign-in");
  return <Suspense fallback={<div className="page-loading">铺开宣纸…</div>}><CreatorStudio/></Suspense>;
}
