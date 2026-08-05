/*
 * 墨戏 · 五卷书 — 水墨装饰层
 * 印章 SVG 生成、载入墨点、墨痕鼠标尾迹、盖章动画。
 * 全部装饰均遵循 prefers-reduced-motion。
 */
(function () {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 印章 SVG ---------- */
  function sealSVG(chars, size) {
    const s = size || 44;
    const c = chars || '墨戏';
    const fs = s * 0.34;
    return (
      '<svg class="seal-svg" width="' + s + '" height="' + s + '" viewBox="0 0 100 100" role="img" aria-label="印章：' + c + '">' +
      '<rect x="2.5" y="2.5" width="95" height="95" rx="12" fill="#A63A2A" stroke="#7E2A1F" stroke-width="2"/>' +
      '<rect x="9" y="9" width="82" height="82" rx="7" fill="none" stroke="#F5EFE2" stroke-width="1.6" opacity="0.85"/>' +
      '<g fill="#F5EFE2" font-family="KaiTi, STKaiti, serif" text-anchor="middle">' +
      c.split('').map((ch, i) => '<text x="50" y="' + (50 + (i - (c.length - 1) / 2) * fs * 1.18) + '" font-size="' + fs + '">' + ch + '</text>').join('') +
      '</g></svg>'
    );
  }

  /* ---------- 盖章动画 ---------- */
  function stamp(el) {
    if (!el) return;
    const svg = el.querySelector('.seal-svg') || el;
    if (reduced) return;
    svg.classList.remove('sealing');
    // 强制重排以重放动画
    void svg.getBoundingClientRect();
    svg.classList.add('sealing');
    svg.addEventListener('animationend', function h() {
      svg.classList.remove('sealing');
      svg.removeEventListener('animationend', h);
    });
  }

  /* ---------- 载入墨点级联 ---------- */
  function dropInkDots() {
    if (reduced) return;
    const spots = [
      [12, 26], [22, 18], [8, 42], [86, 22], [92, 48],
      [18, 70], [84, 66], [50, 12], [30, 84], [70, 88]
    ];
    spots.forEach(function (pt, i) {
      const d = document.createElement('span');
      d.className = 'ink-drop';
      d.style.left = pt[0] + 'vw';
      d.style.top = pt[1] + 'vh';
      d.style.animationDelay = (0.25 + i * 0.12) + 's';
      document.body.appendChild(d);
      setTimeout(function () { d.remove(); }, 2600 + i * 120);
    });
  }

  /* ---------- 墨痕鼠标尾迹 ---------- */
  function inkTrail() {
    if (reduced || !window.matchMedia('(pointer: fine)').matches) return;
    let last = 0;
    document.addEventListener('pointermove', function (e) {
      const now = Date.now();
      if (now - last < 46) return;
      last = now;
      const d = document.createElement('span');
      d.className = 'ink-trail';
      d.style.left = (e.clientX + (Math.random() * 10 - 5)) + 'px';
      d.style.top = (e.clientY + (Math.random() * 10 - 5)) + 'px';
      document.body.appendChild(d);
      setTimeout(function () { d.remove(); }, 800);
    }, { passive: true });
  }

  /* ---------- 抽卡墨点迸溅 ---------- */
  function fortuneBurst() {
    if (reduced) return;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.32;
    for (let i = 0; i < 26; i++) {
      const d = document.createElement('span');
      d.className = 'fortune-particle';
      const ang = (Math.PI * 2 * i) / 26 + Math.random() * 0.4;
      const dist = 90 + Math.random() * 160;
      const x = cx + Math.cos(ang) * dist;
      const y = cy + Math.sin(ang) * dist * 0.55;
      d.style.setProperty('--fx', x + 'px');
      d.style.setProperty('--fy', y + 'px');
      d.style.left = cx + 'px';
      d.style.top = cy + 'px';
      d.style.background = i % 4 === 0 ? 'rgba(176,58,46,0.55)' : 'rgba(43,38,32,0.5)';
      d.style.animationDelay = (Math.random() * 0.12) + 's';
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 1300);
    }
  }

  /* ---------- 初始化 ---------- */
  window.Ink = {
    sealSVG: sealSVG,
    stamp: stamp,
    fortuneBurst: fortuneBurst,
    init: function () {
      document.querySelectorAll('[data-seal]').forEach(function (el) {
        el.innerHTML = sealSVG(el.getAttribute('data-seal'), el.getAttribute('data-size') || 44);
      });
      dropInkDots();
      inkTrail();
    }
  };
})();
