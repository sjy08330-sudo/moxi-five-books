"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "./app-shell";
import { AlertIcon, BookIcon, DownloadIcon, FeatherIcon, HeartIcon, MoonIcon, PlusIcon } from "./icons";
import { DEMO_OUTLINE } from "@/lib/constants";
import { formatChineseCount } from "@/lib/story";
import type { BookPlan, Chapter, FontChoice, LibraryBook, StoryDraft } from "@/lib/types";

const DEMO_CHAPTER = `雨丝斜斜地穿过青瓦，夜色浓得化不开。\n\n城南的长乐巷里，纸灯一盏盏亮起，又在风里摇晃。沈砚舟站在巷口，指尖捏着一封被雨水洇湿的信。墨迹晕开，唯有末尾一行小字尚能辨认——\n\n「戌时三刻，灯下见。」\n\n他抬眼望向巷深处那盏未熄的灯。灯影后的人影修长，似在等他，又似早已看穿他的迟疑。\n\n沈砚舟没有立刻回应。他记得三年前的那场大火，记得火场里那双没有再握住他的手，也记得此后每一个雨夜，这盏灯始终亮着。`;

const DEMO_BOOKS: LibraryBook[] = [
  { id: "demo-spring-lamp", title: "春灯照故人", genres: ["古风", "悬疑"], relationship: "双男主", totalChapters: 10, completedChapters: 3, targetWords: 50000, currentWords: 8732, status: "serial", favorite: true, updatedAt: "今日 21:47", font: "song" },
  { id: "demo-ink", title: "墨痕录", genres: ["古风", "权谋"], relationship: "群像", totalChapters: 24, completedChapters: 18, targetWords: 120000, currentWords: 88305, status: "serial", favorite: false, updatedAt: "昨日 16:22", font: "source-serif" },
  { id: "demo-river", title: "山河枕雪", genres: ["武侠", "言情"], relationship: "女主", totalChapters: 15, completedChapters: 15, targetWords: 70000, currentWords: 71902, status: "complete", favorite: false, updatedAt: "三日前 11:03", font: "wenkai" },
  { id: "demo-wind", title: "长风不渡", genres: ["古风", "爱情"], relationship: "双男主", totalChapters: 8, completedChapters: 2, targetWords: 30000, currentWords: 10409, status: "serial", favorite: false, updatedAt: "五月初七 09:41", font: "song" },
];

function makeChapters(book: LibraryBook, plan?: BookPlan): Chapter[] {
  const names = plan?.outline.map((item) => item.title) ?? DEMO_OUTLINE;
  return Array.from({ length: book.totalChapters }, (_, index) => ({
    id: `${book.id}-${index + 1}`,
    index: index + 1,
    title: names[index] ?? `第${index + 1}章`,
    content: index < book.completedChapters ? DEMO_CHAPTER : "",
    summary: index < book.completedChapters ? "一封旧信将两位故人重新引到同一场未结的旧案前。" : "",
    status: index < book.completedChapters ? "complete" : "pending",
  }));
}

