/*
 * 墨戏·五卷书 — 风格库 / 选项数据 / 提示词构造器
 *
 * 数据来源：五部原作经人工深度阅读后提炼的风格画像与代表文段（few-shot）。
 * 原文不随站点分发，运行时不依赖任何小说文件。
 */

/* ============================================================
 * 壹 · 写作风格指南（合并自五部原作，注入 system prompt）
 * ============================================================ */
const WRITING_GUIDE = [
  '网文语感优先：口语化、短句、快节奏；禁止书面腔、翻译腔、新闻腔。',
  '对白驱动：对白占比约 50%~60%，对白承担推剧情、立人设、抖包袱三重职责；每句对白尽量带动作或心理潜台词，禁止写无信息的问答复读机。',
  '情感内敛 + 瞬间爆发：用细节（天气、物件、手机屏幕、指尖、一根烟）替代直抒胸臆；克制铺陈之后，允许出现一处"刀尖见血"式的爆发。',
  '反差人设即看点：毒舌=关心，疯批=深情，怂=勇气，八面玲珑=刀尖狠劲；开篇 3 句内让人物立住一个反差。',
  '爽点节奏：每 300~500 字出现一次小钩子（一个梗 / 一次反转 / 一句戳人的台词）；章节结尾留钩。',
  '章节化：任何篇幅都分小节，节标题仿原作风格取梗或意象（如"你鞋假的""热带气旋"），不要裸写"第一章"。',
  '场景锚定：用具体名词锚定世界（器物、地名、食物、歌名、时代单品），拒绝空泛形容词堆砌。',
  '立意藏在情节里：绝不跳出故事说教、宣读价值观。'
];

const ANTI_AI_RULES = [
  '严禁使用"首先 / 其次 / 总而言之 / 综上所述 / 值得一提的是"等连接词。',
  '严禁段末总结升华、排比口号式抒情、大段哲理独白。',
  '严禁模板句："眼中闪过一丝复杂""他微微一笑""空气仿佛凝固了""内心五味杂陈"。',
  '严禁每段结构雷同（钩子位置要轮换）。',
  '反面示例对照——模板句：「他眼中闪过一丝不易察觉的温柔，空气仿佛凝固了。」；网文句：「他没应声，只是把伞往那人那边偏了三寸。」',
  '不出现"AI 生成""这是一个关于……的故事"之类的框架话术，直接进入正文。'
];

/* ============================================================
 * 贰 · 五部原作风格画像与 few-shot 文段
 * ============================================================ */
