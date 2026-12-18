// profile/render.mjs — draws every card in light and dark, then writes README.md.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.CARDS_DIR || join(HERE, 'cards');
const STATIC = process.env.STATIC === '1';
mkdirSync(OUT, { recursive: true });
const cfg = JSON.parse(readFileSync(join(HERE, 'config.json'), 'utf8'));
const dataFile = join(HERE, 'data', 'github.json');
const live = existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, 'utf8')) : null;

const SAMPLE = {
  name: 'Marouane Machkouri', since: '2021', followers: 12, repos: 18, stars: 9,
  commits: 240, prs: 14, issues: 7, contributions: 380,
  calendar: [], languages: [{ name: 'HTML', bytes: 6000 }, { name: 'Java', bytes: 3000 }, { name: 'Python', bytes: 1000 }],
};
const S = live || SAMPLE;
const D = {
  login: cfg.username,
  name: S.name || 'Marouane Machkouri',
  since: S.since || '2021',
  followers: S.followers ?? 0,
  repos: S.repos ?? 0,
  stars: S.stars ?? 0,
  commits: S.commits ?? 0,
  prs: S.prs ?? 0,
  issues: S.issues ?? 0,
  contributions: S.contributions ?? 0,
  calendar: S.calendar || [],
  languages: (S.languages || []).slice().sort((a, b) => b.bytes - a.bytes),
  sample: !live,
};

// ---------- palette ----------
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const ramp = (from, to, n) => Array.from({ length: n }, (_, i) => mix(from, to, i / (n - 1)));
const PAL = {
  light: { card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A', accent: '#E1141A',
    empty: '#F1E2DD', face: ramp('#F7C6BF', '#9A0B10', 7) },
  dark: { card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B', accent: '#FF5A5E',
    empty: '#24100F', face: ramp('#FFB59E', '#4A0709', 7) },
};

// ---------- small helpers ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const R = (x, y, w, h, fill, rx = 0, extra = '') =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"${rx ? ` rx="${rx}"` : ''} fill="${fill}"${extra ? ' ' + extra : ''}/>`;
const T = (x, y, s, size, fill, o = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.weight ? ` font-weight="${o.weight}"` : ''}${o.cls ? ` class="${o.cls}"` : ''}${o.style ? ` style="${o.style}"` : ''}>${esc(s)}</text>`;
const FONT = readFileSync(join(HERE, 'fonts', 'JetBrainsMono-Regular.ttf'));
const fontCache = new Map();
async function fontFace(text) {
  const key = [...new Set(text)].sort().join('');
  if (fontCache.has(key)) return fontCache.get(key);
  const buf = await subsetFont(FONT, key, { targetFormat: 'woff2' });
  const css = `@font-face{font-family:'JBM';src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2');font-weight:400;font-display:block}`;
  fontCache.set(key, css);
  return css;
}
const BASE_CSS = `
svg{font-family:'JBM',ui-monospace,Menlo,monospace}
@keyframes pop{0%{opacity:0;transform:scale(.35)}5%{opacity:1;transform:scale(1.08)}8%{opacity:1;transform:scale(1)}92%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1)}}
@keyframes fadein{0%{opacity:0}6%{opacity:1}92%{opacity:1}100%{opacity:0}}
@keyframes rise{0%{opacity:0;transform:translateY(12px)}6%{opacity:1;transform:translateY(0)}92%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(0)}}
@keyframes draw{0%{stroke-dashoffset:var(--len)}10%{stroke-dashoffset:0}92%{stroke-dashoffset:0}100%{stroke-dashoffset:0;opacity:0}}
@keyframes sweep{0%{transform:translateX(-300px)}12%{transform:translateX(-300px)}26%{transform:translateX(1500px)}100%{transform:translateX(1500px)}}
@keyframes noiseout{0%{opacity:1}14%{opacity:1}22%{opacity:0}100%{opacity:0}}
.k{animation:pop 12s cubic-bezier(.2,.8,.3,1) infinite both}
.f{animation:fadein 12s ease-in-out infinite both}
.u{animation:rise 12s ease-out infinite both}
.n{animation:noiseout 12s linear infinite both}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
`;
let CARDS = [];
async function card(name, w, h, label, body, text) {
  const css = await fontFace(text);
  for (const theme of ['light', 'dark']) {
    const p = PAL[theme];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
<style>${css}${BASE_CSS}${STATIC ? '*{animation:none!important}.n{display:none}' : ''}${body.css ? body.css(theme, p) : ''}</style>
${R(0.5, 0.5, w - 1, h - 1, p.card, 18, `stroke="${p.border}"`)}
${body.draw(theme, p)}
</svg>`;
    writeFileSync(join(OUT, `${name}-${theme}.svg`), svg);
  }
  CARDS.push({ name, w, h, label });
}

// ---------- 5x7 pixel font for the header name ----------
const GLYPHS = {
  M: ['1000001', '1100011', '1010101', '1010101', '1000001', '1000001', '1000001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// ---------- the 40x40 face ----------
let FACE = null;
async function faceGrid() {
  if (FACE) return FACE;
  const { data, info } = await sharp(join(HERE, 'avatar.jpg')).resize(40, 40, { fit: 'cover' }).raw().toBuffer({ resolveWithObject: true });
  const rows = [];
  for (let y = 0; y < 40; y++) {
    const row = [];
    for (let x = 0; x < 40; x++) {
      const i = (y * 40 + x) * info.channels;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const bg = mn > 230 && mx - mn < 18;
      const v = Math.max(0, Math.min(1, (lum - 0.12) / 0.66));
      row.push(bg ? -1 : Math.min(6, Math.max(0, Math.round((1 - v) * 6))));
    }
    rows.push(row);
  }
  FACE = rows;
  return FACE;
}

// ---------- icons ----------
function iconPath(name, size, color, x, y) {
  if (name.startsWith('draw:')) {
    const kind = name.slice(5);
    const s = size / 24;
    const shapes = kind === 'coffee'
      ? '<path d="M4 8.5h12v5.5a6 6 0 0 1-12 0V8.5Z"/><path d="M16 9.5h2.2a2.3 2.3 0 0 1 0 4.6H16"/><path d="M7.5 4.5c0 1 1 1.2 1 2.2"/><path d="M11.5 4.5c0 1 1 1.2 1 2.2"/>'
      : '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15M15 4.5v15"/>';
    return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shapes}</g>`;
  }
  const key = Object.keys(icons).find(k => k.toLowerCase() === 'si' + name.toLowerCase());
  if (!key) return '';
  return `<g transform="translate(${x} ${y}) scale(${size / 24})"><path d="${icons[key].path}" fill="${color}"/></g>`;
}

