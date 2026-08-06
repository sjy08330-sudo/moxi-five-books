"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FeatherIcon } from "./icons";

type Mode = "login" | "register";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [currentName, setCurrentName] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/account/session", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => setCurrentName(result?.user?.name ?? null));
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/account/${mode}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "暂时无法进入书卷。");
      router.replace("/studio"); router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "暂时无法进入书卷。");
    } finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    await fetch("/api/account/logout", { method: "POST" });
    setCurrentName(null); setPassword(""); setBusy(false); router.refresh();
  }

  return <div className="auth-page"><div className="auth-landscape" aria-hidden="true"/><section className="auth-card">
    <a href="/studio" className="auth-brand">墨戏五卷书</a>
    {currentName ? <>
      <h1>卷中人 · {currentName}</h1><p>你的作品、收藏和创作偏好都会保存在这个账户下。</p>
      <div className="auth-actions"><a className="auth-primary-link" href="/studio"><FeatherIcon size={18}/>返回创作台</a><button type="button" className="auth-back" onClick={logout} disabled={busy}>退出当前账户</button></div>
    </> : <>
      <div className="auth-tabs" role="tablist" aria-label="账户方式">
        <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "selected" : ""} onClick={() => { setMode("login"); setMessage(""); }}>登录</button>
        <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "selected" : ""} onClick={() => { setMode("register"); setMessage(""); }}>注册</button>
      </div>
      <h1>{mode === "login" ? "入卷前，请先留名" : "新添一枚藏书印"}</h1>
      <p>{mode === "login" ? "输入用户名与密码即可继续，不需要邮箱或验证码。" : "取一个名字并设置密码，之后就能在不同设备找回自己的书库。"}</p>
      <form onSubmit={submit}>
        <label htmlFor="username">用户名</label><input id="username" required minLength={2} maxLength={24} autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="中文、字母或数字"/>
        <label htmlFor="password">密码</label><input id="password" type="password" required minLength={6} maxLength={72} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="至少 6 位"/>
        <button disabled={busy}><FeatherIcon size={18}/>{busy ? "正在落印…" : mode === "login" ? "登录并入卷" : "注册并入卷"}</button>
      </form>
      {message && <p className="auth-message" role="alert">{message}</p>}
      <small>账户只用于保存作品、收藏与使用次数；本网站不会要求邮箱验证码。</small>
    </>}
  </section></div>;
}