const STYLE_LIBRARY = [
  {
    id: 'qiluo',
    title: '奇洛李维斯回信',
    author: '清明谷雨',
    tag: '冷峻港风 · 推拉心理流',
    brief: '都市豪门 BL · 钓系攻 × 疯批温柔受 · 暗恋心理流',
    points: [
      '极简冷峻白描：短句与名词句主导，场景颗粒感强（气压、台风、高架、夜色），拒绝铺陈抒情。',
      '第三人称有限视角贴着受的感知走，攻的意图全凭行为暗示，从不直说。',
      '母题化叙事：让"等待回信 / 查收消息"成为贯穿全篇的情绪节奏。',
      '对白短促、带机锋，陈述句当武器；克制外壳之下藏刀尖狠劲。'
    ],
    fewShot: [
      '陈挽开了辆不大起眼的大众，缓慢驶入机场高架。八号风球登录海市的第一天，热带气压达到117帕。',
      '“不是，”陈挽灭了烟，利落拉杆，一踩油门，纠正好友，“他是自己回来的。”'
    ]
  },
  {
    id: 'wshuibuzhao',
    title: '我睡不着',
    author: '阿阮有酒',
    tag: '对白流 · 毒舌轻喜',
    brief: '都市考研 BL · 阴阳怪气攻 × 真诚受 · 对白流轻喜',
    points: [
      '对白驱动型叙事：冲突全靠对话推进，微信/短信对话是核心叙事道具。',
      '章节标题即梗（如"你鞋假的"），段落之间留白多、节奏快。',
      '错频喜剧：攻的冷梗与受的认真回答鸡同鸭讲，产生笑料与心动。',
      '毒舌即关心：越冷漠的台词，越要藏住真实意图，靠行为泄底。'
    ],
    fewShot: [
      '他发了第四遍申请，在申请里写下一句——\n师兄，你鞋是假的。',
      '纪衍冷漠，“吃雪糕也要别人陪？”\n许一柊认真解释：“小时候偷吃雪糕进了医院，后来妈妈就不让我吃。”'
    ]
  },
  {
    id: 'xuetiao',
    title: '我靠血条碾压修真界',
    author: '暮寒公子',
    tag: '沙雕吐槽 · 系统金手指',
    brief: '女频修真 · 系统金手指 · 沙雕吐槽体',
    points: [
      '游戏术语系统化：血条、濒危红闪、受击提示等把修仙当游戏写，数值感带来期待与爽点。',
      '弹幕式心理 OS：主角内心独白跳出第四面墙吐槽，密度要高、要损、要贴地气。',
      '文白反差笑料：世界观叙述一本正经、古雅考究，与主角现代吐槽形成对冲。',
      '三拍节奏：悬念 → 反转 → 吐槽，每小节循环一次。'
    ],
    fewShot: [
      '言落月瞠目结舌，目瞪口呆。\n——谁家人物开局时只有1点血？游戏策划你不是人！'
    ]
  },
  {
    id: 'xiaonianxiaoyue',
    title: '小年小月',
    author: '耳东兔子',
    tag: '日常群像 · 年代质感',
    brief: 'BG 青梅竹马 · 久别重逢 · 日常群像',
    points: [
      '温润细腻的日常白描，细节密度高：旧物、老巷、方言、食物、年代歌谣。',
      '多代际群像叙事：可以从小辈的日常牵出长辈的故事线，用时间纵深换情感重量。',
      '"后知后觉"式幽默：当时不觉得，多年后才咂摸出言外之意。',
      '斗嘴互怼是糖：表面针锋相对，里子全是对彼此的在意。'
    ],
    fewShot: [
      '俞人杰结结实实挨了顿揍，皮开肉绽地趴在父亲编织的篾席上做了个决定——无论如何都要当爹，当大爹，当十个孩子的爹。只有当了爹，就可以肆无忌惮打人。'
    ]
  },
  {
    id: 'dishi',
    title: '帝师死后第三年',
    author: '道玄',
    tag: '权谋虐恋 · 感官张力',
    brief: '古风宫廷权谋 BL · 疯批帝王 × 清冷帝师 · 破镜重圆',
    points: [
      '华丽考究的文言白话体：感官化密集（秋雨、烛泪、齿痕、熏香），比喻浓烈，长句铺陈情绪。',
      '虐感审美化：把痛苦写成美学，用梦境、回忆闪回穿插过去。',
      '双线悬念：疯批帝王线 × 假死帝师线并行，靠身份悬疑与搜捕步步收紧。',
      '禁忌张力：君臣/师生关系压着欲望与悔意，台词极简而重。'
    ],
    fewShot: [
      '他梦到那截如霜的腕上印着齿痕、渗着血。梦到谢玟痛到颤抖的凌乱呼吸，每一声都钻进骨子里，勾着他的瘾。',
      '“我看起来，”他问，“很狼狈吗？”'
    ]
  }
];

const REFS = STYLE_LIBRARY; // 参考原作 = 五卷书

/* ============================================================
 * 叁 · 偏好选项数据
 * ============================================================ */