export function LibraryWorkspace() {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("book");
  const [books, setBooks] = useState(DEMO_BOOKS);
  const [activeId, setActiveId] = useState(requestedId ?? DEMO_BOOKS[0]!.id);
  const [chaptersByBook, setChaptersByBook] = useState<Record<string, Chapter[]>>(() => Object.fromEntries(DEMO_BOOKS.map((book) => [book.id, makeChapters(book)])));
  const [activeChapter, setActiveChapter] = useState(1);
  const [filter, setFilter] = useState<"all" | "serial" | "complete" | "favorite">("all");
  const [fontSize, setFontSize] = useState(18);
  const [night, setNight] = useState(false);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [preferenceCleared,setPreferenceCleared]=useState(false);
  const isDemo=process.env.NEXT_PUBLIC_DEMO_MODE==="true" || process.env.NEXT_PUBLIC_AUTH_REQUIRED!=="true";

  useEffect(()=>{
    if(isDemo)return;
    let cancelled=false;
    void fetch("/api/books").then(async(response)=>{if(!response.ok)throw new Error("书库读取失败");return response.json() as Promise<{books:LibraryBook[]}>;}).then(({books:remoteBooks})=>{
      if(cancelled||!remoteBooks.length)return;
      setBooks(remoteBooks);setActiveId((current)=>remoteBooks.some((book)=>book.id===current)?current:remoteBooks[0]!.id);
    }).catch((cause)=>{if(!cancelled)setError(cause instanceof Error?cause.message:"书库读取失败");});
    return()=>{cancelled=true;};
  },[isDemo]);

  useEffect(()=>{
    if(isDemo||activeId.startsWith("demo-"))return;
    let cancelled=false;
    void fetch(`/api/books/${activeId}`).then(async(response)=>{if(!response.ok)throw new Error("作品读取失败");return response.json() as Promise<{book:LibraryBook;chapters:Chapter[]}>;}).then((data)=>{
      if(cancelled)return;
      setBooks((current)=>current.map((book)=>book.id===data.book.id?data.book:book));
      setChaptersByBook((current)=>({...current,[data.book.id]:data.chapters}));
    }).catch((cause)=>{if(!cancelled)setError(cause instanceof Error?cause.message:"作品读取失败");});
    return()=>{cancelled=true;};
  },[activeId,isDemo]);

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
          const created: LibraryBook = { id: plan.id, title: plan.title, genres: draft.genres, relationship: draft.genres.includes("男同") ? "双男主" : draft.genres.includes("女同") ? "双女主" : "双主角", totalChapters: draft.chapterCount, completedChapters: 0, targetWords, currentWords: 0, status: "serial", favorite: false, updatedAt: "刚刚", font: draft.font };
          setBooks((current) => [created, ...current]);
          setChaptersByBook((current) => ({ ...current, [plan.id]: makeChapters(created, plan) }));
        }
        setActiveId(plan.id);
      } catch { /* Ignore damaged local demo draft. */ }
    },0);
    return()=>window.clearTimeout(timer);
  }, [requestedId, books]);

  const activeBook = books.find((book) => book.id === activeId) ?? books[0]!;
  const chapters = chaptersByBook[activeBook.id] ?? makeChapters(activeBook);
  const selectedChapter = chapters.find((chapter) => chapter.index === activeChapter) ?? chapters[0]!;
  const visibleBooks = useMemo(() => books.filter((book) => filter === "all" || (filter === "favorite" ? book.favorite : book.status === filter)), [books, filter]);

  const generateChapter = useCallback(async () => {
    const next = chapters.find((chapter) => chapter.status !== "complete");
    if (!next) return;
    setGenerating(true); setError(""); setActiveChapter(next.index);
    setChaptersByBook((current) => ({ ...current, [activeBook.id]: chapters.map((chapter) => chapter.index === next.index ? { ...chapter, status: "generating", content: "" } : chapter) }));
    try {
      const response = await fetch(`/api/books/${activeBook.id}/chapters/${next.index}/generate`, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": `${activeBook.id}-${next.index}` }, body: JSON.stringify({ title: activeBook.title, chapter: next, recentChapters: chapters.filter((chapter) => chapter.status === "complete").slice(-2) }) });
      if (!response.ok || !response.body) { const body = await response.json().catch(() => ({})); throw new Error(body.error ?? "章节生成失败"); }
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let content = ""; let buffer = "";
      while (true) {
        const { value, done } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n"); buffer = events.pop() ?? "";
        for (const event of events) {
          const dataLine = event.split("\n").find((line) => line.startsWith("data: "));
          if (!dataLine) continue;
          const payload = JSON.parse(dataLine.slice(6)) as { type: string; delta?: string; error?: string };
          if (payload.type === "delta" && payload.delta) {
            content += payload.delta;
            setChaptersByBook((current) => ({ ...current, [activeBook.id]: (current[activeBook.id] ?? chapters).map((chapter) => chapter.index === next.index ? { ...chapter, content } : chapter) }));
          }
          if (payload.type === "error") throw new Error(payload.error ?? "章节生成失败");
        }
      }
      setChaptersByBook((current) => ({ ...current, [activeBook.id]: (current[activeBook.id] ?? chapters).map((chapter) => chapter.index === next.index ? { ...chapter, content: content || DEMO_CHAPTER, status: "complete", summary: "新线索浮出水面，两位主角的信任向前推进。" } : chapter) }));
      setBooks((current) => current.map((book) => book.id === activeBook.id ? { ...book, completedChapters: Math.min(book.totalChapters, book.completedChapters + 1), currentWords: book.currentWords + (content || DEMO_CHAPTER).length, updatedAt: "刚刚" } : book));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "网络波动导致生成中断，请重试。已生成内容不会丢失。");
      setChaptersByBook((current) => ({ ...current, [activeBook.id]: (current[activeBook.id] ?? chapters).map((chapter) => chapter.index === next.index ? { ...chapter, status: "failed" } : chapter) }));
    } finally { setGenerating(false); }
  }, [activeBook, chapters]);

  useEffect(() => {
    if (searchParams.get("generate") !== "1" || activeBook.completedChapters !== 0 || generating) return;
    const timer=window.setTimeout(()=>void generateChapter(),0);
    return()=>window.clearTimeout(timer);
  }, [searchParams, activeBook.completedChapters, generating, generateChapter]);

  async function toggleFavorite() {
    const favorite = !activeBook.favorite;
    setBooks((current) => current.map((book) => book.id === activeBook.id ? { ...book, favorite } : book));
    await fetch(`/api/books/${activeBook.id}/favorite`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ favorite }) }).catch(() => undefined);
  }

  function setFont(font: FontChoice) {
    setBooks((current) => current.map((book) => book.id === activeBook.id ? { ...book, font } : book));
    window.localStorage.setItem("moxi-preferred-font",font);
    if(!isDemo)void fetch(`/api/books/${activeBook.id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({font})}).catch(()=>undefined);
  }

  async function clearPersonalization(){
    setPreferenceCleared(true);
    if(!isDemo)await fetch("/api/preferences",{method:"DELETE"}).catch(()=>undefined);
  }

  async function exportBook(format: "txt" | "md") {
    const completed = chapters.filter((chapter) => chapter.status === "complete");
    const separator = format === "md" ? "\n\n" : "\r\n\r\n";
    const content = completed.map((chapter) => `${format === "md" ? "## " : ""}第${chapter.index}章 ${chapter.title}${separator}${chapter.content}`).join(separator);
    const blob = new Blob([`${activeBook.title}${separator}${content}`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `${activeBook.title}.${format}`; link.click(); URL.revokeObjectURL(url);
  }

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
          <header className="reader-title"><div><h2>{activeBook.title}</h2><span>{activeBook.genres.join(" · ")} · {activeBook.relationship}</span></div><div><button type="button" className={`heart-button ${activeBook.favorite ? "favorite" : ""}`} onClick={toggleFavorite} aria-label={activeBook.favorite ? "取消收藏" : "收藏作品"}><HeartIcon fill={activeBook.favorite ? "currentColor" : "none"}/></button><button type="button" className="continue-button" onClick={generateChapter} disabled={generating || activeBook.completedChapters >= activeBook.totalChapters}><FeatherIcon size={18}/>{generating ? "正在续写…" : "继续生成下一章"}</button></div></header>
          <div className="reader-toolbar"><span>字体</span>{(["song", "wenkai", "source-serif"] as FontChoice[]).map((font, index) => <button type="button" key={font} className={activeBook.font === font ? "selected" : ""} onClick={() => setFont(font)}>{["宋体", "霞鹜文楷", "思源宋体"][index]}</button>)}<span>字号</span><button type="button" onClick={() => setFontSize((size) => Math.max(14, size - 1))}>A−</button><button type="button" onClick={() => setFontSize((size) => Math.min(26, size + 1))}>A+</button><button type="button" onClick={() => setNight((value) => !value)}><MoonIcon size={16}/>夜间</button><div className="export-menu"><button type="button" onClick={() => exportBook("txt")}><DownloadIcon size={16}/>导出 TXT</button><button type="button" onClick={() => exportBook("md")}>MD</button></div></div>
          <div className="reader-body">
            <aside className="chapter-list"><h3>章节目录</h3>{chapters.map((chapter) => <button type="button" key={chapter.id} onClick={() => setActiveChapter(chapter.index)} className={chapter.index === selectedChapter.index ? "selected" : ""} disabled={chapter.status === "pending"}><span>第{chapter.index}章</span><em>{chapter.title}</em><i>{chapter.status === "complete" ? "✓" : chapter.status === "generating" ? "墨" : chapter.status === "failed" ? "!" : "◇"}</i></button>)}<button type="button" className="outline-button" onClick={generateChapter} disabled={generating}><PlusIcon size={16}/>续写下一章</button></aside>
            <article className={`chapter-content font-${activeBook.font}`} style={{ fontSize }}><h3>第{selectedChapter.index}章　{selectedChapter.title}</h3>{selectedChapter.status === "generating" && !selectedChapter.content && <p className="ink-loading">墨迹正在纸上洇开……</p>}{(selectedChapter.content || "此章尚未落笔。").split("\n\n").map((paragraph, index) => <p key={index}>{paragraph}</p>)}</article>
          </div>
          <footer className="preference-footer"><div><h3>偏好印记 <small>基于收藏逐渐调整，可随时清除</small></h3><div>{preferenceCleared?<span>尚未形成新的偏好</span>:["慢热关系", "机锋对白", "古风悬疑", "克制情绪", "旧案重提", activeBook.relationship].map((tag) => <span key={tag}>{tag}</span>)}</div></div><button type="button" onClick={clearPersonalization} disabled={preferenceCleared}>{preferenceCleared?"已清除":"清除个性化偏好"}</button></footer>
          {error && <div className="generation-error" role="alert"><AlertIcon/><div><strong>生成失败</strong><p>{error}</p></div><button type="button" onClick={generateChapter}>重试</button></div>}
        </section>
      </main>
    </AppShell>
  );
}
