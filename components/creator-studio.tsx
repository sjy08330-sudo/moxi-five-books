"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "./app-shell";
import { FeatherIcon, PlusIcon, SparkleIcon } from "./icons";
import { CHAPTER_COUNTS, DEFAULT_DRAFT, FONT_OPTIONS, GENRES, LENGTH_CONFIG, TONES } from "@/lib/constants";
import { createRandomDraft, estimateWords, formatChineseCount, normalizeChapterCount } from "@/lib/story";
import type { BookPlan, FontChoice, LengthMode, StoryDraft } from "@/lib/types";

type SuggestField = "protagonistA" | "protagonistB" | "coreElement";

function FieldWithAI({ label, field, value, placeholder, onChange, onSuggest, loading }: {
  label: string; field: SuggestField; value: string; placeholder: string;
  onChange: (value: string) => void; onSuggest: (field: SuggestField) => void; loading: boolean;
}) {
  return (
    <div className="ai-field-row">
      <label htmlFor={field}>{label}</label>
      <input id={field} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} maxLength={120}/>
      <button type="button" className="ai-button" onClick={() => onSuggest(field)} disabled={loading}>
        <SparkleIcon size={16}/>{loading ? "落墨中" : "AI 生成"}
      </button>
    </div>
  );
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
      const saved = window.localStorage.getItem("moxi-draft");
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as Partial<StoryDraft>;
          setDraft({ ...DEFAULT_DRAFT, ...parsed, chapterCount: normalizeChapterCount(parsed.chapterCount) });
        } catch { window.localStorage.removeItem("moxi-draft"); }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => { window.localStorage.setItem("moxi-draft", JSON.stringify(draft)); }, [draft]);

  useEffect(() => {
    if (searchParams.get("random") === "1") void randomize();
  }, [searchParams]);

  const estimate = useMemo(() => estimateWords(draft.lengthMode, draft.chapterCount), [draft.lengthMode, draft.chapterCount]);

  function toggleGenre(genre: string) {
    setDraft((current) => ({
      ...current,
      genres: current.genres.includes(genre) ? current.genres.filter((item) => item !== genre) : [...current.genres, genre].slice(-4),
    }));
  }

  async function suggest(field: SuggestField) {
    setSuggesting(field); setError("");
    try {
      const response = await fetch("/api/ai/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ field, draft }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "暂时无法生成建议");
      setDraft((current) => ({ ...current, [field]: result.value }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "暂时无法生成建议"); }
    finally { setSuggesting(null); }
  }

  async function randomize() {
    setRandomizing(true); setError("");
    const localDraft = createRandomDraft(() => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32);
    setDraft(localDraft);
    try {
      const response = await fetch("/api/ai/randomize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ draft: localDraft }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "抽签未成，请稍后再试");
      setDraft((current) => ({ ...current, protagonistA: result.protagonistA, protagonistB: result.protagonistB, coreElement: result.coreElement }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "抽签未成，请稍后再试"); }
    finally { setRandomizing(false); }
  }

  function addCustomElement() {
    const value = customElement.trim();
    if (!value) return;
    setDraft((current) => ({ ...current, customElements: [...new Set([...current.customElements, value])].slice(0, 6) }));
    setCustomElement("");
  }

  async function beginWriting() {
    setGenerating(true); setError("");
    try {
      const response = await fetch("/api/books/plan", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify(draft) });
      const plan = await response.json() as BookPlan & { error?: string };
      if (!response.ok) throw new Error(plan.error ?? "未能生成故事大纲");
      window.localStorage.setItem(`moxi-plan-${plan.id}`, JSON.stringify({ plan, draft }));
      router.push(`/library?book=${plan.id}&generate=1`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "未能生成故事大纲"); setGenerating(false); }
  }

  return (
    <AppShell onRandom={randomize}>
      <main className={`studio-page ${randomizing ? "is-randomizing" : ""}`}>
        <section className="studio-heading">
          <p>写一卷，只属于你的故事</p>
          <span aria-hidden="true"/>
        </section>

        <section className="scroll-workbench" aria-label="小说创作设置">
          <div className="scroll-panel preferences-panel">
            <h1>故事偏好</h1>
            <fieldset><legend>题材 <small>最多选四项</small></legend>
              <div className="option-grid genre-grid">{GENRES.map((genre) => <button type="button" key={genre} className={draft.genres.includes(genre) ? "selected" : ""} aria-pressed={draft.genres.includes(genre)} onClick={() => toggleGenre(genre)}>{genre}</button>)}</div>
            </fieldset>
            <fieldset><legend>基调 <small>单选</small></legend>
              <div className="option-grid tone-grid">{TONES.map((tone) => <button type="button" key={tone} className={draft.tone === tone ? "selected" : ""} onClick={() => setDraft((current) => ({ ...current, tone }))}><i/>{tone}</button>)}</div>
            </fieldset>
            <div className="ai-fields">
              <FieldWithAI label="主角甲" field="protagonistA" value={draft.protagonistA} placeholder="姓名、身份与性格" onChange={(value) => setDraft((current) => ({ ...current, protagonistA: value }))} onSuggest={suggest} loading={suggesting === "protagonistA"}/>
              <FieldWithAI label="主角乙" field="protagonistB" value={draft.protagonistB} placeholder="姓名、身份与性格" onChange={(value) => setDraft((current) => ({ ...current, protagonistB: value }))} onSuggest={suggest} loading={suggesting === "protagonistB"}/>
              <FieldWithAI label="核心元素" field="coreElement" value={draft.coreElement} placeholder="信物、诅咒、组织或谜团" onChange={(value) => setDraft((current) => ({ ...current, coreElement: value }))} onSuggest={suggest} loading={suggesting === "coreElement"}/>
            </div>
            <div className="custom-row">
              <label htmlFor="customElement">自定义元素</label>
              <div><input id="customElement" value={customElement} onChange={(event) => setCustomElement(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCustomElement(); } }} placeholder="输入后回车添加"/><button type="button" onClick={addCustomElement}><PlusIcon size={16}/>添加元素</button></div>
            </div>
            {draft.customElements.length > 0 && <div className="element-list">{draft.customElements.map((element) => <button key={element} type="button" onClick={() => setDraft((current) => ({ ...current, customElements: current.customElements.filter((item) => item !== element) }))}>{element}<span>×</span></button>)}</div>}
          </div>

          <div className="scroll-panel structure-panel">
            <h1>篇幅与章法</h1>
            <fieldset><legend>篇幅 <small>单选</small></legend>
              <div className="length-grid">{(Object.entries(LENGTH_CONFIG) as Array<[LengthMode, (typeof LENGTH_CONFIG)[LengthMode]]>).map(([mode, config]) => (
                <button type="button" key={mode} className={draft.lengthMode === mode ? "selected" : ""} onClick={() => setDraft((current) => ({ ...current, lengthMode: mode }))}>
                  <span><i/>{config.label}</span><small>{config.hint}</small>
                </button>
              ))}</div>
            </fieldset>
            <fieldset><legend>章节数 <small>当前卷</small></legend>
              <div className="chapter-grid">{CHAPTER_COUNTS.map((count) => <button type="button" key={count} className={draft.chapterCount === count ? "selected" : ""} onClick={() => setDraft((current) => ({ ...current, chapterCount: count }))}><i/>{count}章</button>)}</div>
            </fieldset>
            <fieldset><legend>正文字体 <small>单选</small></legend>
              <div className="font-grid">{FONT_OPTIONS.map((font) => <button type="button" key={font.value} className={`${draft.font === font.value ? "selected" : ""} font-${font.value}`} onClick={() => setDraft((current) => ({ ...current, font: font.value as FontChoice }))}><span>{font.sample}</span><small><i/>{font.label}</small></button>)}</div>
            </fieldset>
            <div className="creation-action">
              <button className="primary-button" type="button" onClick={beginWriting} disabled={generating || draft.genres.length === 0}><FeatherIcon/>{generating ? "正在铺陈大纲…" : "开始落笔"}</button>
              <p>本次创作预计 <strong>{draft.chapterCount}章</strong> · 约 <strong>{formatChineseCount(estimate.min)}–{formatChineseCount(estimate.max)}字</strong>{draft.lengthMode === "serial" && <small>，本卷后可继续连载</small>}</p>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
          </div>
        </section>
        <section className="studio-preview" aria-label="生成结果预览">
          <aside><h2>章节目录</h2><span>第1章　等待落笔</span><span>第2章　尚未生成</span></aside>
          <div><header><h2>故事将在这里展开</h2><span>字体　A−　A+</span></header><p>完成偏好与章法设置后，AI 会先铺陈全卷大纲，再从第一章开始逐章写作。每一次生成都会保留人物状态、世界规则与未解伏笔。</p></div>
          <button type="button" aria-label="收藏预览" disabled>♡ 收藏</button>
        </section>
      </main>
    </AppShell>
  );
}
