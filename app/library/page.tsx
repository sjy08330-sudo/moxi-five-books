import { Suspense } from "react";
import { LibraryWorkspace } from "@/components/library-workspace";

export default function LibraryPage() {
  return <Suspense fallback={<div className="page-loading">翻开书卷…</div>}><LibraryWorkspace/></Suspense>;
}