const GENRES = [
  { id: 'haomen',   name: '都市豪门',   desc: '金钱与权力堆出的名利场，藏得住深情，藏不住野心' },
  { id: 'campus',   name: '校园青春',   desc: '课桌与球场之间的少年心事，一页纸的距离都算暧昧' },
  { id: 'xiuzhen',  name: '修真仙侠',   desc: '弱肉强食的宗门世界，灵气复苏，逆天改命' },
  { id: 'wuxia',    name: '武侠江湖',   desc: '刀光剑影里的侠义与恩怨，快意恩仇，一诺千金' },
  { id: 'gugong',   name: '古风宫廷',   desc: '庙堂之高，步步惊心；君臣博弈，情爱皆筹码' },
  { id: 'xuangyi',  name: '悬疑刑侦',   desc: '真相藏在谎言堆里，每个细节都可能翻转结局' },
  { id: 'kehuan',   name: '科幻末世',   desc: '秩序崩塌后的废土，人性在绝境里现出原形' },
  { id: 'yulequan', name: '娱乐圈',     desc: '聚光灯下的真真假假，营业与动心一线之隔' },
  { id: 'dianjing', name: '电竞',       desc: '键盘上的热血与荣光，五连坐的少年并肩为王' },
  { id: 'minguo',   name: '民国',       desc: '乱世浮沉，电车、留声机与未寄出的信' },
  { id: 'wuxianliu',name: '无限流',     desc: '一次次进入副本世界，通关即是求生，活下去才有资格谈爱' },
  { id: 'xihuan',   name: '西幻',       desc: '魔法、巨龙与王国的黄昏，剑与誓约的冒险诗' },
  { id: 'zhongtian',name: '年代种田',   desc: '慢节奏烟火人间，一亩三分地里的好日子' },
  { id: 'lingyi',   name: '灵异志怪',   desc: '人间与阴间交界处，妖鬼亦有情，因果终有报' },
  { id: 'tiyu',     name: '体育竞技',   desc: '汗水、伤病与冠军奖杯，热血沸腾的逆袭之路' },
  { id: 'meishi',   name: '美食生活',   desc: '四方食事，不过一碗人间烟火，以味蕾写情' }
];

const CP_OPTIONS = [
  { id: 'nocp', name: '无CP',  desc: '友情 / 事业向，专注剧情与成长' },
  { id: 'bg',   name: 'BG',    desc: '男女向，异性恋感情线' },
  { id: 'bl',   name: 'BL',    desc: '男男向，同性恋感情线' },
  { id: 'gl',   name: 'GL',    desc: '女女向，同性恋感情线' }
];

const MOODS = [
  { id: 'shadiao', name: '沙雕幽默', desc: '全程高能吐槽，笑点密集' },
  { id: 'tianchong', name: '甜宠', desc: '发糖为主，双向奔赴' },
  { id: 'nuelian', name: '虐恋', desc: '刀里带糖，后劲大' },
  { id: 'shuangwen', name: '爽文逆袭', desc: '主角一路碾压，打脸解气' },
  { id: 'quanmou', name: '权谋算计', desc: '步步为营，智斗反转' },
  { id: 'rexue', name: '热血燃', desc: '高燃场面，热血沸腾' },
  { id: 'xuangyi', name: '悬疑烧脑', desc: '层层迷雾，反转再反转' },
  { id: 'wenxin', name: '温馨治愈', desc: '细水长流，暖到心底' },
  { id: 'anhei', name: '暗黑', desc: '人性幽深，氛围压抑' },
  { id: 'qunxiang', name: '群像日常', desc: '多人视角，生活流叙事' }
];

const LENGTHS = [
  { id: 'short',  name: '短篇',   chars: '800~1500 字', tokens: 6000,  desc: '一个场景，一次心动', note: '约 800~1500 字 · 一篇读完' },
  { id: 'mid',    name: '中篇',   chars: '3000~6000 字', tokens: 16000, desc: '起承转合，完整故事', note: '约 3000~6000 字 · 一次尽兴' },
  { id: 'serial', name: '连载',   chars: '每章 800~1200 字', tokens: 5000, desc: '多章连发，章末留钩', note: '每章 800~1200 字 · 连续可追' }
];

const CHAPTERS = [5, 10, 15, 20];

const FONTS = [
  { id: 'song',     name: '宋体', desc: '书卷宋体 · 清雅耐读，最宜正文' },
  { id: 'kai',      name: '楷体', desc: '文楷 · 手写骨感，古意盎然' },
  { id: 'xiaowei',  name: '小薇', desc: '站酷小薇 · 秀逸灵巧，个性之选' }
];