// ---------- 1. header ----------
async function header() {
  const w = 1280, h = 420;
  const face = await faceGrid();
  const pitch = 9, cell = 8, fx = 56, fy = 30;
  const nameChars = cfg.headerName.toUpperCase().slice(0, 8);
  const np = 14, nc = 12, nx = 470, ny = 56;
  const nameW = nameChars.split('').reduce((a, ch) => a + ((GLYPHS[ch] || GLYPHS[' '])[0].length + 1) * np, 0) - np;
  const draw = (theme, p) => {
    let out = '';
    if (theme === 'dark') out += R(fx - 9, fy - 9, 40 * pitch + 9, 40 * pitch + 9, '#2C1315', 14);
    // face, row by row
    face.forEach((row, y) => {
      let g = '';
      row.forEach((v, x) => {
        g += R(fx + x * pitch, fy + y * pitch, cell, cell, v < 0 ? p.empty : p.face[v], 2);
      });
      out += `<g class="k" style="animation-delay:${(y * 0.05).toFixed(2)}s">${g}</g>`;
    });
    // random contribution graph that resolves into the name
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    let noise = '';
    for (let y = 0; y < 7; y++) for (let x = 0; x < Math.floor(nameW / np) + 1; x++) {
      if (rnd() < 0.2) noise += R(nx + x * np, ny + y * np, nc, nc, p.face[3 + (rnd() < 0.4 ? 1 : 0)], 3);
    }
    out += `<g class="n">${noise}</g>`;
    // the name, lighting up left to right
    let penX = nx;
    nameChars.split('').forEach((ch, li) => {
      const glyph = GLYPHS[ch] || GLYPHS[' '];
      const gw = glyph[0].length;
      let g = '';
      glyph.forEach((line, gy) => line.split('').forEach((bit, gx) => {
        if (bit !== '1') return;
        const x = penX + gx * np, y = ny + gy * np;
        g += R(x, y, nc, nc, p.accent, 3, `class="k" style="animation-delay:${(0.6 + li * 0.18 + gx * 0.02).toFixed(2)}s"`);
      }));
      out += g;
      penX += (gw + 1) * np;
    });
    out += T(nx, 236, cfg.role, 24, p.text, { weight: 600, cls: 'u', style: 'animation-delay:.9s' });
    out += T(nx, 276, cfg.location, 23, p.sub, { cls: 'u', style: 'animation-delay:1.05s' });
    out += T(nx, 318, `${D.repos} public repositories · since ${D.since}`, 20, p.sub, { cls: 'u', style: 'animation-delay:1.2s' });
    return out;
  };
  await card('header', w, h, `${D.name} — ${cfg.role}`, { draw }, cfg.headerName + cfg.role + cfg.location + `${D.repos} public repositories · since ${D.since}`);
}

