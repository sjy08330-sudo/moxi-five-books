"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { FeatherIcon } from "./icons";

export function AuthForm() {
  const router = useRouter();
  const [email,setEmail]=useState(""); const [otp,setOtp]=useState(""); const [sent,setSent]=useState(false); const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  const demo=process.env.NEXT_PUBLIC_DEMO_MODE==="true";

  async function sendOtp(event:React.FormEvent){event.preventDefault();setBusy(true);setMessage("");try{
    if(demo){setSent(true);setMessage("演示验证码：123456");return;}
    const {error}=await authClient.emailOtp.sendVerificationOtp({email,type:"sign-in"}); if(error) throw error; setSent(true);setMessage("验证码已发送，请检查邮箱。");
  }catch(cause){setMessage(cause instanceof Error?cause.message:"验证码发送失败。");}finally{setBusy(false);}}
  async function verify(event:React.FormEvent){event.preventDefault();setBusy(true);setMessage("");try{
    if(demo&&otp==="123456"){router.push("/studio");return;}
    const {error}=await authClient.signIn.emailOtp({email,otp}); if(error) throw error; router.push("/studio");router.refresh();
  }catch(cause){setMessage(cause instanceof Error?cause.message:"验证码不正确或已过期。");}finally{setBusy(false);}}

  return <div className="auth-page"><div className="auth-landscape" aria-hidden="true"/><section className="auth-card"><a href="/studio" className="auth-brand">墨戏五卷书</a><h1>{sent?"查收一枚信笺":"入卷前，请先留名"}</h1><p>{sent?`六位验证码已寄往 ${email}`:"使用邮箱验证码登录，你的故事与收藏会妥善留在书库。"}</p>
    {!sent?<form onSubmit={sendOtp}><label htmlFor="email">邮箱地址</label><input id="email" type="email" required autoComplete="email" value={email} onChange={(event)=>setEmail(event.target.value)} placeholder="name@example.com"/><button disabled={busy}><FeatherIcon size={18}/>{busy?"正在寄出…":"获取验证码"}</button></form>:
    <form onSubmit={verify}><label htmlFor="otp">六位验证码</label><input id="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" value={otp} onChange={(event)=>setOtp(event.target.value.replace(/\D/g,""))} placeholder="000000"/><button disabled={busy}><FeatherIcon size={18}/>{busy?"正在验证…":"启封入卷"}</button><button type="button" className="auth-back" onClick={()=>{setSent(false);setOtp("");setMessage("");}}>更换邮箱</button></form>}
    {message&&<p className="auth-message" role="status">{message}</p>}<small>继续即表示同意仅将账户信息用于保存作品与个性化偏好。</small></section></div>;
}
