# 墨戏五卷书 — Design QA

## Visual target

- User reference: `C:\Users\诗句\Documents\xwechat_files\wxid_s9p5zmmhp0kd22_02a0\temp\RWTemp\2026-08\9e20f478899dc29eb19741386f9343c8\41a2b855b72e9175f45aed7ad4a3de52.jpg`
- Accepted design concept: `C:\Users\诗句\.codex\generated_images\019fd2bd-4858-76d0-80c4-a4db86c1e1c7\exec-8789ce48-69d8-434b-bf6b-32e9b3ba0ce7.png` (793 × 1983)
- Runtime art: `public/ink-landscape-v2.png`

## Render evidence

- Browser method: local Google Chrome through Playwright fallback (Browser plugin was unavailable).
- Mobile viewport: Playwright Pixel 7 device profile; full-page evidence `qa-artifacts/moxi-studio-mobile.png` (1082 × 10873 physical pixels).
- Desktop viewport: 1440 × 900; focused evidence `qa-artifacts/moxi-studio-desktop.png` and `qa-artifacts/moxi-library-desktop.png`.
- State: newly registered account, 10 chapters selected on studio; generated first chapter, favorited book, LXGW WenKai selected in library.

## Comparison findings

1. Information hierarchy matches the accepted concept: masthead, ink title, preference scroll, chapter controls, private-style notice, primary ink CTA, quota panel, and mobile bottom navigation.
2. Palette and texture match: warm xuan paper, smoke-black type, restrained cinnabar selection states, and a genuine generated ink-landscape asset.
3. Dense choice groups remain readable: three-column mobile paper slips and broad desktop grids preserve labels without horizontal overflow.
4. Mobile interaction matches the accepted direction: settings and library are separate pages, linked by a persistent bottom bar and left/right swipe gestures.
5. Typography and controls are real HTML; system Song, LXGW WenKai, and Source Han Serif-style options remain usable and keyboard focusable.
6. The implementation intentionally expands the concept with private AI-assist fields, commercial empty-library state, export controls, favorites, and an explainable 24-dimensional preference profile.
7. Copy diff: the five source books and author names are absent from all public UI and source-facing style cards; only abstract style dimensions are described.

## Fix history

- Corrected the refined mobile grid override that initially left the two scroll panels side by side.
- Removed mobile `content-visibility` placeholders that created blank bands in full-page captures.
- Prevented first-chapter auto-generation from racing into chapter two.
- Preserved locally completed chapter counts against stale detail-fetch responses.
- Verified `5 / 10 / 15 / 20`, default `10`, empty new-user library, favorite state, font switching, and no horizontal overflow.

## Final result

passed
