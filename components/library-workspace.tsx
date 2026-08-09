"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "./app-shell";
import { AlertIcon, BookIcon, DownloadIcon, FeatherIcon, HeartIcon, MoonIcon, PlusIcon } from "./icons";
import { formatChineseCount } from "@/lib/story";
import type { BookPlan, Chapter, FontChoice, LibraryBook, StoryDraft } from "@/lib/types";
import { captureProductEvent } from "@/lib/client-analytics";
import { appendContinuation, MAX_AUTOMATIC_CONTINUATIONS } from "@/lib/generation";

function makeChapters(book: LibraryBook, plan?: BookPlan): Chapter[] {
  const outline = plan?.outline ?? [];
  return Array.from({ length: book.totalChapters }, (_, index) => ({
    id: `${book.id}-${index + 1}`,
    index: index + 1,
    title: outline[index]?.title ?? `第${index + 1}章`,
    content: "",
    summary: outline[index]?.summary ?? "",
    status: "pending",
  }));
}

type ChapterStreamEvent = {
  type: "start" | "delta" | "completed" | "interrupted" | "error";
  generationId?: string;
  delta?: string;
  error?: string;
  finishReason?: string | null;
  resume?: boolean;
};

const clientTraceEnabled = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_GENERATION_DEBUG_LOGS === "true";

function traceClientGeneration(event: string, details: Record<string, unknown>) {
  if (!clientTraceEnabled) return;
  console.info("[moxi-generation-client]", JSON.stringify({ event, ...details }));
}

