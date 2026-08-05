export type SourceRights = "public_domain" | "licensed" | "blocked" | "unknown";
export type NormalizedNovel = { title: string; author?: string; sourceUrl?: string; encoding: "utf-8" | "gb18030"; chapters: Array<{title:string;content:string}> };

export interface NovelSourceAdapter {
  readonly name: string;
  canHandle(url: URL): boolean;
  checkRights(url: URL): Promise<{allowed:boolean;status:SourceRights;reason:string}>;
  fetch(url: URL, signal?: AbortSignal): Promise<NormalizedNovel>;
}

export function decodeNovel(bytes: Uint8Array) {
  const utf8=new TextDecoder("utf-8",{fatal:false}).decode(bytes);
  const bad=(utf8.match(/�/g)??[]).length;
  if(bad===0) return {text:utf8.replace(/^\uFEFF/,""),encoding:"utf-8" as const};
  return {text:new TextDecoder("gb18030").decode(bytes),encoding:"gb18030" as const};
}

export function cleanNovelText(text:string){
  return text.replace(/^.*(?:小说下载|本作品来自互联网|购买正版).*$/gim,"").replace(/https?:\/\/\S+/g,"").replace(/\n{4,}/g,"\n\n").trim();
}

export function splitNovelChapters(text:string){
  const clean=cleanNovelText(text); const heading=/^\s*((?:第[零一二三四五六七八九十百千万0-9０-９]+[章节卷回部])|番外|楔子|序章|尾声)([^\n]*)$/gm;
  const matches=[...clean.matchAll(heading)]; if(!matches.length)return [{title:"正文",content:clean}];
  return matches.map((match,index)=>({title:`${match[1]}${match[2]}`.trim(),content:clean.slice((match.index??0)+match[0].length,matches[index+1]?.index??clean.length).trim()})).filter((chapter)=>chapter.content.length>0);
}

export function sourceImportEnabled(){return process.env.ENABLE_SOURCE_IMPORT==="true";}
