"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DiceIcon } from "./icons";

export function AppShell({ children, onRandom }: { children: React.ReactNode; onRandom?: () => void }) {
  const pathname = usePathname();
  const authRequired = process.env.NEXT_PUBLIC_AUTH_REQUIRED === "true";
  const randomControl = onRandom ? (
    <button className="random-button" onClick={onRandom} type="button"><DiceIcon size={18}/>一键随机生成</button>
  ) : (
    <Link className="random-button" href="/studio?random=1"><DiceIcon size={18}/>一键随机生成</Link>
  );

  return (
    <div className="app-frame">
      <header className="topbar">
        <div className="brand-cluster">
          <Link href="/studio" className="brand" aria-label="墨戏五卷书首页">墨戏五卷书</Link>
          {randomControl}
        </div>
        <nav aria-label="主要导航">
          <Link href="/studio" className={pathname.startsWith("/studio") ? "active" : ""}>创作台</Link>
          <Link href="/library" className={pathname.startsWith("/library") ? "active" : ""}>我的书库</Link>
          {authRequired ? <Link href="/auth/sign-in" className="avatar" aria-label="账户">墨</Link> : <span className="avatar" aria-label="访客模式" title="访客模式">客</span>}
        </nav>
      </header>
      {children}
    </div>
  );
}