// ---------- 2. about ----------
async function about() {
  const w = 1280, h = 360;
  const hash = s => {
    let x = 2166136261;
    for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; }
    return x.toString(16).padStart(8, '0').slice(0, 7);
  };
  const lines = cfg.about.slice(0, 4);
  const draw = (theme, p) => {
    let out = T(56, 66, '$ git log --graph --author=marouane', 26, p.sub, { cls: 'f' });
    const top = 112, step = 62;
    const len = step * (lines.length - 1) + 10;
    out += `<line x1="72" y1="${top}" x2="72" y2="${top + len}" stroke="${p.border}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${len}" class="d" style="--len:${len};animation:draw 12s ease-out infinite both"/>`;
    lines.forEach((l, i) => {
      const y = top + i * step;
      const d = 0.15 + i * 0.22;
      out += `<g class="f" style="animation-delay:${d}s">`;
      out += `<circle cx="72" cy="${y}" r="9" fill="${i === 0 ? p.accent : p.card}" stroke="${p.accent}" stroke-width="4"/>`;
      out += T(110, y + 8, hash(l.message), 22, p.accent);
      out += T(230, y + 8, (l.message + (i === 0 ? '  (HEAD -> main)' : '')).slice(0, 68), 22, p.text);
      out += T(1224, y + 8, l.date, 20, p.sub, { anchor: 'end' });
      out += '</g>';
    });
    return out;
  };
  const text = '$ git log --graph --author=marouane' + lines.map(l => hash(l.message) + l.message + l.date).join('') + '(HEAD -> main)';
  await card('about', w, h, 'About, as a git log', { draw }, text);
}

// ---------- 3. stack ----------
async function stack() {
  const w = 1280, h = 260;
  const tools = cfg.stack.slice(0, 8);
  const tw = 132, gap = 24, x0 = (w - (tools.length * tw + (tools.length - 1) * gap)) / 2, y0 = 52;
  const draw = (theme, p) => {
    let out = '';
    tools.forEach((t, i) => {
      const x = x0 + i * (tw + gap);
      out += `<g class="k" style="animation-delay:${(i * 0.16).toFixed(2)}s">`;
      out += R(x, y0, tw, tw, p.empty, 14);
      out += R(x, y0, tw, tw, 'none', 14, `stroke="${p.border}"`);
      out += iconPath(t.icon, 54, p.text, x + (tw - 54) / 2, y0 + 24);
      out += T(x + tw / 2, y0 + 108, t.name, 19, p.text, { anchor: 'middle' });
      out += '</g>';
    });
    return out;
  };
  await card('stack', w, h, 'Stack: ' + tools.map(t => t.name).join(', '), { draw }, 'stack' + tools.map(t => t.name).join(''));
}

