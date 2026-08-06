"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BookIcon, DiceIcon, FeatherIcon } from "./icons";
import { InkCursor } from "./ink-cursor";
import { captureProductEvent } from "@/lib/client-analytics";

export function AppShell({ children, onRandom }: { children: React.ReactNode; onRandom?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const touchStart = useRef<{ x: number; y: number; interactive: boolean } | null>(null);
  const [accountName, setAccountName] = useState("");
  useEffect(() => {
    void fetch("/api/account/session", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((result) => setAccountName(result?.user?.name ?? ""));
  }, [pathname]);
  const randomControl = onRandom ? (
    <button className="random-button" onClick={onRandom} type="button"><DiceIcon size={18}/>一键随机生成</button>
  ) : (
    <Link className="random-button" href="/studio?random=1"><DiceIcon size={18}/>一键随机生成</Link>
  );

  function handleTouchStart(event: React.TouchEvent) {
    const touch = event.touches[0]; if (!touch) return;
    const target = event.target as HTMLElement;
    touchStart.current = { x: touch.clientX, y: touch.clientY, interactive: Boolean(target.closest("input, textarea, select, button, .book-list, .reader-toolbar")) };
  }
  function handleTouchEnd(event: React.TouchEvent) {
    const start = touchStart.current; const touch = event.changedTouches[0]; touchStart.current = null;
    if (!start || !touch || start.interactive) return;
    const dx = touch.clientX - start.x; const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 72 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    if (pathname.startsWith("/studio") && dx < 0) { captureProductEvent("mobile_page_swiped", { from: "studio", to: "library" }); router.push("/library"); }
    if (pathname.startsWith("/library") && dx > 0) { captureProductEvent("mobile_page_swiped", { from: "library", to: "studio" }); router.push("/studio"); }
  }

  return (
    <div className="app-frame" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
      <InkCursor/>
      <header className="topbar">
        <div className="brand-cluster">
          <Link href="/studio" className="brand" aria-label="墨戏五卷书首页">墨戏五卷书</Link>
          {randomControl}
        </div>
        <nav aria-label="主要导航">
          <Link href="/studio" className={pathname.startsWith("/studio") ? "active" : ""}>创作台</Link>
          <Link href="/library" className={pathname.startsWith("/library") ? "active" : ""}>我的书库</Link>
          <Link href="/auth/sign-in" className="avatar" aria-label="账户" title={accountName || "登录或注册"}>{accountName.slice(0, 1) || "墨"}</Link>
        </nav>
      </header>
      {children}
      <nav className="mobile-page-nav" aria-label="手机页面导航">
        <Link href="/studio" className={pathname.startsWith("/studio") ? "active" : ""}><FeatherIcon size={18}/><span>研墨设定</span></Link>
        <Link href="/library" className={pathname.startsWith("/library") ? "active" : ""}><BookIcon size={18}/><span>成文书卷</span></Link>
      </nav>
    </div>
  );
}