const ENDINGS = [
  { id: 'he', name: 'HE', desc: '圆满结局' },
  { id: 'be', name: 'BE', desc: '遗憾结局' },
  { id: 'open', name: '开放式', desc: '留白，任君想象' }
];

const ARCHETYPES = [
  { id: 'diaoxi',     name: '钓系攻 × 疯批温柔受', desc: '看起来高冷矜贵，实则按头让受先动心；受表面八面玲珑，内里偏执藏刀' },
  { id: 'dushe',      name: '毒舌学霸攻 × 真诚学渣受', desc: '攻口是心非毒舌如刀，受笨拙真诚越挫越勇，错频对白制造笑料与心动' },
  { id: 'didi',       name: '疯批帝王 × 清冷帝师', desc: '年下帝王偏执暴虐独占欲极强，帝师外冷内热，师生禁忌张力拉满' },
  { id: 'rexue',      name: '沙雕热血女主 × 忠犬师兄', desc: '女主满嘴吐槽实则拼命三郎，师兄一本正经默默托底' },
  { id: 'hudie',      name: '坦克蝴蝶 × 人夫竹马', desc: '女主外表凶悍内心柔软，竹马温柔嘴硬，青梅抓马日常' },
  { id: 'changchang', name: '高冷大厂精英 × 小太阳新人', desc: '攻理性冷感毒舌挑剔，受阳光满格屡败屡战，职场暗恋升级' },
  { id: 'fuchou',     name: '复仇恶女 × 忠犬', desc: '女主为复仇步步为营，男主无条件站队，恶女亦有软肋' },
  { id: 'wuxianliu',  name: '无限流冷静大佬 × 天然呆搭子', desc: '大佬掌控全局冷静理性，搭子脑回路清奇歪打正着' }
];

/* 渲染分组配置：type 决定控件形态（chips 单选/多选、stepper 章数、text 输入、refs 参考原作） */
const GROUPS = [
  { key: 'genre', numeral: '壹', title: '题材世界', type: 'single', max: 1, data: GENRES, required: true, hint: '择一方天地，落笔生根' },
  { key: 'cp', numeral: '贰', title: '情感线', type: 'single', max: 1, data: CP_OPTIONS, required: false, hint: '情之一字，可写可不写' },
  { key: 'moods', numeral: '叁', title: '风格基调', type: 'multi', max: 3, data: MOODS, required: true, hint: '至多三味，调和成文' },
  { key: 'length', numeral: '肆', title: '篇幅', type: 'single', max: 1, data: LENGTHS, required: true, hint: '长短皆宜，悉听尊便' },
  { key: 'chapters', numeral: '伍', title: '章节数', type: 'chapters', data: CHAPTERS, required: false, hint: '连载篇幅生效' },
  { key: 'ending', numeral: '陆', title: '结局', type: 'single', max: 1, data: ENDINGS, required: false, hint: '悲欢离合，落笔定音' },
  { key: 'archetype', numeral: '柒', title: '主角人设', type: 'single', max: 1, data: ARCHETYPES, required: false, hint: '可再于下方补充姓名性格' },
  { key: 'font', numeral: '捌', title: '字体', type: 'single', max: 1, data: FONTS, required: false, hint: '正文字体，随君所好' },
  { key: 'refs', numeral: '玖', title: '参考原作', type: 'refs', max: 5, data: REFS, required: false, hint: '勾选即注入其文风' },
  { key: 'custom', numeral: '拾', title: '自定义', type: 'custom', required: false, hint: '姓名 · 元素 · 剧情要求，或 AI 拟名' }
];

/* ============================================================
 * 肆 · 提示词构造
 * ============================================================ */

function getSelectedRefs(prefs) {
  return STYLE_LIBRARY.filter((s) => (prefs.refs || []).includes(s.id));
}

