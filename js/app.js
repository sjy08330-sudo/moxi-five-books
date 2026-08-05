/*
 * 墨戏 · 五卷书 — 应用主逻辑
 * 选项渲染 / 登录与书库 / SSE 流式生成 / 收藏与喜好向量 / 随机抽卡 / AI 拟名 / 字体切换
 */
(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  const els = {
    groups: $('#option-groups'),
    generate: $('#btn-generate'),
    random: $('#btn-random'),
    stop: $('#btn-stop'),
    cont: $('#btn-continue'),
    copy: $('#btn-copy'),
    export: $('#btn-export'),
    favorite: $('#btn-favorite'),
    status: $('#gen-status'),
    live: $('#live-region'),
    body: $('#story-body'),
    reader: $('#reader'),
    title: $('#story-title'),
    meta: $('#story-meta'),
    colophon: $('#colophon-side'),
    storySeal: $('#story-seal'),
    openOpts: $('#btn-open-options'),
    closeOpts: $('#btn-close-options'),
    promptDrawer: $('#prompt-drawer'),
    promptContent: $('#prompt-content'),
    openPrompt: $('#btn-view-prompt'),
    closePrompt: $('#btn-close-prompt'),
    libraryDrawer: $('#library-drawer'),
    libraryList: $('#library-list'),
    openLibrary: $('#btn-library'),
    closeLibrary: $('#btn-close-library'),
    profileBox: $('#profile-box'),
    profileTags: $('#profile-tags'),
    profileApply: $('#btn-profile-apply'),
    authScreen: $('#auth-screen'),
    authForm: $('#auth-form'),
    authUser: $('#auth-user'),
    authPass: $('#auth-pass'),
    authMsg: $('#auth-msg'),
    authSubmit: $('#auth-submit'),
    authToggle: $('#auth-toggle'),
    userChip: $('#user-chip'),
    logout: $('#btn-logout'),
    fortuneToast: $('#fortune-toast'),
    quotaBar: $('#quota-bar'),
    quotaMsg: $('#quota-msg'),
    quotaPwd: $('#quota-pwd'),
    quotaUnlock: $('#btn-quota-unlock'),
    pageTabs: $('.page-tabs'),
    layout: $('.app-layout')
  };

  /* ---------- 状态 ---------- */
  const state = {
    prefs: {
      genre: null,
      cp: 'bl',
      moods: ['shadiao'],
      length: 'short',
      chapters: 5,
      ending: 'he',
      archetype: null,
      font: 'song',
      refs: [],
      charA: '',
      charB: '',
      charDesc: '',
      keywords: ''
    },
    fullText: '',
    busy: false,
    finished: false,
    abort: null,
    currentId: null,
    user: null,
    profile: null,
    library: []
  };

  const LS = {
    users: 'mo.xi.users',
    session: 'mo.xi.session',
    lib: (u) => 'mo.xi.lib.' + u,
    profile: (u) => 'mo.xi.profile.' + u,
    quota: (u) => 'mo.xi.quota.' + u
  };

  /* ============================================================
   * 每日生成限额（按用户计，跨天重置）
   *  level: 'free' 免费 / 'mixed' 英文+数字密码解锁 / 'unlimited' 中文密码解锁
   * ============================================================ */
  function todayKey() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function quotaRecord(user) {
    const rec = store.get(LS.quota(user), { date: todayKey(), used: 0, level: 'free' });
    if (rec.date !== todayKey()) {
      return { date: todayKey(), used: 0, level: 'free' };
    }
    return rec;
  }

  function saveQuota(user, rec) {
    store.set(LS.quota(user), rec);
  }

  function quotaState(user) {
    const rec = quotaRecord(user);
    const Q = CONFIG.QUOTA || { dailyFree: 3, dailyWithPwd: 5 };
    let limit = Q.dailyFree;
    if (rec.level === 'mixed') limit = Q.dailyWithPwd;
    if (rec.level === 'unlimited') limit = Infinity;
    return {
      level: rec.level,
      used: rec.used,
      limit: limit,
      remaining: limit === Infinity ? Infinity : Math.max(0, limit - rec.used),
      allowed: rec.used < limit
    };
  }

  function renderQuota() {
    if (!els.quotaBar) return;
    if (!state.user) {
      els.quotaBar.hidden = true;
      return;
    }
    els.quotaBar.hidden = false;
    const q = quotaState(state.user);
    const Q = CONFIG.QUOTA || {};
    els.quotaMsg.className = 'quota-msg';
    if (q.level === 'unlimited') {
      els.quotaMsg.textContent = '畅写模式 · 今日不限量';
      els.quotaMsg.classList.add('ok');
    } else if (q.level === 'mixed') {
      els.quotaMsg.textContent = '已解锁 · 今日可生成 ' + q.used + '/' + q.limit + ' 篇';
      if (!q.allowed) els.quotaMsg.classList.add('warn');
    } else {
      els.quotaMsg.textContent = '今日免费额度 ' + q.used + '/' + Q.dailyFree + ' · 输入密码可解锁更多';
      if (!q.allowed) els.quotaMsg.classList.add('warn');
    }
    els.quotaPwd.value = '';
    els.quotaPwd.placeholder = q.allowed ? '解锁密码（可稍后输入）' : '额度已用完，输入密码解锁';
  }

  function tryUnlock() {
    const pwd = (els.quotaPwd.value || '').trim();
    if (!pwd) { announce('请先输入解锁密码'); return; }
    const Q = CONFIG.QUOTA || {};
    const rec = quotaRecord(state.user);
    if (pwd === Q.pwdChinese) {
      rec.level = 'unlimited';
      saveQuota(state.user, rec);
      renderQuota();
      announce('已解锁畅写模式，今日不限量');
    } else if (pwd === Q.pwdMixed) {
      rec.level = 'mixed';
      saveQuota(state.user, rec);
      renderQuota();
      announce('已解锁，今日可生成 ' + Q.dailyWithPwd + ' 篇');
    } else {
      announce('密码不对，再看看群里的提示吧');
    }
  }

  function recordGeneration(user) {
    if (!user) return;
    const rec = quotaRecord(user);
    rec.used = (rec.used || 0) + 1;
    saveQuota(user, rec);
    renderQuota();
  }

  /* ============================================================
   * 本地存储工具
   * ============================================================ */
  const store = {
    get(key, def) {
      try {
        const v = localStorage.getItem(key);
        return v ? JSON.parse(v) : def;
      } catch (e) { return def; }
    },
    set(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ }
    },
    del(key) {
      try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
    }
  };

  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function randSalt() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  /* ============================================================
   * 登录 / 注册
   * ============================================================ */
  let authMode = 'login';

  async function handleAuth(e) {
    e.preventDefault();
    const name = els.authUser.value.trim().toLowerCase();
    const pass = els.authPass.value;
    if (!name || pass.length < 4) {
      els.authMsg.textContent = '名号必填，暗语至少 4 位';
      els.authMsg.className = 'auth-msg error';
      return;
    }
    const users = store.get(LS.users, {});
    if (authMode === 'register') {
      if (users[name]) {
        els.authMsg.textContent = '此名号已被占用，换一个吧';
        els.authMsg.className = 'auth-msg error';
        return;
      }
      const salt = randSalt();
      users[name] = { salt: salt, hash: await sha256(pass + ':' + salt), createdAt: Date.now() };
      store.set(LS.users, users);
      els.authMsg.textContent = '注册成功，已入阁';
      els.authMsg.className = 'auth-msg ok';
      enterSession(name);
    } else {
      const rec = users[name];
      if (!rec || rec.hash !== await sha256(pass + ':' + rec.salt)) {
        els.authMsg.textContent = '名号或暗语有误';
        els.authMsg.className = 'auth-msg error';
        return;
      }
      enterSession(name);
    }
  }

  function enterSession(name) {
    state.user = name;
    store.set(LS.session, name);
    loadUserData();
    els.authScreen.hidden = true;
    els.userChip.hidden = false;
    els.logout.hidden = false;
    els.userChip.textContent = '阁主 · ' + name;
    els.userChip.title = '名号：' + name;
    announce('欢迎入阁，' + name);
    renderLibrary();
    renderProfile();
    renderQuota();
  }

  function logout() {
    state.user = null;
    state.profile = null;
    state.library = [];
    store.del(LS.session);
    els.authScreen.hidden = false;
    els.userChip.hidden = true;
    els.logout.hidden = true;
    els.libraryDrawer.hidden = true;
    resetFavoriteUI();
    renderQuota();
    announce('已离阁');
  }

  function loadUserData() {
    if (!state.user) return;
    state.profile = store.get(LS.profile(state.user), null);
    state.library = store.get(LS.lib(state.user), []);
  }

  /* ============================================================
   * 书库
   * ============================================================ */
  function saveLibrary() {
    if (!state.user) return;
    store.set(LS.lib(state.user), state.library);
    renderLibrary();
  }

  function addToLibrary(book) {
    if (!state.user) return;
    state.library.unshift(book);
    if (state.library.length > 80) state.library.length = 80;
    saveLibrary();
  }

  function renderLibrary() {
    els.libraryList.innerHTML = '';
    if (!state.user) {
      els.libraryList.innerHTML = '<p class="library-empty">请先登录，书稿方可入阁。</p>';
      return;
    }
    if (!state.library.length) {
      els.libraryList.innerHTML = '<p class="library-empty">书库空空，去研墨一篇吧。</p>';
      return;
    }
    state.library.forEach((b) => {
      const item = document.createElement('article');
      item.className = 'lib-item';
      const time = new Date(b.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      item.innerHTML =
        '<div class="lib-item-head">' +
        '<span class="lib-title">' + esc(b.title) + '</span>' +
        '<button class="lib-fav' + (b.fav ? ' is-fav' : '') + '" data-id="' + b.id + '" aria-label="切换收藏" title="切换收藏">' + (b.fav ? '♥' : '♡') + '</button>' +
        '</div>' +
        '<p class="lib-meta">' + esc(b.brief || '') + ' · ' + b.chars + ' 字 · ' + time + '</p>' +
        '<div class="lib-actions">' +
        '<button class="btn btn-quiet" data-open="' + b.id + '" type="button">展卷</button>' +
        '<button class="btn btn-quiet" data-export="' + b.id + '" type="button">存卷</button>' +
        '<button class="btn btn-quiet" data-del="' + b.id + '" type="button">焚稿</button>' +
        '</div>';
      item.querySelector('[data-open]').addEventListener('click', () => openBook(b));
      item.querySelector('[data-export]').addEventListener('click', () => exportBook(b));
      item.querySelector('[data-del]').addEventListener('click', () => delBook(b));
      item.querySelector('[data-id]').addEventListener('click', () => toggleFav(b));
      els.libraryList.appendChild(item);
    });
  }

  function openBook(b) {
    if (state.busy) { announce('正在研墨，请稍候'); return; }
    renderer = new StoryRenderer();
    renderer.push(b.text);
    renderer.finish();
    state.fullText = b.text;
    state.currentId = b.id;
    state.finished = true;
    state.prefs = Object.assign({}, state.prefs, b.prefs);
    applyPrefsToUI();
    els.title.textContent = b.title || '新墨未干 · 未定名';
    els.meta.textContent = b.brief || '';
    els.colophon.textContent = b.brief || '';
    els.stop.hidden = true;
    els.cont.hidden = false;
    els.copy.hidden = false;
    els.export.hidden = false;
    els.favorite.hidden = false;
    syncFavUI(b.fav);
    els.status.textContent = '展卷 · 共 ' + b.chars + ' 字';
    els.status.className = 'gen-status done';
    sealAtEnd();
    els.libraryDrawer.hidden = true;
    els.reader.scrollTop = 0;
    announce('已展卷');
  }

  function exportBook(b) {
    const head = '《' + (b.title || '未定名') + '》\n' + (b.brief || '') + '\n\n';
    const blob = new Blob([head + b.text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (b.title || '墨戏成文') + '.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function delBook(b) {
    state.library = state.library.filter((x) => x.id !== b.id);
    saveLibrary();
    if (state.currentId === b.id) resetFavoriteUI();
    announce('已焚稿');
  }

  function toggleFav(b) {
    b.fav = !b.fav;
    if (b.fav) updateProfileFromBook(b);
    saveLibrary();
    if (state.currentId === b.id) syncFavUI(b.fav);
    announce(b.fav ? '已收藏，喜好向量已更新' : '已取消收藏');
  }

  function resetFavoriteUI() {
    state.currentId = null;
    els.favorite.hidden = true;
    els.favorite.setAttribute('aria-pressed', 'false');
    els.favorite.classList.remove('is-fav');
    const h = els.favorite.querySelector('.heart');
    if (h) h.textContent = '♡';
  }

  function syncFavUI(fav) {
    els.favorite.hidden = false;
    els.favorite.setAttribute('aria-pressed', String(!!fav));
    els.favorite.classList.toggle('is-fav', !!fav);
    const h = els.favorite.querySelector('.heart');
    if (h) h.textContent = fav ? '♥' : '♡';
  }

  function toggleCurrentFav() {
    if (!state.currentId) return;
    const book = state.library.find((x) => x.id === state.currentId);
    if (book) toggleFav(book);
  }

  /* ============================================================
   * 喜好向量（空间向量逼近）
   * ============================================================ */
  function updateProfileFromBook(book) {
    const vec = articleVector(book.prefs);
    let profile = state.profile;
    if (!profile) {
      profile = { vector: vec, count: 1, last: Date.now() };
    } else {
      const decayed = {};
      Object.keys(profile.vector).forEach((k) => { decayed[k] = profile.vector[k] * 0.85; });
      profile = {
        vector: mergeVector(decayed, vec, 0.15),
        count: profile.count + 1,
        last: Date.now()
      };
    }
    state.profile = profile;
    store.set(LS.profile(state.user), profile);
    renderProfile();
    announce('喜好向量已逼近 ' + profile.count + ' 卷');
  }

  function renderProfile() {
    if (!state.user) return;
    const p = state.profile;
    if (!p || !p.vector || Object.keys(p.vector).length === 0) {
      els.profileBox.hidden = true;
      return;
    }
    els.profileBox.hidden = false;
    const tags = profileTags(p.vector);
    els.profileTags.innerHTML = '';
    if (!tags.length) {
      els.profileTags.innerHTML = '<p class="profile-empty">收藏几篇后，此处将浮现你的喜好画像。</p>';
      return;
    }
    tags.slice(0, 5).forEach((t) => {
      const chip = document.createElement('span');
      chip.className = 'p-tag';
      chip.innerHTML = '<em>' + esc(t.label) + '</em><i>' + t.pct + '%</i>';
      els.profileTags.appendChild(chip);
    });
    const hint = document.createElement('p');
    hint.className = 'profile-hint';
    hint.textContent = '已收藏 ' + p.count + ' 卷 · 向量每卷衰减 15% 后叠加，逐渐逼近你的口味';
    els.profileTags.appendChild(hint);
  }

  function applyProfile() {
    if (!state.profile || !state.profile.vector) return;
    const sug = prefsFromVector(state.profile.vector);
    const p = state.prefs;
    p.genre = sug.genre;
    p.cp = sug.cp;
    p.moods = sug.moods.length ? sug.moods : ['shadiao'];
    p.archetype = sug.archetype;
    p.refs = sug.refs;
    applyPrefsToUI();
    refreshMeta();
    els.libraryDrawer.hidden = true;
    announce('已按喜好画像研墨');
  }

  /* ============================================================
   * 偏好 UI
   * ============================================================ */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderGroups() {
    GROUPS.forEach((g) => {
      const fs = document.createElement('fieldset');
      fs.className = 'opt-group';
      fs.dataset.key = g.key;

      const legend = document.createElement('legend');
      legend.className = 'opt-legend';
      legend.innerHTML =
        '<span class="opt-numeral">' + g.numeral + '</span>' +
        '<span class="opt-title">' + esc(g.title) + '</span>' +
        '<span class="opt-hint">' + esc(g.hint || '') + '</span>';
      fs.appendChild(legend);

      if (g.type === 'single' || g.type === 'multi' || g.type === 'refs') {
        fs.appendChild(renderChips(g));
      } else if (g.type === 'chapters') {
        fs.appendChild(renderChapters(g));
      } else if (g.type === 'custom') {
        fs.appendChild(renderCustom());
      }

      if (g.key === 'length') {
        const note = document.createElement('p');
        note.className = 'length-note';
        note.id = 'length-note';
        note.textContent = '短篇 · 约 800~1500 字';
        fs.appendChild(note);
      }

      const err = document.createElement('p');
      err.className = 'opt-error';
      err.textContent = '请择定此项';
      fs.appendChild(err);

      els.groups.appendChild(fs);
    });
  }

  function renderChips(g) {
    const wrap = document.createElement('div');
    wrap.className = 'chips';
    const isRefs = g.type === 'refs';
    g.data.forEach((item) => {
      const label = document.createElement('label');
      label.className = 'chip' + (isRefs ? ' chip-ref' : '');

      const input = document.createElement('input');
      input.type = (g.type === 'multi' || g.type === 'refs') ? 'checkbox' : 'radio';
      input.name = 'opt-' + g.key;
      input.value = item.id;
      input.title = item.desc || '';
      if (isRefs) {
        input.checked = state.prefs.refs.includes(item.id);
      } else {
        const pre = state.prefs[g.key];
        const hit = Array.isArray(pre) ? pre.includes(item.id) : pre === item.id;
        input.checked = !!hit;
      }
      input.addEventListener('change', function () { onPrefChange(g, input); });

      const span = document.createElement('span');
      if (isRefs) {
        span.innerHTML =
          '<span class="ref-title">《' + esc(item.title) + '》 · ' + esc(item.author) + '</span>' +
          '<span class="ref-tag">' + esc(item.tag) + '</span>';
      } else {
        span.textContent = item.name;
      }
      label.appendChild(input);
      label.appendChild(span);
      wrap.appendChild(label);
    });
    return wrap;
  }

  function renderChapters(g) {
    const wrap = document.createElement('div');
    wrap.className = 'chips chapters-row';
    g.data.forEach((n) => {
      const label = document.createElement('label');
      label.className = 'chip';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'opt-chapters';
      input.value = String(n);
      input.checked = state.prefs.chapters === n;
      input.addEventListener('change', function () {
        if (this.checked) state.prefs.chapters = n;
        refreshLengthNote();
      });
      const span = document.createElement('span');
      span.textContent = n + ' 章';
      label.appendChild(input);
      label.appendChild(span);
      wrap.appendChild(label);
    });
    return wrap;
  }

  function renderCustom() {
    const wrap = document.createElement('div');
    wrap.className = 'custom-inputs';
    wrap.innerHTML =
      '<div class="custom-row">' +
      '<label><span class="field-name">主角甲</span><input id="pref-charA" placeholder="姓名 · 性格 · 身份" autocomplete="off"></label>' +
      '<label><span class="field-name">主角乙</span><input id="pref-charB" placeholder="姓名 · 性格 · 身份" autocomplete="off"></label>' +
      '</div>' +
      '<label><span class="field-name">元素</span><textarea id="pref-keywords" placeholder="关键词 / 必现之物 / 剧情要求，如：猫、雨夜、微信聊天记录、结尾留白…"></textarea></label>' +
      '<div class="ai-name-row">' +
      '<button id="btn-ai-name" class="btn btn-quiet" type="button"><span class="ai-spark" aria-hidden="true">✧</span> AI 拟名（主角甲乙 · 元素）</button>' +
      '<span class="ai-name-state" id="ai-name-state" aria-live="polite"></span>' +
      '</div>';
    wrap.querySelector('#pref-charA').value = state.prefs.charA;
    wrap.querySelector('#pref-charB').value = state.prefs.charB;
    wrap.querySelector('#pref-keywords').value = state.prefs.keywords;
    ['#pref-charA', '#pref-charB', '#pref-keywords'].forEach((sel) => {
      wrap.querySelector(sel).addEventListener('input', function () {
        if (sel === '#pref-charA') state.prefs.charA = this.value;
        if (sel === '#pref-charB') state.prefs.charB = this.value;
        if (sel === '#pref-keywords') state.prefs.keywords = this.value;
      });
    });
    wrap.querySelector('#btn-ai-name').addEventListener('click', aiName);
    return wrap;
  }

  /* ---------- AI 拟名 ---------- */
  async function aiName() {
    const prefs = collectPrefs();
    const btn = $('#btn-ai-name');
    const st = $('#ai-name-state');
    btn.disabled = true;
    st.textContent = '拟名中…';
    els.status.textContent = '拟名中…';
    try {
      const res = await fetch(CONFIG.BASE_URL + CONFIG.ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + CONFIG.API_KEY
        },
        body: JSON.stringify({
          model: CONFIG.MODEL,
          messages: [
            { role: 'system', content: '只输出合法 JSON，不要 markdown 代码块，不要任何解释，不要在 JSON 前后加任何文字。' },
            { role: 'user', content: buildNamePrompt(prefs) }
          ],
          stream: true,
          temperature: 1.2,
          max_tokens: 1200
        })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      // 流式读取 content（跳过 reasoning_content）
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8', { stream: true });
      let buffer = '';
      let content = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          const payload = t.slice(5).trim();
          if (payload === '[DONE]') break;
          try {
            const j = JSON.parse(payload);
            const delta = j.choices && j.choices[0] && j.choices[0].delta;
            if (delta && delta.content) content += delta.content;
          } catch (e) { /* ignore */ }
        }
      }
      if (!content.trim()) throw new Error('empty');
      const jsonStr = content.replace(/```json|```/g, '').trim();
      const start = jsonStr.indexOf('{');
      const end = jsonStr.lastIndexOf('}');
      if (start === -1 || end === -1) throw new Error('bad-json');
      const data = JSON.parse(jsonStr.slice(start, end + 1));
      const fmt = (c) => {
        const bits = [];
        if (c.name) bits.push(c.name);
        if (c.personality) bits.push(c.personality);
        if (c.identity) bits.push(c.identity);
        return bits.join(' · ');
      };
      if (data.charA) {
        state.prefs.charA = fmt(data.charA);
        const el = $('#pref-charA');
        if (el) el.value = state.prefs.charA;
      }
      if (data.charB) {
        state.prefs.charB = fmt(data.charB);
        const el = $('#pref-charB');
        if (el) el.value = state.prefs.charB;
      }
      if (data.keywords && data.keywords.length) {
        state.prefs.keywords = data.keywords.join('、');
        const el = $('#pref-keywords');
        if (el) el.value = state.prefs.keywords;
      }
      st.textContent = '已拟好，看看合不合意';
      els.status.textContent = '候墨';
      announce('AI 拟名完成');
    } catch (e) {
      st.textContent = '拟名失败，请重试';
      els.status.textContent = '候墨';
      announce('AI 拟名失败');
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------- 联动与收集 ---------- */
  function onPrefChange(g, input) {
    const fs = input.closest('.opt-group');
    fs.classList.remove('has-error');
    if (g.type === 'multi') {
      const checked = Array.from(fs.querySelectorAll('input:checked')).map((i) => i.value);
      if (checked.length > (g.max || 99)) {
        input.checked = false;
        announce('至多择取 ' + g.max + ' 项');
        return;
      }
      state.prefs[g.key] = checked;
    } else if (g.type === 'refs') {
      state.prefs.refs = Array.from(fs.querySelectorAll('input:checked')).map((i) => i.value);
    } else {
      state.prefs[g.key] = input.checked ? input.value : null;
    }
    if (g.key === 'font') applyFont(state.prefs.font);
    refreshLengthNote();
    refreshMeta();
  }

  function collectPrefs() {
    GROUPS.forEach((g) => {
      const fs = els.groups.querySelector('.opt-group[data-key="' + g.key + '"]');
      if (!fs) return;
      if (g.type === 'single') {
        const c = fs.querySelector('input:checked');
        state.prefs[g.key] = c ? c.value : null;
      } else if (g.type === 'multi') {
        state.prefs[g.key] = Array.from(fs.querySelectorAll('input:checked')).map((i) => i.value);
      } else if (g.type === 'refs') {
        state.prefs.refs = Array.from(fs.querySelectorAll('input:checked')).map((i) => i.value);
      } else if (g.type === 'chapters') {
        const c = fs.querySelector('input:checked');
        if (c) state.prefs.chapters = parseInt(c.value, 10);
      }
    });
    return state.prefs;
  }

  function applyPrefsToUI() {
    GROUPS.forEach((g) => {
      const fs = els.groups.querySelector('.opt-group[data-key="' + g.key + '"]');
      if (!fs) return;
      fs.querySelectorAll('input').forEach((input) => {
        if (g.type === 'multi' || g.type === 'refs') {
          input.checked = (state.prefs[g.key] || []).includes(input.value);
        } else if (g.type === 'chapters') {
          input.checked = String(state.prefs.chapters) === input.value;
        } else {
          input.checked = state.prefs[g.key] === input.value;
        }
      });
    });
    const a = $('#pref-charA'), b = $('#pref-charB'), k = $('#pref-keywords');
    if (a) a.value = state.prefs.charA || '';
    if (b) b.value = state.prefs.charB || '';
    if (k) k.value = state.prefs.keywords || '';
    applyFont(state.prefs.font || 'song');
    refreshLengthNote();
    refreshMeta();
  }

  function applyFont(fontId) {
    document.body.dataset.font = fontId || 'song';
    state.prefs.font = fontId || 'song';
  }

  function validate(prefs) {
    let ok = true;
    GROUPS.forEach((g) => {
      if (!g.required) return;
      const v = prefs[g.key];
      const empty = Array.isArray(v) ? v.length === 0 : !v;
      if (empty) {
        const fs = els.groups.querySelector('.opt-group[data-key="' + g.key + '"]');
        if (fs) {
          fs.classList.add('has-error');
          const first = fs.querySelector('input');
          if (first) first.focus();
        }
        ok = false;
      }
    });
    return ok;
  }

  /* ---------- 篇幅字数指标 ---------- */
  function refreshLengthNote() {
    const note = $('#length-note');
    if (!note) return;
    const len = LENGTHS.find((l) => l.id === state.prefs.length) || LENGTHS[0];
    if (state.prefs.length === 'serial') {
      const total = (state.prefs.chapters || 5) * 1000;
      note.textContent = len.note + ' · ' + state.prefs.chapters + ' 章 ≈ ' + total + ' 字上下';
    } else {
      note.textContent = len.note;
    }
  }

  /* ---------- 题跋信息 ---------- */
  function metaLine(prefs) {
    const g = GENRES.find((x) => x.id === prefs.genre);
    const c = CP_OPTIONS.find((x) => x.id === prefs.cp);
    const m = (prefs.moods || []).map((id) => {
      const mm = MOODS.find((x) => x.id === id);
      return mm ? mm.name : '';
    }).filter(Boolean);
    const e = ENDINGS.find((x) => x.id === prefs.ending);
    const l = LENGTHS.find((x) => x.id === prefs.length);
    const bits = [g ? g.name : '', c ? c.name : '', m[0] || '', e ? e.name : '', l ? l.name : ''].filter(Boolean);
    if (prefs.length === 'serial') bits.push(prefs.chapters + ' 章');
    return bits.join(' · ');
  }

  function refreshMeta() {
    const prefs = collectPrefs();
    const line = metaLine(prefs);
    els.meta.textContent = line ? '今拟：' + line : '择定偏好，落笔即成篇';
    els.colophon.textContent = line;
  }

  /* ============================================================
   * 一键随机（抽卡）
   * ============================================================ */
  async function randomDraw() {
    if (state.busy) { announce('正在研墨中，稍候再抽'); return; }
    const prefs = randomPrefs();
    state.prefs = Object.assign({}, state.prefs, prefs);
    applyPrefsToUI();
    refreshMeta();

    // 抽签浮层
    const t = els.fortuneToast;
    const line = fortuneLine(prefs);
    t.textContent = '';
    const span = document.createElement('span');
    span.className = 'fortune-line';
    span.textContent = '抽中：' + line;
    t.appendChild(span);
    t.hidden = false;
    t.classList.remove('show');
    requestAnimationFrame(() => t.classList.add('show'));
    announce('抽中：' + line);

    // 抽卡粒子
    Ink.fortuneBurst && Ink.fortuneBurst();

    // 自动开始生成
    setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => { t.hidden = true; }, 500);
      generate('fresh');
    }, 1400);
  }

  /* ============================================================
   * 增量渲染器（流式正文）
   * ============================================================ */
  class StoryRenderer {
    constructor() {
      this.buf = '';
      this.liveNodes = [];
      this.para = null;
      this.chapterCount = 0;
      this.caret = document.createElement('span');
      this.caret.className = 'caret';
      this.caret.setAttribute('aria-hidden', 'true');
      els.body.appendChild(this.caret);
    }

    isChapter(t) {
      const clean = t.replace(/^#+\s*/, '').replace(/^\*\*|\*\*$/g, '');
      return /^【[^】]+】$/.test(clean) ||
        /^第[0-9一二三四五六七八九十百千万两零]+[章回节][^\n]*/.test(clean) ||
        /^(楔子|尾声|后记|番外)/.test(clean) ||
        /^【?[一二三四五六七八九十]+、/.test(clean);
    }

    chapterTitle(t) {
      return t.replace(/^#+\s*/, '').replace(/^【|】$/g, '').replace(/^\*\*|\*\*$/g, '');
    }

    push(text) {
      this.buf += text;
      let idx;
      while ((idx = this.buf.indexOf('\n')) !== -1) {
        const line = this.buf.slice(0, idx).replace(/\r/g, '');
        this.buf = this.buf.slice(idx + 1);
        this.commitLine(line);
      }
      if (this.buf.length) this.liveAppend(this.buf);
      this.autoScroll();
    }

    liveAppend(partial) {
      if (!this.para) this.openPara();
      const n = document.createTextNode(partial);
      els.body.insertBefore(n, this.caret);
      this.liveNodes.push(n);
    }

    clearLive() {
      this.liveNodes.forEach((n) => n.remove());
      this.liveNodes = [];
    }

    commitLine(line) {
      this.clearLive();
      const t = line.trim();
      this.closePara();
      if (!t) return;
      if (this.isChapter(t)) {
        this.addChapter(t);
      } else {
        this.openPara();
        this.para.appendChild(document.createTextNode(t));
      }
    }

    openPara() {
      const p = document.createElement('p');
      els.body.insertBefore(p, this.caret);
      this.para = p;
    }

    closePara() {
      if (this.para && !this.para.textContent.trim()) this.para.remove();
      this.para = null;
    }

    addChapter(t) {
      const text = this.chapterTitle(t);
      const h = document.createElement('h2');
      h.className = 'chapter-title';
      h.textContent = text;
      els.body.insertBefore(h, this.caret);
      this.chapterCount++;
    }

    autoScroll() {
      const r = els.reader;
      if (r.scrollHeight - r.scrollTop - r.clientHeight < 150) {
        r.scrollTop = r.scrollHeight;
      }
    }

    finish() {
      this.clearLive();
      this.closePara();
      if (this.buf.trim()) {
        const t = this.buf.trim();
        this.buf = '';
        if (this.isChapter(t)) this.addChapter(t);
        else {
          this.openPara();
          this.para.appendChild(document.createTextNode(t));
          this.closePara();
        }
      }
      if (this.caret.parentNode) this.caret.remove();
    }
  }

  let renderer = null;

  function resetStory(keepText) {
    while (els.body.firstChild) els.body.removeChild(els.body.firstChild);
    if (!keepText) state.fullText = '';
    state.finished = false;
    state.currentId = null;
    els.stop.hidden = true;
    els.cont.hidden = true;
    els.copy.hidden = true;
    els.export.hidden = true;
    els.favorite.hidden = true;
    els.status.textContent = '研墨中…';
    els.status.className = 'gen-status working';
  }

  /* ============================================================
   * 生成流程（SSE 流式）
   * ============================================================ */
  function describeError(err, statusCode) {
    if (err && err.name === 'AbortError') {
      if (err.message === 'timeout') return { type: 'timeout', msg: '生成超时，连接已挂起。可稍后点"续写"接上。' };
      return { type: 'aborted', msg: '已止墨，墨稿保留在此。' };
    }
    switch (statusCode) {
      case 401: return { type: 'auth', msg: '密钥无效（401）：请检查 js/config.js 中的 API_KEY 是否正确。' };
      case 402: return { type: 'quota', msg: '账户余额不足（402）：请前往 DeepSeek 开放平台充值后重试。' };
      case 429: return { type: 'rate', msg: '请求过于频繁（429）：请稍候片刻再试。' };
      default:
        if (statusCode >= 500) return { type: 'server', msg: '服务端繁忙（' + statusCode + '）：请稍后重试。' };
        return { type: 'network', msg: '网络连接失败：请检查网络后重试。' };
    }
  }

  function setGenerating(on) {
    state.busy = on;
    els.generate.disabled = on;
    els.random.disabled = on;
    const label = els.generate.querySelector('.btn-label');
    if (on) {
      label.textContent = '研墨中';
      els.stop.hidden = false;
    } else {
      label.textContent = state.finished ? '再研一篇' : '研墨成文';
      els.stop.hidden = true;
    }
    if (state.fullText.length) {
      els.copy.hidden = false;
      els.export.hidden = false;
    }
  }

  async function streamChat(messages, maxTokens, temperature, retryLeft) {
    if (retryLeft === undefined) retryLeft = CONFIG.MAX_RETRY;

    const controller = new AbortController();
    state.abort = controller;
    let watchdog = null;
    const resetWatch = () => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => controller.abort('timeout'), CONFIG.TIMEOUT_MS);
    };
    resetWatch();

    let statusCode = 0;
    let gotAny = false;
    let endedClean = false;
    try {
      const res = await fetch(CONFIG.BASE_URL + CONFIG.ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + CONFIG.API_KEY
        },
        body: JSON.stringify({
          model: CONFIG.MODEL,
          messages: messages,
          stream: true,
          temperature: temperature,
          max_tokens: maxTokens
        }),
        signal: controller.signal
      });
      statusCode = res.status;
      if (!res.ok) throw new Error('HTTP ' + res.status);

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8', { stream: true });
      let buffer = '';
      let sawReasoning = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        resetWatch();
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          const payload = t.slice(5).trim();
          if (payload === '[DONE]') {
            endedClean = true;
            break;
          }
          try {
            const j = JSON.parse(payload);
            const delta = j.choices && j.choices[0] && j.choices[0].delta;
            if (delta && delta.reasoning_content && !sawReasoning) {
              sawReasoning = true;
              els.status.textContent = '运思中…';
            }
            const content = delta && delta.content;
            if (content) {
              gotAny = true;
              if (sawReasoning) {
                els.status.textContent = '落笔中…';
                sawReasoning = false;
              }
              state.fullText += content;
              renderer.push(content);
            }
          } catch (e) { /* 半行 JSON，忽略 */ }
        }
        if (endedClean) break;
      }
      if (!gotAny && retryLeft > 0) {
        els.status.textContent = '运思未成，重试中…';
        await streamChat(messages, maxTokens, temperature, retryLeft - 1);
        return;
      }
      finishGen();
    } catch (err) {
      handleFail(err, statusCode);
    } finally {
      clearTimeout(watchdog);
    }
  }

  function finishGen() {
    if (renderer) renderer.finish();
    state.finished = true;
    setGenerating(false);
    const count = state.fullText.replace(/\s/g, '').length;
    if (!count) {
      els.status.textContent = '未获得正文，可再试一次';
      els.status.className = 'gen-status error';
      announce('本次未获得正文，请重试');
      els.cont.hidden = true;
      return;
    }
    els.status.textContent = '成文 · 共 ' + count + ' 字';
    els.status.className = 'gen-status done';
    announce('生成完成，共 ' + count + ' 字');
    els.cont.hidden = false;
    els.favorite.hidden = false;
    syncFavUI(false);
    sealAtEnd();
    saveToLibrary(count);
    recordGeneration(state.user);
  }

  function saveToLibrary(count) {
    if (!state.user) return;
    const prefs = collectPrefs();
    const id = 'b' + Date.now() + Math.random().toString(36).slice(2, 6);
    state.currentId = id;
    addToLibrary({
      id: id,
      title: metaLine(prefs) || '未定名',
      brief: metaLine(prefs),
      prefs: Object.assign({}, prefs),
      text: state.fullText,
      chars: count,
      fav: false,
      createdAt: Date.now()
    });
    // 未登录时不入库，仅本会话可读
  }

  function handleFail(err, statusCode) {
    if (renderer) renderer.finish();
    state.finished = false;
    setGenerating(false);
    const info = describeError(err, statusCode);
    els.status.textContent = info.msg;
    els.status.className = 'gen-status error';
    announce('生成失败：' + info.msg);
    if (state.fullText.length) {
      els.cont.hidden = false;
      els.copy.hidden = false;
      els.export.hidden = false;
    }
  }

  function sealAtEnd() {
    const seal = document.createElement('div');
    seal.className = 'seal-end';
    seal.innerHTML = Ink.sealSVG('成文', 56);
    els.body.appendChild(seal);
    requestAnimationFrame(() => {
      seal.classList.add('stamped');
      Ink.stamp(seal);
    });
  }

  /* ---------- 入口 ---------- */
  async function generate(mode) {
    if (!state.user) {
      announce('请先登录再研墨');
      return;
    }
    // 每日限额检查：额度用尽且未解锁时拦截
    const q = quotaState(state.user);
    if (!q.allowed) {
      renderQuota();
      els.quotaPwd.focus();
      announce('今日额度已用完，输入解锁密码后可继续');
      return;
    }
    const prefs = collectPrefs();
    if (!validate(prefs)) {
      announce('请先择定必选偏好');
      return;
    }
    refreshMeta();
    const panel = $('#options-panel');
    if (panel) panel.classList.remove('open');
    // 手机端：开始生成后自动切到阅读页
    goToPage('reader');

    const isContinue = mode === 'continue' && state.fullText.length > 0;
    resetStory(!isContinue);
    renderer = new StoryRenderer();
    if (isContinue) renderer.push(state.fullText);
    state.busy = true;
    setGenerating(true);

    const params = getGenParams(prefs);
    let messages;
    if (isContinue) {
      const tail = state.fullText.slice(-8000);
      messages = [
        { role: 'system', content: buildSystemPrompt(prefs) + '\n注意：本次为续写请求，先理解上文，再无缝接续，不得复述已有内容。' },
        { role: 'user', content: '以下是已生成的上文（节选）：\n\n' + tail + '\n\n请直接从此处继续往下写。' }
      ];
      els.status.textContent = '续墨中…';
    } else {
      messages = [
        { role: 'system', content: buildSystemPrompt(prefs) },
        { role: 'user', content: buildUserPrompt(prefs) }
      ];
    }
    await streamChat(messages, params.maxTokens, params.temperature);
  }

  function stopGen() {
    if (state.abort) state.abort.abort();
  }

  /* ---------- 抄录 / 存卷 ---------- */
  async function copyText() {
    if (!state.fullText) return;
    const mark = () => {
      els.status.textContent = '已抄录';
      els.status.className = 'gen-status done';
    };
    try {
      await navigator.clipboard.writeText(state.fullText);
      mark();
      announce('已抄录全文至剪贴板');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = state.fullText;
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
      if (ok) {
        mark();
        announce('已抄录全文');
      } else {
        els.status.textContent = '抄录失败，请手动复制';
        els.status.className = 'gen-status error';
        announce('抄录失败，请手动复制');
      }
    }
  }

  function exportTxt() {
    if (!state.fullText) return;
    const head = '《' + (els.title.textContent || '未定名') + '》\n' + (els.meta.textContent || '') + '\n\n';
    const blob = new Blob([head + state.fullText], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '墨戏成文.txt';
    a.click();
    URL.revokeObjectURL(a.href);
    announce('已存卷为 txt');
  }

  /* ---------- 提示词预览 ---------- */
  function openPromptView() {
    const prefs = collectPrefs();
    const system = buildSystemPrompt(prefs);
    const user = buildUserPrompt(prefs);
    els.promptContent.innerHTML =
      '<span class="sep">SYSTEM · 系统指令</span>' + esc(system) +
      '<span class="sep">USER · 创作请求</span>' + esc(user);
    els.promptDrawer.hidden = false;
    els.closePrompt.focus();
  }

  function closePromptView() {
    els.promptDrawer.hidden = true;
  }

  /* ---------- 书库抽屉 ---------- */
  function openLibrary() {
    if (!state.user) { announce('请先登录'); return; }
    loadUserData();
    renderLibrary();
    renderProfile();
    els.libraryDrawer.hidden = false;
    els.closeLibrary.focus();
  }

  function closeLibrary() {
    els.libraryDrawer.hidden = true;
  }

  /* ---------- 手机端左右分页 ---------- */
  function isMobile() {
    return window.matchMedia('(max-width: 940px)').matches;
  }

  function goToPage(target) {
    if (!els.layout || !isMobile()) return;
    const tab = target === 'reader' ? 1 : 0;
    els.layout.scrollTo({ left: tab * els.layout.clientWidth, behavior: 'smooth' });
    updatePageTabs(target);
  }

  function updatePageTabs(target) {
    if (!els.pageTabs) return;
    els.pageTabs.querySelectorAll('.page-tab').forEach((b) => {
      const active = b.dataset.target === target;
      b.classList.toggle('is-active', active);
      if (active) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }

  function watchPageTabs() {
    if (!els.layout) return;
    let ticking = false;
    els.layout.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const w = els.layout.clientWidth;
        if (!w) return;
        const page = Math.round(els.layout.scrollLeft / w);
        updatePageTabs(page === 0 ? 'options' : 'reader');
      });
    });
    if (els.pageTabs) {
      els.pageTabs.querySelectorAll('.page-tab').forEach((b) => {
        b.addEventListener('click', () => goToPage(b.dataset.target));
      });
    }
  }

  /* ---------- 辅助 ---------- */
  function announce(msg) {
    els.live.textContent = '';
    requestAnimationFrame(() => {
      els.live.textContent = msg;
    });
  }

  function initSeals() {
    const brand = $('#brand-seal');
    brand.dataset.seal = '墨戏';
    brand.dataset.size = '44';
    const footer = $('#footer-seal');
    footer.dataset.seal = '五卷';
    footer.dataset.size = '22';
    els.storySeal.dataset.seal = '新作';
    els.storySeal.dataset.size = '52';
    const authSeal = $('#auth-seal');
    authSeal.dataset.seal = '入阁';
    authSeal.dataset.size = '64';
    Ink.init();
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    els.generate.addEventListener('click', () => generate('fresh'));
    els.random.addEventListener('click', randomDraw);
    els.stop.addEventListener('click', stopGen);
    els.cont.addEventListener('click', () => generate('continue'));
    els.copy.addEventListener('click', copyText);
    els.export.addEventListener('click', exportTxt);
    els.favorite.addEventListener('click', toggleCurrentFav);
    els.openPrompt.addEventListener('click', openPromptView);
    els.closePrompt.addEventListener('click', closePromptView);
    els.openLibrary.addEventListener('click', openLibrary);
    els.closeLibrary.addEventListener('click', closeLibrary);
    els.profileApply.addEventListener('click', applyProfile);
    els.openOpts.addEventListener('click', () => $('#options-panel').classList.add('open'));
    els.closeOpts.addEventListener('click', () => $('#options-panel').classList.remove('open'));
    els.authForm.addEventListener('submit', handleAuth);
    els.authToggle.addEventListener('click', toggleAuthMode);
    els.logout.addEventListener('click', logout);
    els.quotaUnlock.addEventListener('click', tryUnlock);
    els.quotaPwd.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        tryUnlock();
      }
    });

    els.promptDrawer.addEventListener('click', (e) => {
      if (e.target === els.promptDrawer) closePromptView();
    });
    els.libraryDrawer.addEventListener('click', (e) => {
      if (e.target === els.libraryDrawer) closeLibrary();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!els.promptDrawer.hidden) closePromptView();
        else if (!els.libraryDrawer.hidden) closeLibrary();
        else $('#options-panel').classList.remove('open');
      }
    });
  }

  function toggleAuthMode() {
    authMode = authMode === 'login' ? 'register' : 'login';
    els.authSubmitLabel = els.authSubmitLabel || $('#auth-submit-label');
    $('#auth-submit-label').textContent = authMode === 'login' ? '入阁' : '立名注册';
    els.authToggle.textContent = authMode === 'login' ? '没有名号？点此注册' : '已有名号？点此登录';
    els.authMsg.textContent = '';
    els.authPass.setAttribute('autocomplete', authMode === 'login' ? 'current-password' : 'new-password');
  }

  /* ---------- 启动 ---------- */
  function init() {
    initSeals();
    renderGroups();
    refreshLengthNote();
    refreshMeta();
    bind();
    watchPageTabs();

    // 恢复会话
    const session = store.get(LS.session, null);
    if (session) {
      enterSession(session);
    } else {
      els.authScreen.hidden = false;
      els.authUser.focus();
    }
    applyFont(state.prefs.font || 'song');
    renderQuota();
    announce('墨戏 · 五卷书 已备墨');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