// ---------- 4. stats ----------
async function stats() {
  const w = 630, h = 450;
  const rows = [
    { k: 'commits', v: D.commits }, { k: 'PRs', v: D.prs }, { k: 'issues', v: D.issues },
    { k: 'stars', v: D.stars }, { k: 'repos', v: D.repos },
  ];
  const blocks = v => (v <= 0 ? 0 : Math.min(8, Math.max(1, Math.round(Math.log10(v + 1) * 6))));
  const colW = w / rows.length, base = 386, bh = 20, bgap = 5;
  const draw = (theme, p) => {
    let out = T(40, 52, 'by the numbers', 24, p.sub, { cls: 'f' });
    if (D.sample) out += T(w - 40, 52, 'Sample data', 18, p.accent, { anchor: 'end', cls: 'f' });
    rows.forEach((r, i) => {
      const cx = colW * i + colW / 2;
      const n = blocks(r.v);
      out += T(cx, 176, String(r.v), 40, p.text, { anchor: 'middle', weight: 600, cls: 'f', style: `animation-delay:${0.1 + i * 0.1}s` });
      out += T(cx, base + 34, r.k, 20, p.sub, { anchor: 'middle', cls: 'f', style: `animation-delay:${0.15 + i * 0.1}s` });
      if (n === 0) {
        out += R(cx - bh / 2, base - bh, bh, bh, 'none', 4, `stroke="${p.border}" stroke-dasharray="4 4" class="f" style="animation-delay:${0.2 + i * 0.1}s"`);
      } else {
        for (let b = 0; b < n; b++) {
          const y = base - (b + 1) * (bh + bgap) + bgap;
          const shade = Math.min(6, 2 + b);
          out += R(cx - bh / 2, y, bh, bh, p.face[shade], 4, `class="k" style="animation-delay:${(0.2 + i * 0.08 + b * 0.06).toFixed(2)}s"`);
        }
      }
    });
    return out;
  };
  await card('stats', w, h, `Commits ${D.commits}, pull requests ${D.prs}, issues ${D.issues}, stars ${D.stars}, repositories ${D.repos}`, { draw },
    'by the numbersSample data' + rows.map(r => r.k + r.v).join(''));
}

// ---------- 5. languages ----------
async function languages() {
  const w = 630, h = 450;
  const total = D.languages.reduce((a, l) => a + l.bytes, 0) || 1;
  let acc = 0;
  const parts = D.languages.map(l => {
    const pct = Math.round((l.bytes / total) * 100);
    acc += pct;
    return { name: l.name, pct };
  });
  if (parts.length) parts[0].pct += 100 - acc;
  const cells = [];
  parts.forEach((p, i) => { for (let n = 0; n < p.pct; n++) cells.push(i); });
  const pitch = 34, size = 30, gx = 40, gy = 92;
  const draw = (theme, p) => {
    let out = T(40, 52, '100 squares = 100% of the code', 24, p.sub, { cls: 'f' });
    if (D.sample) out += T(w - 40, 52, 'Sample data', 18, p.accent, { anchor: 'end', cls: 'f' });
    cells.forEach((li, i) => {
      const x = gx + (i % 10) * pitch, y = gy + Math.floor(i / 10) * pitch;
      out += R(x, y, size, size, p.face[Math.min(6, 2 + li * 2)], 8, `class="k" style="animation-delay:${(i * 0.035).toFixed(2)}s"`);
    });
    parts.forEach((part, i) => {
      const y = 150 + i * 62;
      const lx = 412;
      out += R(lx, y - 18, 18, 18, p.face[Math.min(6, 2 + i * 2)], 4);
      out += T(lx + 30, y, part.name, 22, p.text);
      out += T(lx + 30, y + 28, `${part.pct}%`, 22, p.sub);
    });
    return out;
  };
  await card('languages', w, h, 'Languages: ' + parts.map(p => `${p.name} ${p.pct}%`).join(', '), { draw },
    '100 squares = 100% of the codeSample data' + parts.map(p => p.name + p.pct).join(''));
}