function buildSystemPrompt(prefs) {
  const refs = getSelectedRefs(prefs);
  const genre = GENRES.find((g) => g.id === prefs.genre);
  const cp = CP_OPTIONS.find((c) => c.id === prefs.cp);
  const moods = (prefs.moods || []).map((id) => {
    const m = MOODS.find((x) => x.id === id);
    return m ? m.name : id;
  });
  const len = LENGTHS.find((l) => l.id === prefs.length);
  const ending = ENDINGS.find((e) => e.id === prefs.ending);
  const arch = ARCHETYPES.find((a) => a.id === prefs.archetype);

  const styleTags = refs.length
    ? refs.map((r) => r.tag.split('·')[0].trim()).join('、')
    : '中文网文';

  const lines = [];
  lines.push(`你是一位资深中文网文作者，擅长「${styleTags}」路数的写作。现在请基于用户设定创作一篇全新的网络小说，禁止复述或抄袭任何现成作品的情节与人名。`);
  lines.push('');
  lines.push('【写作风格指南】');
  WRITING_GUIDE.forEach((r, i) => lines.push(`${i + 1}. ${r}`));
  lines.push('');
  lines.push('【本次创作设定】');
  if (genre) lines.push(`- 题材世界：${genre.name} —— ${genre.desc}`);
  if (cp) lines.push(`- 情感线：${cp.name}${cp.desc ? '（' + cp.desc + '）' : ''}`);
  if (moods.length) lines.push(`- 风格基调：${moods.join(' / ')}`);
  if (arch) lines.push(`- 主角人设：${arch.name}（${arch.desc}）`);
  if (ending) lines.push(`- 结局：${ending.name}（${ending.desc}）`);
  lines.push(`- 篇幅：${len ? len.name + '，目标约 ' + len.chars : ''}${prefs.length === 'serial' ? '，共 ' + prefs.chapters + ' 章' : ''}`);

  if (refs.length) {
    lines.push('');
    lines.push('【参考原作风格】以下作品仅作文风参照，不得搬运其情节与人名：');
    refs.forEach((r) => {
      lines.push(`《${r.title}》${r.author}（${r.tag}）：`);
      r.points.forEach((p) => lines.push(`  · ${p}`));
      r.fewShot.forEach((f) => lines.push(`  范例「${f.replace(/\n/g, '」/「')}」`));
    });
  }

  lines.push('');
  lines.push('【输出规范】');
  lines.push('- 以【第X章 小节名】直接分节（短篇至少 2 节，中篇 3~5 节，连载按要求章数），小节名取梗或意象，不要裸写"第一章"。');
  lines.push('- 禁止使用任何 Markdown 符号（#、*、-、>），标题与正文均为纯文本，每段一行。');
  lines.push('- 对白占比不低于 50%，对白必须承担推进剧情、塑造人物、制造笑点或张力。');
  lines.push('- 段落以 1~3 句为主，节奏明快；达到目标字数后立即收束结局，不拖沓。');
  ANTI_AI_RULES.forEach((r) => lines.push(`- ${r}`));
  lines.push('');
  lines.push('现在，请开始创作。');
  return lines.join('\n');
}

function buildUserPrompt(prefs) {
  const genre = GENRES.find((g) => g.id === prefs.genre);
  const arch = ARCHETYPES.find((a) => a.id === prefs.archetype);
  const parts = [];

  if (genre) parts.push(`世界观：${genre.name}。${genre.desc}`);
  if (arch) parts.push(`主角组合：${arch.name}`);
  if (prefs.charA && prefs.charB) {
    parts.push(`主角姓名：${prefs.charA.trim()} 与 ${prefs.charB.trim()}`);
  } else if (prefs.charA) {
    parts.push(`主角姓名：${prefs.charA.trim()}`);
  }
  if (prefs.charDesc && prefs.charDesc.trim()) {
    parts.push(`人设补充：${prefs.charDesc.trim()}`);
  }
  if (prefs.keywords && prefs.keywords.trim()) {
    parts.push(`自定义要求：${prefs.keywords.trim()}`);
  }
  parts.push('请直接从故事正文开始，以一场有画面感的具体场景起笔（如一场重逢、一次偶遇、一桩怪事），不要写标题以外的任何说明。');

  return parts.join('\n');
}

