import type { BookPlan, OutlineChapter, StoryDraft } from "./types";

export type StoryCharacter = {
  id: string;
  name: string;
  role: string;
  age: string;
  appearance_key_features: string[];
  personality: string[];
  public_persona: string;
  private_persona: string;
  goal: string;
  motivation: string;
  fear: string;
  weakness: string;
  contradiction: string;
  secret: string;
  values: string[];
  habits: string[];
  speech_pattern: string;
  daily_life: string[];
  relationships: string[];
  knowledge: string[];
  misbelief: string;
  current_state: string;
  side_character_agency?: {
    current_problem: string;
    daily_schedule: string;
    personal_stakes: string;
  };
};

export type CharacterArc = {
  character_id: string;
  start_state: string;
  misbelief: string;
  pressure: string;
  turning_points: Array<{ chapter: number; event: string; direction: "advance" | "regression" | "reframe" }>;
  regression: string[];
  end_state: "成长" | "堕落" | "和解" | "接受" | "失败" | "保持不变";
};

export type StoryRelationship = {
  id: string;
  characterA: string;
  characterB: string;
  relationship_type: string;
  surface_relationship: string;
  real_relationship: string;
  conflict: string;
  trust_level: number;
  dependency: number;
  power_balance: string;
  knowledge_gap: string;
  emotional_distance: number;
  unspoken_feelings: string;
  shared_history: string;
  unspoken_issue: string;
  current_state: string;
  shared_experience: string[];
};

export type StoryMotif = {
  motif: string;
  first_meaning: string;
  appearances: Array<{ chapter: number; context: string; meaning: string }>;
  current_meaning: string;
  character_association: string[];
  emotional_association: string;
  planned_payoff: string;
};

export type StoryBible = {
  version: 2;
  work: {
    title: string;
    genre: string[];
    subgenre: string[];
    tone: string;
    POV: string;
    narrative_distance: string;
    target_length: string;
    themes: string[];
  };
  world: {
    world_rules: string[];
    era: string;
    social_context: string;
    locations: string[];
    institutions: string[];
    technology_or_magic_rules: string[];
    cultural_elements: string[];
  };
  characters: StoryCharacter[];
  relationships: StoryRelationship[];
  timeline: Array<{ event: string; chapter: number; time: string; participants: string[]; consequence: string }>;
  secrets: Array<{ secret: string; who_knows: string[]; who_does_not_know: string[]; reader_knows: boolean; reveal_plan: string }>;
  foreshadowing: Array<{ setup: string; chapter_planted: number; target_payoff: number; status: "planned" | "planted" | "payoff" }>;
  unresolved: { mysteries: string[]; conflicts: string[]; promises: string[]; questions: string[]; debts: string[]; threats: string[] };
  motifs: StoryMotif[];
  character_arcs: CharacterArc[];
  scene_history: Array<{ chapter: number; purpose: string; side_character?: string; daily_life?: string; motif?: string }>;
  detail_layer: { domains: string[]; recurring_details: string[]; usage_rule: string };
  continuity: { last_updated_chapter: number; current_story_state: string; recent_changes: string[]; editorial_notes: string[] };
};

export type ScenePlan = {
  chapter: number;
  purpose: string;
  active_characters: string[];
  side_character?: { name: string; agenda: string; interruption: string };
  daily_life?: { detail: string; function: string };
  motif?: { motif: string; meaning: string; instruction: string };
  foreshadowing?: { setup: string; instruction: string };
  cultural_detail?: string;
  continuity_guardrails: string[];
  editor_directives: string[];
};

export type WritingSmellReport = { score: number; warnings: string[]; editor_directives: string[] };

const DIRECT_GROWTH_PATTERNS = ["终于明白", "这一刻.*意识到", "已经不是从前的自己", "某种东西悄然改变"];
const DAILY_DETAILS = ["吃到一半凉掉的饭", "下班高峰的电梯", "湿鞋踩过门垫", "忘带钥匙后的等待", "手机只剩一格电", "收银台前排错的队", "同事没说完的抱怨", "天气打乱原定行程"];

