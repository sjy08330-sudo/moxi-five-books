import { Suspense } from "react";
import { CreatorStudio } from "@/components/creator-studio";

export default function StudioPage() {
  return <Suspense fallback={<div className="page-loading">铺开宣纸…</div>}><CreatorStudio/></Suspense>;
}