/* 生成参数：按篇幅与基调自适应 */
function getGenParams(prefs) {
  const len = LENGTHS.find((l) => l.id === prefs.length) || LENGTHS[0];
  const maxTokens = prefs.length === 'serial'
    ? len.tokens * (prefs.chapters || 5)
    : len.tokens;

  let temperature = CONFIG ? CONFIG.TEMPERATURE : 0.9;
  const moods = prefs.moods || [];
  if (moods.includes('shadiao') || moods.includes('tianchong') || moods.includes('rexue')) {
    temperature = Math.min(1.0, temperature + 0.1);
  }
  if (moods.includes('quanmou') || moods.includes('nuelian') || moods.includes('xuangyi')) {
    temperature = Math.max(0.7, temperature - 0.1);
  }
  return { maxTokens, temperature };
}

/* ============================================================
 * 伍 · 一键随机（抽卡）
 * ============================================================ */
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomPrefs() {
  const genre = pick(GENRES).id;
  const cp = pick(CP_OPTIONS).id;
  const moods = shuffle(MOODS.map((m) => m.id)).slice(0, 1 + Math.floor(Math.random() * 3));
  const length = pick(LENGTHS).id;
  const chapters = pick(CHAPTERS);
  const ending = pick(ENDINGS).id;
  const archetype = pick(ARCHETYPES).id;
  const font = pick(FONTS).id;
  const refs = shuffle(STYLE_LIBRARY.map((s) => s.id)).slice(0, 1 + Math.floor(Math.random() * 2));
  return {
    genre, cp, moods, length, chapters, ending, archetype, font, refs,
    charA: '', charB: '', keywords: ''
  };
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fortuneLine(prefs) {
  const g = GENRES.find((x) => x.id === prefs.genre);
  const m = (prefs.moods || []).map((id) => {
    const mm = MOODS.find((x) => x.id === id);
    return mm ? mm.name : '';
  }).filter(Boolean);
  const c = CP_OPTIONS.find((x) => x.id === prefs.cp);
  const l = LENGTHS.find((x) => x.id === prefs.length);
  const bits = [g ? g.name : '', c ? c.name : '', m.slice(0, 2).join('、') || '', l ? l.name : ''].filter(Boolean);
  if (prefs.length === 'serial') bits.push(prefs.chapters + ' 章');
  return bits.join(' · ');
}

/* ============================================================
 * 陆 · AI 拟名（主角甲乙 / 元素）
 * ============================================================ */
function buildNamePrompt(prefs) {
  const genre = GENRES.find((g) => g.id === prefs.genre);
  const arch = ARCHETYPES.find((a) => a.id === prefs.archetype);
  const lines = [];
  lines.push('你是网文拟名师。请基于以下设定，为两个主角各拟一个名字（含性格与身份描述），并构思 2~4 个剧情元素关键词（物件/意象/场景，如"旧钢笔""雨夜天台""一盘没下完的棋"）。');
  if (genre) lines.push('题材：' + genre.name + '——' + genre.desc);
  if (arch) lines.push('人设组合：' + arch.name + '（' + arch.desc + '）');
  lines.push('只输出 JSON，不要任何其他文字，格式：');
  lines.push('{"charA":{"name":"甲名","personality":"一句性格","identity":"一句身份"},"charB":{"name":"乙名","personality":"一句性格","identity":"一句身份"},"keywords":["元素1","元素2","元素3"]}');
  lines.push('名字要有网文感、好记、贴合题材，避免烂大街的字。');
  return lines.join('\n');
}

/* ============================================================
 * 柒 · 喜好向量（空间向量逼近）
 * 维度：题材 16 + 情感线 4 + 基调 10 + 人设 8 + 原作 5 = 43 维
 * 收藏时：userVec = userVec * 0.85 + articleVec * 0.15（EMA 收敛）
 * ============================================================ */
const VECTOR_KEYS = {
  genre: GENRES.map((g) => 'g:' + g.id),
  cp: CP_OPTIONS.map((c) => 'c:' + c.id),
  moods: MOODS.map((m) => 'm:' + m.id),
  archetype: ARCHETYPES.map((a) => 'a:' + a.id),
  refs: STYLE_LIBRARY.map((s) => 'r:' + s.id)
};

function articleVector(prefs) {
  const v = {};
  if (prefs.genre) v['g:' + prefs.genre] = 2.0;
  if (prefs.cp) v['c:' + prefs.cp] = 1.0;
  (prefs.moods || []).forEach((id) => { v['m:' + id] = 1.0; });
  if (prefs.archetype) v['a:' + prefs.archetype] = 1.5;
  (prefs.refs || []).forEach((id) => { v['r:' + id] = 1.0; });
  return v;
}

function mergeVector(a, b, scale) {
  const out = Object.assign({}, a);
  Object.keys(b).forEach((k) => {
    out[k] = (out[k] || 0) + b[k] * (scale || 1);
  });
  return out;
}

function normalizeVector(v) {
  let sum = 0;
  Object.keys(v).forEach((k) => { sum += v[k]; });
  if (!sum) return v;
  const out = {};
  Object.keys(v).forEach((k) => { out[k] = v[k] / sum; });
  return out;
}

/* 由用户向量生成偏好建议（用于"按喜好研墨"） */
function prefsFromVector(v) {
  const top = (keys, defaultId) => {
    let best = defaultId;
    let bestScore = -1;
    keys.forEach((k) => {
      const s = v[k] || 0;
      if (s > bestScore) { bestScore = s; best = k.split(':')[1]; }
    });
    return best;
  };
  const genre = top(VECTOR_KEYS.genre, GENRES[0].id);
  const cp = top(VECTOR_KEYS.cp, 'bl');
  const archetype = top(VECTOR_KEYS.archetype, ARCHETYPES[0].id);
  const moods = VECTOR_KEYS.moods
    .map((k) => ({ id: k.split(':')[1], s: v[k] || 0 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 3)
    .filter((x) => x.s > 0)
    .map((x) => x.id);
  const refs = VECTOR_KEYS.refs
    .map((k) => ({ id: k.split(':')[1], s: v[k] || 0 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 2)
    .filter((x) => x.s > 0)
    .map((x) => x.id);
  return { genre, cp, moods, archetype, refs };
}

/* 喜好画像：展示权重最高的标签与占比 */
function profileTags(v) {
  const dims = [
    { key: 'genre', keys: VECTOR_KEYS.genre, label: '题材', get: (id) => { const g = GENRES.find((x) => x.id === id); return g ? g.name : id; } },
    { key: 'moods', keys: VECTOR_KEYS.moods, label: '基调', get: (id) => { const m = MOODS.find((x) => x.id === id); return m ? m.name : id; } },
    { key: 'cp', keys: VECTOR_KEYS.cp, label: '情感线', get: (id) => { const c = CP_OPTIONS.find((x) => x.id === id); return c ? c.name : id; } },
    { key: 'archetype', keys: VECTOR_KEYS.archetype, label: '人设', get: (id) => { const a = ARCHETYPES.find((x) => x.id === id); return a ? a.name.split('×')[0] : id; } },
    { key: 'refs', keys: VECTOR_KEYS.refs, label: '原作', get: (id) => { const s = STYLE_LIBRARY.find((x) => x.id === id); return s ? s.title : id; } }
  ];
  const total = Object.keys(v).reduce((s, k) => s + (v[k] || 0), 0) || 1;
  const tags = [];
  dims.forEach((dim) => {
    let bestKey = null, bestScore = -1;
    dim.keys.forEach((k) => {
      const s = v[k] || 0;
      if (s > bestScore) { bestScore = s; bestKey = k; }
    });
    if (bestKey && bestScore > 0) {
      tags.push({ label: dim.get(bestKey.split(':')[1]), pct: Math.round((bestScore / total) * 100) });
    }
  });
  return tags.sort((a, b) => b.pct - a.pct);
}