function clean(value: string, fallback: string) {
  const result = value.replace(/\s+/g, " ").trim();
  return result || fallback;
}

function shortName(card: string, fallback: string) {
  return clean(card.split(/[，,。；;（(\s]/)[0] ?? "", fallback).slice(0, 12);
}

function genreContext(genres: string[]) {
  const joined = genres.join("·");
  if (/修真|仙侠|武侠/.test(joined)) return { era: "架空古代", context: "门派、城镇与江湖秩序彼此牵动", domain: "礼俗、行旅与修行日常" };
  if (/科幻|末世/.test(joined)) return { era: "近未来", context: "技术进入普通工作与家庭生活", domain: "设备维护、公共设施与职业流程" };
  if (/民国|古风|宫廷|年代/.test(joined)) return { era: "历史或架空历史时期", context: "礼制、阶层与地域生活构成行动代价", domain: "衣食住行、礼俗与地方行业" };
  if (/刑侦|悬疑/.test(joined)) return { era: "当代", context: "工作制度与私人生活同时影响线索推进", domain: "办案流程、证物与警局日常" };
  if (/美食/.test(joined)) return { era: "当代", context: "城市日常由饮食劳动与熟客关系串联", domain: "后厨、采购、食材与同行语言" };
  if (/电竞|体育/.test(joined)) return { era: "当代", context: "训练、赛程与公众评价塑造人物选择", domain: "训练流程、器材与团队工作" };
  return { era: "当代", context: "工作、家庭与社区生活共同构成世界阻力", domain: "职业习惯、通勤与城市生活" };
}

function character(id: string, card: string, role: string, otherName: string, isSide = false): StoryCharacter {
  const name = shortName(card, role);
  const descriptor = card.includes(name) ? card.slice(name.length).replace(/^[，,：:\s]+/, "") : card;
  return {
    id,
    name,
    role,
    age: "未明确，随情节自然揭示",
    appearance_key_features: ["不以标签化外貌替代行动"],
    personality: ["有自己的判断", "会在压力下暴露矛盾"],
    public_persona: descriptor || `${role}，看起来比实际更镇定`,
    private_persona: `不愿轻易让${otherName}看见的犹豫与执念`,
    goal: `解决与“${role}”相关的眼前难题`,
    motivation: "不让过去的选择重复造成伤害",
    fear: "在关键时刻再次失去掌控或辜负他人",
    weakness: "习惯把真正需求藏在可执行的事后面",
    contradiction: "渴望被理解，却先用距离保护自己",
    secret: "有一段尚未说出口的经历会改变他人判断",
    values: ["兑现承诺", "保留体面"],
    habits: ["紧张时先处理手边的小事，再回答重要问题"],
    speech_pattern: "少解释，多用具体事实或反问回应",
    daily_life: ["有不会因主角到来而暂停的工作与生活安排"],
    relationships: otherName ? [`与${otherName}的关系仍有信息差`] : [],
    knowledge: ["掌握一部分线索，但并不全知"],
    misbelief: "只要独自承担，就能避免牵连别人",
    current_state: "故事开始前的平衡正被打破",
    ...(isSide ? { side_character_agency: { current_problem: "一件与主角无关但会影响其选择的现实麻烦", daily_schedule: "有固定工作、家务或约定，不会原地等待主角", personal_stakes: "做错选择会损失自己的关系、收入或安全" } } : {}),
  };
}

/** Creates a complete, per-book long-term memory without replacing the existing plan/router. */
export function createInitialStoryBible(draft: StoryDraft, plan: BookPlan): StoryBible {
  const context = genreContext(draft.genres);
  const protagonistA = character("character-a", plan.protagonistA, "主角甲", shortName(plan.protagonistB, "主角乙"));
  const protagonistB = character("character-b", plan.protagonistB, "主角乙", protagonistA.name);
  const side = character("side-witness", "林掌柜，正在处理自己的账目和家事", "重要配角", protagonistA.name, true);
  const relationshipId = "relationship-a-b";
  const motif = clean(plan.coreElement, "反复出现的核心物件");
  return {
    version: 2,
    work: { title: plan.title, genre: draft.genres, subgenre: draft.dynamics, tone: draft.tone, POV: draft.perspective, narrative_distance: "贴近人物感官与选择，不代替读者下结论", target_length: `${draft.chapterCount}章·${draft.lengthMode}`, themes: [...draft.relationships, ...draft.dynamics, "选择的代价"] },
    world: { world_rules: plan.worldRules, era: context.era, social_context: context.context, locations: ["故事起点", ...draft.customElements].slice(0, 4), institutions: ["人物工作与生活所在的组织"], technology_or_magic_rules: plan.worldRules, cultural_elements: [context.domain] },
    characters: [protagonistA, protagonistB, side],
    relationships: [{ id: relationshipId, characterA: protagonistA.id, characterB: protagonistB.id, relationship_type: draft.relationships.join("、"), surface_relationship: "因共同事件被迫靠近", real_relationship: "彼此需要却都保留关键部分", conflict: "信息不对称与不同的承担方式", trust_level: 0.32, dependency: 0.18, power_balance: "暂不稳定", knowledge_gap: "双方各自掌握一段不能立刻交出的信息", emotional_distance: 0.78, unspoken_feelings: "在意被误读成防备", shared_history: "一个尚未被完整讲述的共同节点", unspoken_issue: "谁应该先说出真相", current_state: "正在建立合作边界", shared_experience: [] }],
    timeline: [{ event: plan.logline, chapter: 0, time: "故事开始前", participants: [protagonistA.name, protagonistB.name], consequence: "原有生活被核心事件打断" }],
    secrets: [{ secret: `“${motif}”背后有一段被隐去的经历`, who_knows: [protagonistB.name], who_does_not_know: [protagonistA.name], reader_knows: false, reveal_plan: "通过行动后果与证据逐层揭示，不用旁白一次说明" }],
    foreshadowing: [{ setup: `核心元素“${motif}”的异常来源`, chapter_planted: 1, target_payoff: Math.max(2, Math.ceil(draft.chapterCount * 0.7)), status: "planned" }],
    unresolved: { mysteries: [`${motif}真正指向什么`], conflicts: ["主角对承担方式的分歧"], promises: [], questions: ["谁在隐瞒关键信息"], debts: [], threats: ["核心事件会侵入人物的日常生活"] },
    motifs: [{ motif, first_meaning: "陌生事件的入口", appearances: [], current_meaning: "尚未被赋予固定含义", character_association: [protagonistA.name, protagonistB.name], emotional_association: "戒备与好奇并存", planned_payoff: "在人物关系改变后，以不同语境回收" }],
    character_arcs: [protagonistA, protagonistB].map((item) => ({ character_id: item.id, start_state: "用既有习惯维持可控生活", misbelief: item.misbelief, pressure: "每一次推进都要求他在控制与信任之间选择", turning_points: [], regression: ["受压时重新逃避沟通", "把关系问题伪装成事务问题"], end_state: "成长" })),
    scene_history: [],
    detail_layer: { domains: [context.domain], recurring_details: ["不抢戏的职业工具、天气与生活流程"], usage_rule: "细节必须服务人物、关系、情绪、世界或真实感中的至少一项；不写百科条目。" },
    continuity: { last_updated_chapter: 0, current_story_state: "开局：人物各自的日常被共同事件打断", recent_changes: [], editorial_notes: [] },
  };
}

function chapterObjective(chapter: OutlineChapter | undefined, chapterNumber: number) {
  return clean(chapter?.summary ?? "", `第${chapterNumber}章让人物目标、关系或世界状态发生具体变化`);
}

export function planScene(bible: StoryBible, chapter: OutlineChapter | undefined, chapterNumber: number): ScenePlan {
  const leads = bible.characters.filter((item) => item.role === "主角甲" || item.role === "主角乙");
  const sideCharacters = bible.characters.filter((item) => item.side_character_agency);
  const side = sideCharacters[(chapterNumber - 1) % Math.max(sideCharacters.length, 1)];
  const motif = bible.motifs.find((item) => !item.appearances.some((appearance) => appearance.chapter === chapterNumber));
  const foreshadowing = bible.foreshadowing.find((item) => item.status !== "payoff" && item.target_payoff >= chapterNumber);
  const includeDailyLife = chapterNumber % 3 !== 0;
  const detail = DAILY_DETAILS[(chapterNumber + bible.scene_history.length) % DAILY_DETAILS.length]!;
  const cultural = bible.detail_layer.domains[(chapterNumber - 1) % bible.detail_layer.domains.length];
  return {
    chapter: chapterNumber,
    purpose: chapterObjective(chapter, chapterNumber),
    active_characters: leads.map((item) => item.name),
    ...(side ? { side_character: { name: side.name, agenda: side.side_character_agency!.current_problem, interruption: `主角的到来会打断其原本的安排：${side.side_character_agency!.daily_schedule}` } } : {}),
    ...(includeDailyLife ? { daily_life: { detail, function: chapterNumber % 2 ? "用来显出人物习惯或关系温度，不必承担主线信息" : "让环境对行动产生实际阻力" } } : {}),
    ...(motif ? { motif: { motif: motif.motif, meaning: motif.current_meaning, instruction: "若自然出现，必须让它在本章获得不同于上次的语境；不要刻意提醒读者。" } } : {}),
    ...(foreshadowing ? { foreshadowing: { setup: foreshadowing.setup, instruction: "仅以可感知的细节、选择或后果种下，不解释其未来用途。" } } : {}),
    ...(cultural ? { cultural_detail: `${cultural}：只让人物在使用、工作、犯错或交流时带出一笔。` } : {}),
    continuity_guardrails: ["角色只说自己已知的信息", "关系变化必须由本章发生的具体事件造成", "不要把配角写成等待主角触发的道具"],
    editor_directives: ["人物变化通过动作、习惯、选择和说话方式呈现", "避免总结式心理宣言与万能抽象句", "场景要有可见的时间、地点和正在进行的事"],
  };
}

function meaningfulSentence(content: string, term: string, fallback: string) {
  const sentence = content.split(/(?<=[。！？])/).find((item) => item.includes(term) && item.trim().length >= 12);
  return clean(sentence?.trim().slice(0, 90) ?? "", fallback);
}

export function detectWritingSmell(content: string): WritingSmellReport {
  const warnings: string[] = [];
  for (const source of DIRECT_GROWTH_PATTERNS) {
    if (new RegExp(source).test(content)) warnings.push(`出现直接宣告人物变化的表达：“${source.replace(".*", "…")}”`);
  }
  const paragraphs = content.split(/\n\s*\n/).filter(Boolean);
  if (paragraphs.length < 2) warnings.push("场景分段较少，可能缺少呼吸与节奏变化");
  if (!/[，。！？]/.test(content)) warnings.push("标点密度异常，阅读节奏可能失衡");
  const score = Math.max(0, 100 - warnings.length * 18);
  return { score, warnings, editor_directives: warnings.length ? ["下一章不要解释人物是否成长；用一次可见的选择、停顿或习惯变化让读者自行判断。", "保留具体场景动作，删减泛化的情绪结论。"] : ["延续通过具体选择而非解释性旁白呈现变化的写法。"] };
}

/** Updates only structured memory. It never rewrites the chapter text the reader already received. */
export function applyCompletedChapterToBible(bible: StoryBible, chapter: OutlineChapter | undefined, chapterNumber: number, content: string): StoryBible {
  const next: StoryBible = JSON.parse(JSON.stringify(bible)) as StoryBible;
  const scene = planScene(next, chapter, chapterNumber);
  const event = chapterObjective(chapter, chapterNumber);
  if (!next.timeline.some((item) => item.chapter === chapterNumber)) next.timeline.push({ event, chapter: chapterNumber, time: `第${chapterNumber}章`, participants: scene.active_characters, consequence: "人物与世界状态已记录，等待后续章节验证" });
  for (const item of next.characters) {
    if (content.includes(item.name)) item.current_state = meaningfulSentence(content, item.name, `${item.name}在第${chapterNumber}章中被卷入新的选择`);
  }
  const relationship = next.relationships[0];
  if (relationship) {
    relationship.current_state = `第${chapterNumber}章后：${event}`;
    relationship.shared_experience.push(`第${chapterNumber}章共同经历：${event}`);
    relationship.shared_experience = relationship.shared_experience.slice(-8);
    relationship.trust_level = Math.min(0.95, Math.round((relationship.trust_level + 0.04) * 100) / 100);
    relationship.emotional_distance = Math.max(0.08, Math.round((relationship.emotional_distance - 0.03) * 100) / 100);
  }
  for (const arc of next.character_arcs) {
    const character = next.characters.find((item) => item.id === arc.character_id);
    if (character && content.includes(character.name) && (chapterNumber === 1 || chapterNumber % 3 === 0)) arc.turning_points.push({ chapter: chapterNumber, event, direction: chapterNumber % 6 === 0 ? "regression" : "advance" });
  }
  for (const motif of next.motifs) {
    if (content.includes(motif.motif)) {
      const context = meaningfulSentence(content, motif.motif, `第${chapterNumber}章中再次出现`);
      const meaning = motif.appearances.length === 0 ? motif.first_meaning : `与第${chapterNumber}章的具体选择相连`;
      motif.appearances.push({ chapter: chapterNumber, context, meaning });
      motif.current_meaning = meaning;
    }
  }
  for (const item of next.foreshadowing) {
    if (item.status === "planned" && chapterNumber >= item.chapter_planted) item.status = "planted";
    if (item.status === "planted" && chapterNumber >= item.target_payoff) item.status = "payoff";
  }
  next.scene_history.push({ chapter: chapterNumber, purpose: scene.purpose, side_character: scene.side_character?.name, daily_life: scene.daily_life?.detail, motif: scene.motif?.motif });
  next.scene_history = next.scene_history.slice(-12);
  const smell = detectWritingSmell(content);
  next.continuity = { last_updated_chapter: chapterNumber, current_story_state: event, recent_changes: [`第${chapterNumber}章：${event}`, ...next.continuity.recent_changes].slice(0, 8), editorial_notes: smell.editor_directives };
  return next;
}

export function compactCanon(bible: StoryBible) {
  return {
    current_story_state: bible.continuity.current_story_state,
    recent_changes: bible.continuity.recent_changes.slice(0, 5),
    character_states: bible.characters.map((item) => ({ name: item.name, state: item.current_state, habit: item.habits[0], misbelief: item.misbelief })),
    relationship_states: bible.relationships.map((item) => ({ pair: `${item.characterA}/${item.characterB}`, state: item.current_state, trust: item.trust_level, distance: item.emotional_distance })),
    unresolved_hooks: bible.unresolved,
    motifs: bible.motifs.map((item) => ({ motif: item.motif, meaning: item.current_meaning, last: item.appearances.at(-1) })),
    editorial_notes: bible.continuity.editorial_notes,
  };
}

export function formatStoryBibleForPrompt(bible: StoryBible | null | undefined) {
  if (!bible) return null;
  return {
    work: bible.work,
    world: bible.world,
    characters: bible.characters.map((item) => ({ name: item.name, role: item.role, goal: item.goal, fear: item.fear, habit: item.habits[0], speech_pattern: item.speech_pattern, knowledge: item.knowledge, state: item.current_state, agency: item.side_character_agency })),
    relationships: bible.relationships.map((item) => ({ pair: [item.characterA, item.characterB], type: item.relationship_type, conflict: item.conflict, trust: item.trust_level, distance: item.emotional_distance, unspoken_issue: item.unspoken_issue, state: item.current_state })),
    foreshadowing: bible.foreshadowing.filter((item) => item.status !== "payoff"),
    unresolved: bible.unresolved,
    motifs: bible.motifs.map((item) => ({ motif: item.motif, current_meaning: item.current_meaning, appearances: item.appearances.slice(-3), planned_payoff: item.planned_payoff })),
    continuity: compactCanon(bible),
    detail_layer: bible.detail_layer,
  };
}
