"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "./app-shell";
import { FeatherIcon, PlusIcon, SparkleIcon } from "./icons";
import { CHAPTER_COUNTS, DEFAULT_DRAFT, DYNAMICS, ENDINGS, FONT_OPTIONS, GENRES, LENGTH_CONFIG, PERSPECTIVES, RELATIONSHIPS, TONES } from "@/lib/constants";
import { createRandomDraft, estimateWords, formatChineseCount, sanitizeStoryDraft } from "@/lib/story";
import type { BookPlan, FontChoice, LengthMode, StoryDraft } from "@/lib/types";
import { captureProductEvent } from "@/lib/client-analytics";

type SuggestField = "protagonistA" | "protagonistB" | "coreElement";
type Quota = { limit: number | null; used: number; remaining: number | null; resetAt: string | null };

async function readApiPayload<T extends { error?: string }>(response: Response): Promise<T> {
  const raw = await response.text();
  try { return JSON.parse(raw) as T; }
  catch {
    if (response.status === 504 || response.status === 408) throw new Error("AI 生成等待过久，请稍后重试；你的设定不会丢失。");
    throw new Error(response.ok ? "AI 服务返回了异常内容，请稍后重试。" : `服务暂时不可用（${response.status}），请稍后重试。`);
  }
}

function PreferenceBlock({ mark, title, hint, children }: { mark: string; title: string; hint: string; children: React.ReactNode }) {
  return <section className="preference-block"><header><span aria-hidden="true">{mark}</span><div><h2>{title}</h2><p>{hint}</p></div></header>{children}</section>;
}

function ChoiceGrid({ options, selected, onSelect, className = "" }: { options: readonly string[]; selected: readonly string[]; onSelect: (value: string) => void; className?: string }) {
  return <div className={`option-grid rich-option-grid ${className}`}>{options.map((option) => <button type="button" key={option} className={selected.includes(option) ? "selected" : ""} aria-pressed={selected.includes(option)} onClick={() => onSelect(option)}>{option}</button>)}</div>;
}

function FieldWithAI({ label, field, value, placeholder, onChange, onSuggest, loading, locked }: {
  label: string; field: SuggestField; value: string; placeholder: string;
  onChange: (value: string) => void; onSuggest: (field: SuggestField) => void; loading: boolean; locked: boolean;
}) {
  return <div className="ai-field-row"><label htmlFor={field}>{label}</label><input id={field} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} maxLength={120}/><button type="button" className="ai-button" onClick={() => onSuggest(field)} disabled={loading || locked} aria-busy={loading}><SparkleIcon size={16}/>{loading ? "落墨中…" : locked ? "请稍候" : "AI 生成"}</button></div>;
}

function UnlockPanel() {
  const [code, setCode] = useState("");
  const [tier, setTier] = useState<"free" | "five" | "unlimited">("free");
  const [quota, setQuota] = useState<Quota | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const response = await fetch("/api/account/session", { cache: "no-store" });
    if (!response.ok) return;
    const result = await response.json(); setTier(result.user.accessTier); setQuota(result.quota);
  }

  useEffect(() => {
    void refresh();
    const listener = () => void refresh();
    window.addEventListener("moxi-quota-changed", listener);
    return () => window.removeEventListener("moxi-quota-changed", listener);
  }, []);

  async function unlock(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/account/unlock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "解锁失败。");
      setTier(result.accessTier); setQuota(result.quota); setCode("");
      captureProductEvent("unlock_applied", { tier: result.accessTier });
      setMessage(result.accessTier === "unlimited" ? "已解锁不限次创作。" : "已解锁每日 5 次创作。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "解锁失败。"); }
    finally { setBusy(false); }
  }

  const tierText = tier === "unlimited" ? "不限次" : tier === "five" ? "每日 5 次" : "每日 3 次";
  const quotaText = quota?.limit === null ? "今日可不限次成文" : quota ? `今日还可成文 ${quota.remaining} 次` : "正在读取次数";
  return <section className="unlock-panel" aria-labelledby="unlock-title"><div><span className="seal-dot" aria-hidden="true">令</span><div><h2 id="unlock-title">创作通行令</h2><p>当前权限：<strong>{tierText}</strong> · {quotaText}</p></div></div><form onSubmit={unlock}><label htmlFor="unlock-code" className="sr-only">解锁密码</label><input id="unlock-code" type="password" value={code} onChange={(event) => setCode(event.target.value)} placeholder="输入解锁密码" maxLength={80} required/><button disabled={busy}>{busy ? "验令中…" : "解锁次数"}</button></form>{message ? <p className="unlock-message" role="status">{message}</p> : null}</section>;
}