// ---------- 6. streak ----------
function streaks(cal) {
  let longest = 0, run = 0, start = null, range = null;
  cal.forEach(d => {
    if (d.c > 0) { if (run === 0) start = d.d; run++; if (run > longest) { longest = run; range = [start, d.d]; } }
    else run = 0;
  });
  let current = 0;
  for (let i = cal.length - 1; i >= 0; i--) { if (cal[i].c > 0) current++; else break; }
  return { longest, current, range };
}
const pretty = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
async function streak() {
  const w = 1280, h = 300;
  const cal = D.calendar.length ? D.calendar : Array.from({ length: 371 }, (_, i) => ({ d: '2026-01-01', c: 0 }));
  const st = streaks(cal);
  const offset = new Date(cal[0].d + 'T00:00:00Z').getUTCDay();
  const pitch = 15, size = 12, gx = 48, gy = 96;
  const best = new Set();
  if (st.range) {
    const [a, b] = st.range;
    cal.forEach(d => { if (d.d >= a && d.d <= b) best.add(d.d); });
  }
  const draw = (theme, p) => {
    let out = T(48, 56, `${D.contributions} contributions in the last year`, 26, p.text, { weight: 600, cls: 'f' });
    cal.forEach((d, i) => {
      const col = Math.floor((i + offset) / 7), row = (i + offset) % 7;
      const x = gx + col * pitch, y = gy + row * pitch;
      const fill = d.c === 0 ? p.empty : p.face[Math.min(6, 3 + Math.min(3, d.c - 1))];
      const hot = best.has(d.d);
      out += R(x, y, size, size, fill, 3, `class="k" style="animation-delay:${hot ? (1.2 + [...best].indexOf(d.d) * 0.25).toFixed(2) : (i * 0.002).toFixed(2)}s"`);
    });
    // month labels under the year graph
    let lastMonth = -1, lastCol = -99;
    cal.forEach((d, i) => {
      const m = Number(d.d.slice(5, 7));
      const c = Math.floor((i + offset) / 7);
      if (m !== lastMonth && c - lastCol >= 3) {
        lastMonth = m;
        lastCol = c;
        const col = Math.floor((i + offset) / 7);
        out += T(gx + col * pitch, gy + 7 * pitch + 18, d.d.slice(5, 7) === '01' ? 'Jan' : new Date(d.d + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }), 14, p.sub, { cls: 'f' });
      }
    });
    const px = 900;
    out += T(px, 100, 'current streak', 20, p.sub, { cls: 'f', style: 'animation-delay:.3s' });
    out += T(px, 146, `${st.current} day${st.current === 1 ? '' : 's'}`, 34, p.text, { weight: 600, cls: 'f', style: 'animation-delay:.35s' });
    out += T(px, 200, 'longest streak', 20, p.sub, { cls: 'f', style: 'animation-delay:.45s' });
    out += T(px, 246, `${st.longest} day${st.longest === 1 ? '' : 's'}`, 34, p.text, { weight: 600, cls: 'f', style: 'animation-delay:.5s' });
    if (st.range) out += T(px, 278, `${pretty(st.range[0])} → ${pretty(st.range[1])}`, 18, p.sub, { cls: 'f', style: 'animation-delay:.55s' });
    if (D.sample) out += T(w - 48, 56, 'Sample data', 18, p.accent, { anchor: 'end', cls: 'f' });
    return out;
  };
  await card('streak', w, h, `${D.contributions} contributions in the last year, longest streak ${st.longest} days`, { draw },
    'contributions in the last yearcurrent streaklongest streakdaysSample data' + D.contributions + st.current + st.longest + (st.range ? pretty(st.range[0]) + pretty(st.range[1]) : ''));
}

// ---------- 7. projects ----------
async function projects() {
  const w = 1280;
  await card('projects-heading', w, 110, 'Projects', {
    draw: (theme, p) => T(48, 68, 'projects', 32, p.text, { weight: 600, cls: 'f' }) +
      T(w - 48, 68, `${cfg.projects.length} public repositories`, 22, p.sub, { anchor: 'end', cls: 'f' }),
  }, 'projects4 public repositories');
  const langs = { HTML: 0, Java: 1, '': 2 };
  for (let i = 0; i < Math.min(4, cfg.projects.length); i++) {
    const pr = cfg.projects[i];
    const pw = 630, ph = 210;
    await card(`project-${i + 1}`, pw, ph, `${pr.name} — ${pr.description}`, {
      draw: (theme, p) => {
        let out = `<g class="u" style="animation-delay:${i * 0.1}s">`;
        out += T(40, 62, pr.name, 28, p.text, { weight: 600 });
        out += T(40, 108, pr.description.slice(0, 42), 21, p.sub);
        if (pr.language) {
          out += `<circle cx="46" cy="146" r="7" fill="${p.face[5]}"/>`;
          out += T(64, 153, pr.language, 19, p.sub);
        }
        pr.tags.slice(0, 3).forEach((tg, j) => {
          const tx = 40 + (pr.language ? 170 : 0) + j * 132;
          out += R(tx, 128, 122, 32, p.empty, 16);
          out += T(tx + 61, 150, tg.slice(0, 13), 15, p.sub, { anchor: 'middle' });
        });
        out += T(pw - 40, 62, '↗', 26, p.accent, { anchor: 'end' });
        out += '</g>';
        return out;
      },
    }, pr.name + pr.description + pr.language + pr.tags.join(''));
  }
}

