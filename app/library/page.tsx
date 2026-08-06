import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LibraryWorkspace } from "@/components/library-workspace";
import { getCurrentUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  if (!(await getCurrentUser())) redirect("/auth/sign-in");
  return <Suspense fallback={<div className="page-loading">翻开书卷…</div>}><LibraryWorkspace/></Suspense>;
}