function parseSseEvent(rawEvent: string): ChapterStreamEvent | null {
  const data = rawEvent
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.replace(/^data:\s?/, ""))
    .join("\n");
  if (!data || data === "[DONE]") return null;
  try {
    return JSON.parse(data) as ChapterStreamEvent;
  } catch {
    return null;
  }
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function LibraryWorkspace() {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("book");
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [activeId, setActiveId] = useState(requestedId ?? "");
  const [chaptersByBook, setChaptersByBook] = useState<Record<string, Chapter[]>>({});
  const [activeChapter, setActiveChapter] = useState(1);
  const [filter, setFilter] = useState<"all" | "serial" | "complete" | "favorite">("all");
  const [fontSize, setFontSize] = useState(18);
  const [night, setNight] = useState(false);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [preferenceCleared,setPreferenceCleared]=useState(false);
  const [loading, setLoading] = useState(true);
  const autoGenerateStarted = useRef(false);
  const activeGenerationId = useRef<string | null>(null);

  useEffect(()=>{
    let cancelled=false;
    void fetch("/api/books").then(async(response)=>{if(!response.ok)throw new Error("书库读取失败");return response.json() as Promise<{books:LibraryBook[]}>;}).then(({books:remoteBooks})=>{
      if(cancelled)return;
      setBooks(remoteBooks);setActiveId((current)=>remoteBooks.some((book)=>book.id===current)?current:(remoteBooks[0]?.id??""));
    }).catch((cause)=>{if(!cancelled)setError(cause instanceof Error?cause.message:"书库读取失败");}).finally(()=>{if(!cancelled)setLoading(false);});
    return()=>{cancelled=true;};
  },[]);

  useEffect(()=>{
    if(!activeId)return;
    let cancelled=false;
    void fetch(`/api/books/${activeId}`).then(async(response)=>{if(!response.ok)throw new Error("作品读取失败");return response.json() as Promise<{book:LibraryBook;chapters:Chapter[]}>;}).then((data)=>{
      if(cancelled)return;
      setBooks((current)=>current.map((book)=>book.id===data.book.id?{
        ...data.book,
        completedChapters: Math.max(data.book.completedChapters, book.completedChapters),
        currentWords: Math.max(data.book.currentWords, book.currentWords),
        favorite: data.book.favorite || book.favorite,
      }:book));
      setChaptersByBook((current)=>({...current,[data.book.id]:data.chapters}));
    }).catch((cause)=>{if(!cancelled)setError(cause instanceof Error?cause.message:"作品读取失败");});
    return()=>{cancelled=true;};
  },[activeId]);

  useEffect(() => {
    if (!requestedId) return;
    const timer=window.setTimeout(()=>{
      const saved = window.localStorage.getItem(`moxi-plan-${requestedId}`);
      if (!saved) return;
      try {
        const { plan, draft } = JSON.parse(saved) as { plan: BookPlan; draft: StoryDraft };
        const existing = books.some((book) => book.id === plan.id);
        if (!existing) {
          const targetWords = draft.chapterCount * ({ short: 2000, medium: 3500, long: 5000, serial: 4500 }[draft.lengthMode]);
          const created: LibraryBook = { id: plan.id, title: plan.title, genres: draft.genres, relationship: draft.relationships.join(" · "), totalChapters: draft.chapterCount, completedChapters: 0, targetWords, currentWords: 0, status: "serial", favorite: false, updatedAt: "刚刚", font: draft.font };
          setBooks((current) => [created, ...current]);
          setChaptersByBook((current) => ({ ...current, [plan.id]: makeChapters(created, plan) }));
        }
        setActiveId(plan.id);
      } catch { /* Ignore damaged local demo draft. */ }
    },0);
    return()=>window.clearTimeout(timer);
  }, [requestedId, books]);

  const activeBook = books.find((book) => book.id === activeId) ?? books[0] ?? null;
  const chapters = activeBook ? (chaptersByBook[activeBook.id] ?? makeChapters(activeBook)) : [];
  const selectedChapter = chapters.find((chapter) => chapter.index === activeChapter) ?? chapters[0] ?? null;
  const visibleBooks = useMemo(() => books.filter((book) => filter === "all" || (filter === "favorite" ? book.favorite : book.status === filter)), [books, filter]);

  const generateChapter = useCallback(async () => {
    if (!activeBook) return;
    const next = chapters.find((chapter) => chapter.status !== "complete");
    if (!next) return;
    const generationId = crypto.randomUUID();
    activeGenerationId.current = generationId;
    const isCurrentGeneration = () => activeGenerationId.current === generationId;
    const wasInterrupted = next.status === "interrupted";
    let content = wasInterrupted ? next.content : "";
    let continuationCount = 0;
    let finished = false;
    let finalError = "";
    let streamChunkCount = 0;
    setGenerating(true); setError(""); setActiveChapter(next.index);
    setChaptersByBook((current) => ({
      ...current,
      [activeBook.id]: (current[activeBook.id] ?? chapters).map((chapter) => chapter.index === next.index
        ? { ...chapter, status: "generating", content }
        : chapter),
    }));
    try {
      while (!finished && continuationCount <= MAX_AUTOMATIC_CONTINUATIONS) {
        if (!isCurrentGeneration()) return;
        let terminal: ChapterStreamEvent["type"] | null = null;
        const response = await fetch(`/api/books/${activeBook.id}/chapters/${next.index}/generate`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": `${activeBook.id}-${next.index}-${generationId}-${continuationCount}`,
            "x-generation-id": generationId,
            "x-continuation-attempt": String(continuationCount),
          },
          body: JSON.stringify({
            title: activeBook.title,
            chapter: { ...next, content },
            recentChapters: chapters.filter((chapter) => chapter.status === "complete").slice(-2),
            resume: wasInterrupted || continuationCount > 0,
            generationId,
          }),
        });
        if (!response.ok || !response.body) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error ?? "章节生成失败");
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        const applyEvent = (payload: ChapterStreamEvent | null) => {
          if (!payload || !isCurrentGeneration()) return;
          if (payload.type === "delta" && payload.delta) {
            streamChunkCount += 1;
            content = appendContinuation(content, payload.delta);
            setChaptersByBook((current) => ({
              ...current,
              [activeBook.id]: (current[activeBook.id] ?? chapters).map((chapter) => chapter.index === next.index
                ? { ...chapter, content }
                : chapter),
            }));
          }
          if (payload.type === "completed" || payload.type === "interrupted" || payload.type === "error") {
            terminal = payload.type;
            if (payload.error) finalError = payload.error;
            traceClientGeneration("STREAM TERMINAL", { generationId, serverGenerationId: payload.generationId ?? null, terminal, continuationCount, finishReason: payload.finishReason ?? null, uiStateLength: content.length, tail: content.slice(-100) });
          }
        };
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";
          events.forEach((event) => applyEvent(parseSseEvent(event)));
        }
        buffer += decoder.decode();
        if (buffer.trim()) applyEvent(parseSseEvent(buffer));
        if (!isCurrentGeneration()) return;
        if (terminal === "completed") {
          finished = true;
          break;
        }
        if (terminal === "error") break;
        continuationCount += 1;
        if (continuationCount <= MAX_AUTOMATIC_CONTINUATIONS) {
          traceClientGeneration("CONTINUATION TRIGGERED", { generationId, continuationCount, nextRequestId: `${activeBook.id}-${next.index}-${generationId}-${continuationCount}`, bufferLength: content.length, tail: content.slice(-100) });
          await delay(continuationCount === 1 ? 420 : 900);
        }
      }
      if (!isCurrentGeneration()) return;
      if (!content.trim()) throw new Error("本章没有生成有效正文，请稍后重试。");
      if (finished) {
        setChaptersByBook((current) => ({ ...current, [activeBook.id]: (current[activeBook.id] ?? chapters).map((chapter) => chapter.index === next.index ? { ...chapter, content, status: "complete", summary: "本章已完成，人物状态与伏笔记忆已同步更新。" } : chapter) }));
        setBooks((current) => current.map((book) => book.id === activeBook.id ? { ...book, completedChapters: Math.min(book.totalChapters, book.completedChapters + 1), currentWords: book.currentWords + content.length, updatedAt: "刚刚" } : book));
      } else {
        const message = finalError || "本章生成暂时中断，已保留正文。点击“继续完成本章”即可从断句处续写。";
        setError(message);
        setChaptersByBook((current) => ({ ...current, [activeBook.id]: (current[activeBook.id] ?? chapters).map((chapter) => chapter.index === next.index ? { ...chapter, content, status: "interrupted", summary: "正文暂时中断，已保留内容，可继续完成本章。" } : chapter) }));
      }
      requestAnimationFrame(() => {
        const domText = document.querySelector(".chapter-content")?.textContent ?? "";
        traceClientGeneration("DOM", { generationId, finished, continuationCount, chunkCount: streamChunkCount, uiStateLength: content.length, domLength: domText.length, tail: domText.slice(-100) });
      });
    } catch (cause) {
      if (!isCurrentGeneration()) return;
      setError(cause instanceof Error ? cause.message : "网络波动导致生成中断，请重试。已生成内容不会丢失。");
      setChaptersByBook((current) => ({ ...current, [activeBook.id]: (current[activeBook.id] ?? chapters).map((chapter) => chapter.index === next.index ? { ...chapter, content, status: content.trim() ? "interrupted" : "failed" } : chapter) }));
    } finally {
      if (isCurrentGeneration()) {
        activeGenerationId.current = null;
        setGenerating(false);
      }
    }
  }, [activeBook, chapters]);

  useEffect(() => {
    if (!activeBook || searchParams.get("generate") !== "1" || activeBook.completedChapters !== 0 || generating || autoGenerateStarted.current) return;
    autoGenerateStarted.current = true;
    const timer=window.setTimeout(()=>void generateChapter(),0);
    return()=>window.clearTimeout(timer);
  }, [searchParams, activeBook?.completedChapters, generating, generateChapter]);

  async function toggleFavorite() {
    if (!activeBook) return;
    const favorite = !activeBook.favorite;
    setBooks((current) => current.map((book) => book.id === activeBook.id ? { ...book, favorite } : book));
    await fetch(`/api/books/${activeBook.id}/favorite`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ favorite }) }).catch(() => undefined);
    captureProductEvent("favorite_toggled", { favorite });
  }

  function setFont(font: FontChoice) {
    if (!activeBook) return;
    setBooks((current) => current.map((book) => book.id === activeBook.id ? { ...book, font } : book));
    window.localStorage.setItem("moxi-preferred-font",font);
    captureProductEvent("font_changed", { font });
    void fetch(`/api/books/${activeBook.id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({font})}).catch(()=>undefined);
  }

  async function clearPersonalization(){
    setPreferenceCleared(true);
    await fetch("/api/preferences",{method:"DELETE"}).catch(()=>undefined);
  }

  async function exportBook(format: "txt" | "md") {
    if (!activeBook) return;
    const completed = chapters.filter((chapter) => chapter.status === "complete");
    const separator = format === "md" ? "\n\n" : "\r\n\r\n";
    const content = completed.map((chapter) => `${format === "md" ? "## " : ""}第${chapter.index}章 ${chapter.title}${separator}${chapter.content}`).join(separator);
    const blob = new Blob([`${activeBook.title}${separator}${content}`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `${activeBook.title}.${format}`; link.click(); URL.revokeObjectURL(url);
    captureProductEvent("book_exported", { format, chapter_count: completed.length });
  }

  if (loading) return <AppShell><main className="library-empty"><div className="empty-scroll"><span>墨</span><h1>正在启封书库</h1><p>稍候片刻，你的书卷正在归架。</p></div></main></AppShell>;
  if (!activeBook || !selectedChapter) return <AppShell><main className="library-empty"><div className="empty-scroll"><span>空</span><h1>书架尚空，正好落第一笔</h1><p>这里不会预放示例文章。完成一次“研墨成文”后，你亲手创作的书才会出现在这里。</p><a href="/studio">返回研墨设定</a><small>手机上也可以向右滑回上一页</small></div></main></AppShell>;

  return (
    <AppShell>
      <main className={`library-page ${night ? "night" : ""}`}>
        <aside className="library-sidebar">
          <h1>书架</h1>
          {([
            ["all", "全部作品", books.length], ["serial", "连载中", books.filter((book) => book.status === "serial").length],
            ["complete", "已完结", books.filter((book) => book.status === "complete").length], ["favorite", "我的收藏", books.filter((book) => book.favorite).length],
          ] as const).map(([value, label, count]) => <button type="button" key={value} onClick={() => setFilter(value)} className={filter === value ? "selected" : ""}><BookIcon size={17}/><span>{label}</span><b>{count}</b></button>)}
          <div className="sidebar-landscape" aria-hidden="true"><span>⌁</span></div>
        </aside>

        <section className="book-rail" aria-label="作品列表">
          <div className="rail-heading"><span>按最近更新</span><b>{visibleBooks.length} 卷</b></div>
          <div className="book-list">{visibleBooks.map((book) => (
            <button type="button" key={book.id} onClick={() => { setActiveId(book.id); setActiveChapter(1); }} className={`book-row ${book.id === activeBook.id ? "selected" : ""}`}>
              <span className="book-spine"><i>{book.title}</i><em>卷</em></span>
              <span className="book-meta"><small>{book.genres.join(" · ")} · {book.relationship}</small><strong>{book.totalChapters}章 · 约{formatChineseCount(book.targetWords)}字</strong><span>已生成 <b>{book.completedChapters}/{book.totalChapters}</b> 章</span><span>总字数 {book.currentWords.toLocaleString("zh-CN")}</span><time>{book.updatedAt}</time></span>
              <HeartIcon size={20} fill={book.favorite ? "currentColor" : "none"} className={book.favorite ? "favorite" : ""}/>
            </button>
          ))}</div>
        </section>

        <section className="reader-shell">
          <header className="reader-title"><div><h2>{activeBook.title}</h2><span>{activeBook.genres.join(" · ")} · {activeBook.relationship}</span></div><div><button type="button" className={`heart-button ${activeBook.favorite ? "favorite" : ""}`} onClick={toggleFavorite} aria-label={activeBook.favorite ? "取消收藏" : "收藏作品"}><HeartIcon fill={activeBook.favorite ? "currentColor" : "none"}/></button><button type="button" className="continue-button" onClick={generateChapter} disabled={generating || activeBook.completedChapters >= activeBook.totalChapters}><FeatherIcon size={18}/>{generating ? "正在续写…" : selectedChapter.status === "interrupted" ? "继续完成本章" : "继续生成下一章"}</button></div></header>
          <div className="reader-toolbar"><span>字体</span>{(["song", "wenkai", "source-serif"] as FontChoice[]).map((font, index) => <button type="button" key={font} className={activeBook.font === font ? "selected" : ""} onClick={() => setFont(font)}>{["宋体", "霞鹜文楷", "思源宋体"][index]}</button>)}<span>字号</span><button type="button" onClick={() => setFontSize((size) => Math.max(14, size - 1))}>A−</button><button type="button" onClick={() => setFontSize((size) => Math.min(26, size + 1))}>A+</button><button type="button" onClick={() => setNight((value) => !value)}><MoonIcon size={16}/>夜间</button><div className="export-menu"><button type="button" onClick={() => exportBook("txt")}><DownloadIcon size={16}/>导出 TXT</button><button type="button" onClick={() => exportBook("md")}>MD</button></div></div>
          <div className="reader-body">
            <aside className="chapter-list"><h3>章节目录 <small>悬停可阅梗概</small></h3>{chapters.map((chapter) => <button type="button" key={chapter.id} onClick={() => setActiveChapter(chapter.index)} className={chapter.index === selectedChapter.index ? "selected" : ""} disabled={chapter.status === "pending"} aria-describedby={`chapter-outline-${chapter.id}`}><span>第{chapter.index}章</span><em>{chapter.title}</em><i>{chapter.status === "complete" ? "✓" : chapter.status === "generating" ? "墨" : chapter.status === "interrupted" || chapter.status === "failed" ? "!" : "◇"}</i><span id={`chapter-outline-${chapter.id}`} role="tooltip" className="chapter-outline">{chapter.summary || "本章尚待落笔。"}</span></button>)}<button type="button" className="outline-button" onClick={generateChapter} disabled={generating}><PlusIcon size={16}/>{selectedChapter.status === "interrupted" ? "继续完成本章" : "续写下一章"}</button></aside>
            <article className={`chapter-content font-${activeBook.font}`} style={{ fontSize }}><h3>第{selectedChapter.index}章　{selectedChapter.title}</h3>{selectedChapter.status === "generating" && !selectedChapter.content && <p className="ink-loading">墨迹正在纸上洇开……</p>}{(selectedChapter.content || "此章尚未落笔。").split("\n\n").map((paragraph, index) => <p key={index}>{paragraph}</p>)}{selectedChapter.status === "interrupted" && <aside className="chapter-interrupted" role="status"><strong>本章生成暂时中断</strong><span>已保留现有正文；点击“继续完成本章”会从末尾自然续写。</span><button type="button" onClick={generateChapter} disabled={generating}>继续完成本章</button></aside>}</article>
          </div>
          <footer className="preference-footer"><div><h3>偏好印记 <small>收藏会更新 24 维风格向量，并影响下一次生成</small></h3><div>{preferenceCleared ? <span>尚未形成新的偏好</span> : activeBook.favorite ? [...activeBook.genres, activeBook.relationship, "已融入个性化向量"].map((tag) => <span key={tag}>{tag}</span>) : <span>点亮爱心后，系统才会学习这本书的风格倾向</span>}</div></div><button type="button" onClick={clearPersonalization} disabled={preferenceCleared}>{preferenceCleared?"已清除":"清除个性化偏好"}</button></footer>
          {error && <div className="generation-error" role="alert"><AlertIcon/><div><strong>{selectedChapter.status === "interrupted" ? "生成暂时中断" : "生成失败"}</strong><p>{error}</p></div><button type="button" onClick={generateChapter}>{selectedChapter.status === "interrupted" ? "继续完成本章" : "重试"}</button></div>}
        </section>
      </main>
    </AppShell>
  );
}