// ---------- 8. links ----------
async function links() {
  const lw = 290, lh = 84;
  for (let i = 0; i < Math.min(4, cfg.links.length); i++) {
    const l = cfg.links[i];
    const label = l.label;
    await card(`link-${i + 1}`, lw, lh, label, {
      draw: (theme, p) => {
        const tw = label.length * 13;
        const x0 = (lw - (34 + 12 + tw)) / 2;
        let out = `<g class="k" style="animation-delay:${i * 0.12}s">`;
        out += R(0, 0, lw, lh, p.empty, 16);
        out += iconPath(l.icon, 28, p.text, x0, (lh - 28) / 2);
        out += T(x0 + 40, lh / 2 + 8, label, 21, p.text);
        out += '</g>';
        return out;
      },
    }, label);
  }
}

// ---------- 9. footer ----------
async function footer() {
  const w = 1280, h = 140;
  const squares = 28;
  const draw = (theme, p) => {
    let out = T(48, 62, '$ git push origin main', 26, p.sub, { cls: 'f' });
    const pitch = 26, size = 18;
    for (let i = 0; i < squares; i++) {
      const filled = i < Math.round(squares * 0.82);
      out += R(48 + i * pitch, 82, size, size, filled ? p.face[5] : p.empty, 4, `class="k" style="animation-delay:${(i * 0.04).toFixed(2)}s"`);
    }
    out += T(w - 48, 104, 'Everything up-to-date', 24, p.accent, { anchor: 'end', cls: 'f', style: 'animation-delay:1.6s' });
    return out;
  };
  await card('footer', w, h, 'Everything up-to-date', { draw }, '$ git push origin mainEverything up-to-date');
}

// ---------- README ----------
const pic = (name, width, alt) => `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">
  <img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}">
</picture>`;
function writeReadme() {
  const link = (name, url, alt) => `<a href="${url}">${pic(name, '23%', alt)}</a>`;
  const rows = [];
  if (SHOW.has('header')) rows.push(pic('header', '100%', `${D.name} — ${cfg.role}, ${cfg.location}`));
  if (SHOW.has('about')) rows.push(pic('about', '100%', 'About, as a git log'));
  if (SHOW.has('stack')) rows.push(pic('stack', '100%', 'Stack'));
  if (SHOW.has('stats') || SHOW.has('languages')) rows.push((SHOW.has('stats') ? pic('stats', '49%', 'GitHub stats') : '') + (SHOW.has('languages') ? pic('languages', '49%', 'Languages') : ''));
  if (SHOW.has('streak')) rows.push(pic('streak', '100%', 'Contribution streak'));
  if (SHOW.has('projects')) {
    rows.push(pic('projects-heading', '100%', 'Projects'));
    rows.push(cfg.projects.slice(0, 4).map((p, i) => `<a href="${p.url}">${pic(`project-${i + 1}`, '49%', `${p.name} — ${p.description}`)}</a>`).join(''));
  }
  if (SHOW.has('links')) rows.push(cfg.links.slice(0, 4).map((l, i) => link(`link-${i + 1}`, l.url, l.label)).join(''));
  if (SHOW.has('footer')) rows.push(pic('footer', '100%', 'Everything up-to-date'));
  const md = rows.map(r => `<p align="center">\n${r}\n</p>`).join('\n\n') + '\n';
  writeFileSync(join(HERE, '..', 'README.md'), md);
}

const SHOW = new Set(cfg.show || ['header', 'about', 'stack', 'stats', 'languages', 'streak', 'projects', 'links', 'footer']);
if (SHOW.has('header')) await header();
if (SHOW.has('about')) await about();
if (SHOW.has('stack')) await stack();
if (SHOW.has('stats')) await stats();
if (SHOW.has('languages')) await languages();
if (SHOW.has('streak')) await streak();
if (SHOW.has('projects')) await projects();
if (SHOW.has('links')) await links();
if (SHOW.has('footer')) await footer();
writeReadme();
console.log(`Rendered ${CARDS.length} cards in light and dark → profile/cards/`);
if (D.sample) console.log('No profile/data/github.json — cards carry the "Sample data" label.');