export function CreatorStudio() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [draft, setDraft] = useState<StoryDraft>(DEFAULT_DRAFT);
  const [customElement, setCustomElement] = useState("");
  const [suggesting, setSuggesting] = useState<SuggestField | null>(null);
  const [randomizing, setRandomizing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = window.localStorage.getItem("moxi-draft-v2");
      if (!saved) return;
      try {
        const parsed = JSON.parse(saved) as Partial<StoryDraft>;
        setDraft(sanitizeStoryDraft(parsed));
      } catch { window.localStorage.removeItem("moxi-draft-v2"); }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => { window.localStorage.setItem("moxi-draft-v2", JSON.stringify(draft)); }, [draft]);
  useEffect(() => { if (searchParams.get("random") === "1") void randomize(); }, [searchParams]);

  const estimate = useMemo(() => estimateWords(draft.lengthMode, draft.chapterCount), [draft.lengthMode, draft.chapterCount]);

  function toggleMulti(field: "genres" | "relationships" | "dynamics", value: string, max: number) {
    setDraft((current) => {
      let items = current[field];
      if (field === "relationships") {
        if (value === "无CP") items = ["无CP"];
        else items = items.filter((item) => item !== "无CP");
      }
      const next = items.includes(value) ? items.filter((item) => item !== value) : [...items, value].slice(-max);
      return { ...current, [field]: next.length ? next : [value] };
    });
  }

  async function suggest(field: SuggestField) {
    if (suggesting) return;
    setSuggesting(field); setError("");
    try {
      const response = await fetch("/api/ai/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ field, draft }) });
      const result = await readApiPayload<{ value: string; error?: string }>(response); if (!response.ok) throw new Error(result.error ?? "暂时无法生成建议");
      setDraft((current) => ({ ...current, [field]: result.value })); captureProductEvent("ai_field_completed", { field, quota_kind: "unlimited_assist" });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "暂时无法生成建议"); }
    finally { setSuggesting(null); }
  }

  async function randomize() {
    setRandomizing(true); setError("");
    const localDraft = createRandomDraft(() => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32); setDraft(localDraft);
    try {
      const response = await fetch("/api/ai/randomize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ draft: localDraft }) });
      const result = await readApiPayload<{ protagonistA: string; protagonistB: string; coreElement: string; error?: string }>(response); if (!response.ok) throw new Error(result.error ?? "抽签未成，请稍后再试");
      setDraft((current) => ({ ...current, protagonistA: result.protagonistA, protagonistB: result.protagonistB, coreElement: result.coreElement })); window.dispatchEvent(new Event("moxi-quota-changed")); captureProductEvent("random_completed", { chapters: localDraft.chapterCount, length: localDraft.lengthMode });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "抽签未成，请稍后再试"); }
    finally { setRandomizing(false); }
  }

  function addCustomElement() {
    const value = customElement.trim(); if (!value) return;
    setDraft((current) => ({ ...current, customElements: [...new Set([...current.customElements, value])].slice(0, 6) })); setCustomElement("");
  }

  async function beginWriting() {
    const cleanDraft = sanitizeStoryDraft(draft);
    setDraft(cleanDraft);
    setGenerating(true); setError("");
    captureProductEvent("plan_started", { chapters: cleanDraft.chapterCount, length: cleanDraft.lengthMode, genre_count: cleanDraft.genres.length });
    try {
      const response = await fetch("/api/books/plan", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify(cleanDraft) });
      const plan = await readApiPayload<BookPlan & { error?: string }>(response); if (!response.ok) throw new Error(plan.error ?? "未能生成故事大纲");
      window.localStorage.setItem(`moxi-plan-${plan.id}`, JSON.stringify({ plan, draft: cleanDraft })); window.dispatchEvent(new Event("moxi-quota-changed")); router.push(`/library?book=${plan.id}&generate=1`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "未能生成故事大纲"); setGenerating(false); }
  }

  return <AppShell onRandom={randomize}><main className={`studio-page ${randomizing ? "is-randomizing" : ""}`}>
    <section className="studio-heading"><p>研墨 · 设定</p><small>题材为纸，人物为墨，铺陈一方天地。</small><span aria-hidden="true"/></section>
    <section className="scroll-workbench" aria-label="小说创作设置">
      <div className="scroll-panel preferences-panel"><h1>故事偏好 <small>择你所爱，最多组合四种世界</small></h1>
        <PreferenceBlock mark="壹" title="题材世界" hint="最多选四项，决定故事的根系"><ChoiceGrid options={GENRES} selected={draft.genres} onSelect={(value) => toggleMulti("genres", value, 4)}/></PreferenceBlock>
        <PreferenceBlock mark="贰" title="情感线" hint="最多两项，可写亦可不写"><ChoiceGrid options={RELATIONSHIPS} selected={draft.relationships} onSelect={(value) => toggleMulti("relationships", value, 2)} className="relationship-grid"/></PreferenceBlock>
        <PreferenceBlock mark="叁" title="人物关系" hint="最多三项，让关系推动情节"><ChoiceGrid options={DYNAMICS} selected={draft.dynamics} onSelect={(value) => toggleMulti("dynamics", value, 3)}/></PreferenceBlock>
        <PreferenceBlock mark="肆" title="故事基调" hint="单选，决定整卷的呼吸"><ChoiceGrid options={TONES} selected={[draft.tone]} onSelect={(tone) => setDraft((current) => ({ ...current, tone }))}/></PreferenceBlock>
        <PreferenceBlock mark="伍" title="主角与核心" hint="可以自己写，也可以交给 AI 拟名"><div className="ai-fields">
          <FieldWithAI label="主角甲" field="protagonistA" value={draft.protagonistA} placeholder="姓名、身份与性格" onChange={(value) => setDraft((current) => ({ ...current, protagonistA: value }))} onSuggest={suggest} loading={suggesting === "protagonistA"} locked={suggesting !== null && suggesting !== "protagonistA"}/>
          <FieldWithAI label="主角乙" field="protagonistB" value={draft.protagonistB} placeholder="姓名、身份与性格（可留空）" onChange={(value) => setDraft((current) => ({ ...current, protagonistB: value }))} onSuggest={suggest} loading={suggesting === "protagonistB"} locked={suggesting !== null && suggesting !== "protagonistB"}/>
          <FieldWithAI label="核心元素" field="coreElement" value={draft.coreElement} placeholder="信物、诅咒、组织或谜团" onChange={(value) => setDraft((current) => ({ ...current, coreElement: value }))} onSuggest={suggest} loading={suggesting === "coreElement"} locked={suggesting !== null && suggesting !== "coreElement"}/>
          <p className="assist-quota-note">AI 拟名与核心元素不限次，不消耗正文生成额度。</p>
        </div><div className="custom-row"><label htmlFor="customElement">其他元素</label><div><input id="customElement" value={customElement} onChange={(event) => setCustomElement(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCustomElement(); } }} placeholder="时间背景、地域风貌、世界规则…"/><button type="button" onClick={addCustomElement}><PlusIcon size={16}/>添加</button></div></div>{draft.customElements.length ? <div className="element-list">{draft.customElements.map((element) => <button key={element} type="button" onClick={() => setDraft((current) => ({ ...current, customElements: current.customElements.filter((item) => item !== element) }))}>{element}<span>×</span></button>)}</div> : null}</PreferenceBlock>
      </div>
      <div className="scroll-panel structure-panel"><h1>篇幅与章法 <small>设定叙事镜头与本卷规模</small></h1>
        <PreferenceBlock mark="陆" title="叙事视角" hint="谁在看，决定读者如何入局"><ChoiceGrid options={PERSPECTIVES} selected={[draft.perspective]} onSelect={(perspective) => setDraft((current) => ({ ...current, perspective }))}/></PreferenceBlock>
        <PreferenceBlock mark="柒" title="篇幅" hint="本次按当前一卷计算"><div className="length-grid">{(Object.entries(LENGTH_CONFIG) as Array<[LengthMode, (typeof LENGTH_CONFIG)[LengthMode]]>).map(([mode, config]) => <button type="button" key={mode} className={draft.lengthMode === mode ? "selected" : ""} onClick={() => setDraft((current) => ({ ...current, lengthMode: mode }))}><span><i/>{config.label}</span><small>{config.hint}</small></button>)}</div></PreferenceBlock>
        <PreferenceBlock mark="捌" title="章节数" hint="当前卷固定为 5 / 10 / 15 / 20 章"><div className="chapter-grid">{CHAPTER_COUNTS.map((count) => <button type="button" key={count} className={draft.chapterCount === count ? "selected" : ""} onClick={() => setDraft((current) => ({ ...current, chapterCount: count }))}><i/>{count}章</button>)}</div></PreferenceBlock>
        <PreferenceBlock mark="玖" title="结局倾向" hint="意欲具备，落笔宜留余地"><ChoiceGrid options={ENDINGS} selected={[draft.ending]} onSelect={(ending) => setDraft((current) => ({ ...current, ending }))}/></PreferenceBlock>
        <PreferenceBlock mark="拾" title="正文字体" hint="阅读时仍可随时切换"><div className="font-grid">{FONT_OPTIONS.map((font) => <button type="button" key={font.value} className={`${draft.font === font.value ? "selected" : ""} font-${font.value}`} onClick={() => setDraft((current) => ({ ...current, font: font.value as FontChoice }))}><span>{font.sample}</span><small><i/>{font.label}</small></button>)}</div></PreferenceBlock>
        <p className="privacy-note">你的私密设定与抽象风格维度会安全融合，不展示参考书目，也不复制任何原文。</p>
        <div className="creation-action"><button className="primary-button" type="button" onClick={beginWriting} disabled={generating || draft.genres.length === 0}><FeatherIcon/>{generating ? "正在铺陈大纲…" : "研墨成文"}</button><p>预计 <strong>{draft.chapterCount}章</strong> · 约 <strong>{formatChineseCount(estimate.min)}–{formatChineseCount(estimate.max)}字</strong>{draft.lengthMode === "serial" ? <small>，本卷后可继续连载</small> : null}</p></div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </div>
    </section>
    <UnlockPanel/>
  </main></AppShell>;
}
