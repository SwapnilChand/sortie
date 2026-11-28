// SORTIE static site builder. Zero config: `node scripts/build.mjs` -> dist/
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const campaigns = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/campaigns.json'), 'utf8'));
const SITE = cfg.url.replace(/\/$/, '');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(3, '0');
const fmtDate = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

// ---- frontmatter (key: value, key: [a, b]) ----
function parse(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  if (m) for (const line of m[1].split('\n')) {
    const i = line.indexOf(':'); if (i < 0) continue;
    const k = line.slice(0, i).trim(); let v = line.slice(i + 1).trim();
    if (v.startsWith('[') && v.endsWith(']')) v = v.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean);
    else v = v.replace(/^["']|["']$/g, '');
    meta[k] = v;
  }
  return { meta, md: m ? m[2] : raw };
}

const missions = fs.readdirSync(path.join(ROOT, 'content/missions'))
  .filter(f => f.endsWith('.md') && !f.startsWith('_'))
  .map(f => {
    const { meta, md } = parse(path.join(ROOT, 'content/missions', f));
    const slug = f.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
    return { ...meta, slug, tags: meta.tags || [], html: marked.parse(md), words: md.split(/\s+/).length };
  })
  .filter(p => p.draft !== 'true')
  .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
missions.forEach((p, i) => { p.n = i + 1; p.url = `missions/${p.slug}.html`; p.abs = `${SITE}/${p.url}`; p.mins = Math.max(1, Math.round(p.words / 220)); });
const latestFirst = [...missions].reverse();
const allTags = [...new Set(missions.flatMap(p => p.tags))].sort();

function streak() {
  const days = new Set(missions.map(p => p.date)); if (!days.size) return 0;
  let d = new Date(latestFirst[0].date + 'T00:00:00Z'), n = 0;
  while (days.has(d.toISOString().slice(0, 10))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}

// ---- pieces ----
const logoSvg = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 29 9v14l-13 7-13-7V9z" fill="none" stroke="#c9a650" stroke-width="2.4"/><path d="M10 20 16 9l6 11h-4l-2-4-2 4z" fill="#f4ecd8"/></svg>`;
// reader-facing share: prefills only the post title + link, so a reader posts about it
const shareIntent = p => `https://x.com/intent/post?text=${encodeURIComponent(p.title)}&url=${encodeURIComponent(p.abs)}`;

function layout({ title, desc, r, body, current, ogUrl, extraHead = '', pre = '', hud = true, screen = '' }) {
  const full = title ? `${title} · ${cfg.title}` : `${cfg.title} · ${cfg.pilot}'s field log`;
  const tabs = [['index.html', 'MENU'], ['log.html', 'LOG'], ['campaigns.html', 'CAMPAIGNS'], ['dossier.html', 'DOSSIER']]
    .map(([h, l]) => `<a href="${r}${h}"${current === h ? ' aria-current="page"' : ''}>${l}</a>`).join('');
  const ticker = latestFirst.slice(0, 6).map(p => `<span>▸ MISSION ${pad(p.n)} · ${esc(p.title.toUpperCase())}</span>`).join('')
    + (cfg.hiring ? `<span>▲ PILOT AVAILABLE FOR HIRE · ${esc(cfg.role.toUpperCase())}</span>` : '');
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc || cfg.description)}">
<meta name="author" content="${esc(cfg.pilot)}">
<meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(desc || cfg.description)}">
<meta property="og:type" content="${ogUrl && ogUrl.includes('/missions/') ? 'article' : 'website'}"><meta property="og:url" content="${esc(ogUrl || SITE + '/')}">
<meta property="og:image" content="${SITE}/assets/og.png"><meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" title="${esc(cfg.title)}" href="${r}rss.xml">
<link rel="icon" href="${r}assets/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Chakra+Petch:wght@500;600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,600;1,400&family=JetBrains+Mono:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${r}assets/sortie.css">
${extraHead}
</head><body${screen ? ` data-screen="${screen}"` : ''}>
${pre}
<div class="console"><div class="screenbox">
${hud ? `<div class="returnbar"><a class="rb-home" href="${r}index.html">&#9664; Menu</a><span class="rb-brand">${esc(cfg.title)}</span><nav class="rb-tabs" aria-label="Sections">${tabs}</nav></div>` : ''}
<main>${body}</main>
</div>
<div class="ticker" aria-hidden="true"><div>${ticker}${ticker}</div></div>
</div>
<div class="controls">
<span id="clock" aria-label="Local time"></span>
<button class="tog" id="t-mus" aria-pressed="true" title="Ambient music">MUSIC</button>
<button class="tog" id="t-sfx" aria-pressed="true" title="Sound effects (M)">SFX</button>
<button class="tog" id="t-plain" aria-pressed="false" title="Plain reading mode (P)">PLAIN</button></div>
<footer><div class="wrap"><span>© ${new Date().getFullYear()} ${esc(cfg.pilot)} · built from plain Markdown, deployed on GitHub Pages</span>
<span><a href="${r}rss.xml">RSS</a> · number keys jump · M sound · P plain</span></div></footer>
<script src="${r}assets/sortie.js"></script>
</body></html>`;
}

const tagList = tags => `<span class="tags">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</span>`;
const logRows = (list, r) => list.map(p => `<tr data-tags="${esc(p.tags.join(' '))}">
<td class="n">#${pad(p.n)}</td><td class="d">${esc(fmtDate(p.date))}</td>
<td class="c3"><a class="t" href="${r}${p.url}">${esc(p.title)}</a><div style="font-size:14px;color:var(--ink-2);margin-top:3px">${esc(p.summary || '')}</div></td>
<td class="c4">${tagList(p.tags)}</td></tr>`).join('');
const logTable = (list, r) => !list.length ? '<p style="margin:0;color:var(--ink-2)">No debriefs on file yet.</p>' : `<div class="scroll"><table class="log"><thead><tr><th>NO.</th><th>DATE</th><th>MISSION</th><th>LOADOUT</th></tr></thead><tbody>${logRows(list, r)}</tbody></table></div>`;

function campaignCard(slug, r, withThread) {
  const c = campaigns[slug]; const ms = missions.filter(p => p.campaign === slug);
  const chain = ms.map(p => `<li><a href="${r}${p.url}">#${pad(p.n)} ${esc(p.title)}</a></li>`).join('')
    + (c.status !== 'complete' ? (c.objectives || []).map(o => `<li class="planned">${esc(o)}</li>`).join('') : '');
  const thread = [`🧵 ${c.title}: ${c.subtitle}`, '', c.brief, '',
    ...ms.map((p, i) => `${i + 1}/ ${p.title}\n${p.summary || ''}\n${p.abs}`), '', `Full log: ${SITE}/campaigns.html#${slug}`].join('\n');
  const ready = c.status === 'complete';
  return `<section class="plate" id="${esc(slug)}"><div class="bar"><span>${esc(c.title.toUpperCase())}</span><span class="st ${ready ? 'complete' : c.status === 'planned' ? 'planned' : 'in-progress'}">${ready ? 'COMPLETE · READY FOR X' : 'IN PROGRESS'}</span></div>
<div class="in"><h3>${esc(c.subtitle)}</h3><p style="margin:0;color:var(--ink-2)">${esc(c.brief)}</p>
<ol class="chain">${chain}</ol>
${withThread ? `<details style="margin-top:14px"><summary style="cursor:pointer;font:600 14px var(--head);letter-spacing:.05em">X THREAD DRAFT (${ms.length} part${ms.length === 1 ? '' : 's'})</summary>
<textarea id="th-${esc(slug)}" readonly rows="8" style="width:100%;margin-top:10px;font:14px/1.5 var(--mono);background:var(--code);color:var(--code-ink);border:0;padding:12px">${esc(thread)}</textarea>
<button class="btn ghost" data-copy="th-${esc(slug)}">COPY THREAD</button></details>` : ''}
${c.x_thread ? `<p><a href="${esc(c.x_thread)}">Read the thread on X ↗</a></p>` : ''}</div></section>`;
}

const mechSvg = `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Radar scope with a walker mech">
<defs><radialGradient id="rg" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#5b4c2b"/><stop offset="1" stop-color="#241e12"/></radialGradient>
<linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="#c9a650" stop-opacity="0"/><stop offset="1" stop-color="#c9a650" stop-opacity=".55"/></linearGradient>
<linearGradient id="hull" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1e2b6"/><stop offset="1" stop-color="#b9a067"/></linearGradient></defs>
<rect width="400" height="260" fill="url(#rg)"/>
<g fill="none" stroke="#c9a650" stroke-opacity=".28"><circle cx="200" cy="130" r="40"/><circle cx="200" cy="130" r="80"/><circle cx="200" cy="130" r="120"/><circle cx="200" cy="130" r="160"/><path d="M0 130H400M200 0V260"/></g>
<g class="sweep"><path d="M200 130 L360 130 A160 160 0 0 0 313 17 Z" fill="url(#sw)"/></g>
<g fill="#e07a4c"><circle cx="292" cy="72" r="3.5"><animate attributeName="opacity" values="1;.2;1" dur="2s" repeatCount="indefinite"/></circle><circle cx="118" cy="190" r="3"><animate attributeName="opacity" values=".2;1;.2" dur="2.6s" repeatCount="indefinite"/></circle></g>
<ellipse cx="200" cy="222" rx="70" ry="9" fill="#000" opacity=".35"/>
<g stroke="#3a2f1b" stroke-width="2" stroke-linejoin="round">
<path d="M176 160 166 196 172 220H154l4-26 6-36z" fill="#9c8650"/><path d="M224 160 234 196 228 220h18l-4-26-6-36z" fill="#9c8650"/>
<rect x="150" y="214" width="32" height="10" fill="#7d6a3e"/><rect x="218" y="214" width="32" height="10" fill="#7d6a3e"/>
<path d="M162 104h76l10 22-12 34h-72l-12-34z" fill="url(#hull)"/>
<path d="M182 110h36l6 14h-48z" fill="#2f6f6a"/><path d="M186 113h14l-3 7h-14z" fill="#9fe0d6" opacity=".7" stroke="none"/>
<rect x="128" y="100" width="30" height="26" fill="#cdb67c"/><rect x="242" y="100" width="30" height="26" fill="#cdb67c"/>
<g fill="#3a2f1b" stroke="none"><circle cx="136" cy="108" r="3"/><circle cx="148" cy="108" r="3"/><circle cx="136" cy="118" r="3"/><circle cx="148" cy="118" r="3"/><circle cx="252" cy="108" r="3"/><circle cx="264" cy="108" r="3"/><circle cx="252" cy="118" r="3"/><circle cx="264" cy="118" r="3"/></g>
<path d="M138 126v26h12v-26M250 126v26h12v-26" fill="#8a7445"/>
<path d="M192 160h16v8h-16z" fill="#7d6a3e"/></g>
<text x="14" y="22" fill="#c9a650" font-family="JetBrains Mono,monospace" font-size="11">UNIT SW-01 · STATUS: DEPLOYED</text>
<text x="14" y="248" fill="#c9a650" fill-opacity=".7" font-family="JetBrains Mono,monospace" font-size="10">GRID 27.11 · IST</text>
</svg>`;

// ---- pages ----
function pageIndex() {
  const r = '';
  const has = missions.length > 0;
  const p = latestFirst[0];
  const nC = Object.keys(campaigns).length;
  const crest = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 88 28v44L50 94 12 72V28z" fill="none" stroke="#ff6a1f" stroke-width="3"/><path d="M30 68 50 26l20 42h-12l-8-17-8 17z" fill="#ffb23d"/></svg>`;
  const stars = [[120,80],[300,150],[520,60],[770,120],[980,70],[1110,160],[210,260],[640,210],[900,250],[1050,310],[420,300],[80,340],[1160,300],[360,70]]
    .map(([x,y]) => `<circle cx="${x}" cy="${y}" r="${(x + y) % 4 ? 1 : 1.7}" fill="#dbe8ff" opacity="${0.25 + ((x + y) % 5) / 12}"/>`).join('');
  const backdrop = `<svg class="backdrop" viewBox="0 0 1200 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
<radialGradient id="sky" cx="50%" cy="0%" r="95%"><stop offset="0" stop-color="#17110b"/><stop offset="55%" stop-color="#0a0809"/><stop offset="100%" stop-color="#050609"/></radialGradient>
<radialGradient id="earth" cx="40%" cy="26%" r="82%"><stop offset="0" stop-color="#2f74ad"/><stop offset="52%" stop-color="#123a60"/><stop offset="100%" stop-color="#05121f"/></radialGradient>
<radialGradient id="atm" cx="50%" cy="50%" r="50%"><stop offset="83%" stop-color="#5fd0ff" stop-opacity="0"/><stop offset="95%" stop-color="#5fd0ff" stop-opacity=".5"/><stop offset="100%" stop-color="#5fd0ff" stop-opacity="0"/></radialGradient>
<clipPath id="pc"><circle cx="600" cy="1150" r="660"/></clipPath>
</defs>
<rect width="1200" height="620" fill="url(#sky)"/>${stars}
<circle cx="600" cy="1150" r="712" fill="url(#atm)"/>
<circle cx="600" cy="1150" r="660" fill="url(#earth)" stroke="#5fd0ff" stroke-width="2.5" stroke-opacity=".55"/>
<g clip-path="url(#pc)" fill="#1f6e4f" fill-opacity=".5">
<path d="M230 560q90-44 165-8q66 28 18 76q-78 52-165 18q-64-32-18-86z"/>
<path d="M630 520q130-32 214 22q54 36-10 74q-130 44-236 2q-44-44 32-98z"/>
<path d="M470 650q74-22 128 16q32 32-20 58q-86 26-138-12q-22-36 30-62z"/>
</g>
<g clip-path="url(#pc)"><rect x="600" y="490" width="640" height="1320" fill="#040d18" opacity=".45"/></g>
</svg>`;
  const mk = (href, key, label, sub, cls = '') => `<a class="mbtn ${cls}" href="${esc(href)}" data-key="${key}"><span class="mb-key">${key}</span><span class="mb-main"><b>${esc(label)}</b><span>${esc(sub)}</span></span><span class="mb-go">&#9656;</span></a>`;
  const items = []; let k = 1;
  if (has) { items.push(`<a class="mbtn hot" href="${p.url}" data-key="${k}"><span class="mb-key">&#9656;</span><span class="mb-main"><b>Latest sortie</b><span>#${pad(p.n)} · ${esc(p.title)}</span></span><span class="mb-go">&#9656;</span></a>`); k++; }
  items.push(mk('log.html', k++, 'Mission log', `${missions.length} debrief${missions.length === 1 ? '' : 's'} on file`));
  items.push(mk('campaigns.html', k++, 'Campaigns', `${nC} active`));
  items.push(mk('dossier.html', k++, 'Pilot dossier', cfg.hiring ? 'Open to work' : 'Service record'));
  items.push(mk(cfg.links.github, k++, 'Comms', 'GitHub · X · Instagram'));
  const pre = `<div id="boot" hidden role="dialog" aria-label="Start"><div class="scr">
<div class="logo-big">${esc(cfg.title)}</div>
<div class="lines">${['TACTICAL FIELD LOG v2.1', 'LINKING TO GITHUB PAGES RELAY ........ OK', `LOADING ${missions.length} MISSION DEBRIEF(S) ........ OK`, `PILOT: ${cfg.pilot.toUpperCase()} · ${cfg.role.toUpperCase()}`, 'ALL SYSTEMS NOMINAL'].map((l, i) => `<div style="animation-delay:${0.15 + i * 0.22}s">&gt; ${esc(l)}</div>`).join('')}</div>
<div class="go">CLICK OR PRESS ANY KEY TO ENGAGE</div></div></div>`;
  const body = `<h1 style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">${esc(cfg.title)}: ${esc(cfg.pilot)}'s daily engineering log</h1>
<section class="menu-screen">${backdrop}
<div class="menu-core"><div class="crest">${crest}</div>
<h2 class="wordmark">${esc(cfg.title)}</h2>
<p class="tagline">${esc(cfg.tagline)}</p>
<nav class="mainmenu" aria-label="Main menu">${items.join('')}</nav>
${cfg.hiring ? `<div class="hire">&#9650; Open to work · ${esc(cfg.role)} — <a href="dossier.html">read the dossier</a></div>` : ''}
<div class="menu-stats"><span><b>${missions.length}</b> missions</span><span><b>${nC}</b> campaigns</span><span><b>${streak()}</b> day streak</span><span><b>${allTags.length}</b> systems</span></div>
</div></section>
<section class="plate sec"><div class="bar"><span>Mission log · recent</span><a href="log.html">Full log &#9656;</a></div><div class="in">${logTable(latestFirst.slice(0, 8), r)}</div></section>
${Object.keys(campaigns).filter(s => campaigns[s].status !== 'complete').length ? `<div class="camps sec">${Object.keys(campaigns).filter(s => campaigns[s].status !== 'complete').map(s => campaignCard(s, r, false)).join('')}</div>` : ''}`;
  return layout({ r, body, pre, hud: false, current: 'index.html' });
}

function pageLog() {
  const body = `<div class="sec"><h1>Mission log</h1><p style="max-width:62ch">Every entry is one day of real work: what I set out to do, what broke, how I fixed it.</p>
<div class="tags" id="filters" role="toolbar" aria-label="Filter by tag"><button class="tag" data-tag="">ALL</button>${allTags.map(t => `<button class="tag" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
<section class="plate sec"><div class="bar"><span>ALL DEBRIEFS</span><span>${missions.length} ON FILE</span></div><div class="in">${logTable(latestFirst, '')}</div></section>`;
  return layout({ title: 'Mission log', r: '', body, current: 'log.html', ogUrl: `${SITE}/log.html` });
}

function pageCampaigns() {
  const body = `<div class="sec"><h1>Campaigns</h1><p style="max-width:62ch">A campaign is a run of daily missions on one topic. When it's complete it becomes a single thread on X, and the draft below is generated from the missions.</p></div>
<div class="camps sec">${Object.keys(campaigns).map(s => campaignCard(s, '', true)).join('')}</div>`;
  return layout({ title: 'Campaigns', r: '', body, current: 'campaigns.html', ogUrl: `${SITE}/campaigns.html` });
}

function pageDossier() {
  const { md } = parse(path.join(ROOT, 'content/dossier.md'));
  const L = cfg.links;
  const comms = [['Portfolio', L.portfolio], ['GitHub', L.github], ['X', L.x], ['Instagram (reels)', L.instagram], ['LinkedIn', L.linkedin], ['Résumé (PDF)', L.resume]]
    .filter(([, u]) => u).map(([n, u]) => `<a class="btn ghost" href="${esc(u)}" target="_blank" rel="noopener">${esc(n.toUpperCase())} ↗</a>`).join('');
  const body = `<div class="dossier">
<aside class="plate id"><div class="bar"><span>PILOT ID</span><span class="lamp"></span></div><div class="in">
<svg viewBox="0 0 200 200" aria-hidden="true"><rect width="200" height="200" fill="var(--plate-2)"/><path d="M100 20 172 60v80l-72 40-72-40V60z" fill="none" stroke="var(--gold)" stroke-width="4"/><path d="M68 132 100 68l32 64h-20l-12-24-12 24z" fill="var(--ink)"/></svg>
<h1 style="font-size:30px;margin:0">${esc(cfg.pilot)}</h1><div style="color:var(--ink-2)">${esc(cfg.role)}</div>
<dl><dt>BASE</dt><dd>${esc(cfg.location)}</dd><dt>MISSIONS</dt><dd>${missions.length}</dd><dt>STATUS</dt><dd>${cfg.hiring ? '<b style="color:var(--rust)">Open to work</b>' : 'Deployed'}</dd></dl>
<div class="comms">${cfg.links.email ? `<span class="btn" style="justify-content:center">${esc(cfg.links.email)}</span>` : ''}${comms}</div></div></aside>
<section class="plate"><div class="bar"><span>DOSSIER</span><span>CLEARANCE: PUBLIC</span></div><div class="in prose">${marked.parse(md)}
<h2>Recent missions</h2><ul>${latestFirst.slice(0, 5).map(p => `<li><a href="${p.url}">${esc(p.title)}</a> <span style="color:var(--ink-2)">· ${esc(fmtDate(p.date))}</span></li>`).join('')}</ul></div></section></div>`;
  return layout({ title: 'Pilot dossier', desc: `${cfg.pilot}: ${cfg.role}. ${cfg.description}`, r: '', body, current: 'dossier.html', ogUrl: `${SITE}/dossier.html` });
}

// Original voxel walker, rendered isometric at build time. Serves as the static
// fallback; mech3d.js upgrades it to a rotating 3D render where WebGL is available.
function voxelMech() {
  const U = 15, cx = Math.cos(Math.PI / 6), sy = Math.sin(Math.PI / 6);
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = i => Math.max(0, Math.min(255, Math.round(((n >> i) & 255) * f))); return '#' + ((1 << 24) + (c(16) << 16) + (c(8) << 8) + c(0)).toString(16).slice(1); };
  const hull = '#2f6aa0', dark = '#1d3c5e', foot = '#13293f', pod = '#3a79a8', glow = '#64d6ff', warn = '#ff5a3c';
  const V = [];
  V.push([-1, 0, 0, foot], [-1, 0, 1, foot], [1, 0, 0, foot], [1, 0, 1, foot]);
  for (let y = 1; y <= 2; y++) { V.push([-1, y, 0, dark], [1, y, 0, dark]); }
  for (let x = -1; x <= 1; x++) for (let z = 0; z <= 1; z++) { V.push([x, 3, z, hull], [x, 4, z, hull]); }
  V.push([0, 4, 2, glow], [0, 5, 0, dark], [0, 6, 0, warn]);
  V.push([-2, 4, 0, pod], [2, 4, 0, pod], [-2, 4, 1, dark], [2, 4, 1, dark], [-2, 4, 2, dark], [2, 4, 2, dark]);
  const proj = (x, y, z) => [(x - z) * U * cx, (x + z) * U * sy - y * U];
  V.sort((a, b) => (a[0] + a[2] + a[1]) - (b[0] + b[2] + b[1]));
  let faces = '', minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  const poly = (arr, fill) => { faces += `<polygon points="${arr.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ')}" fill="${fill}"/>`; for (const q of arr) { minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]); } };
  for (const [x, y, z, c] of V) {
    const p = (dx, dy, dz) => proj(x + dx, y + dy, z + dz);
    const A = p(0, 1, 0), B = p(1, 1, 0), C = p(1, 1, 1), D = p(0, 1, 1), Bb = p(1, 0, 0), Cb = p(1, 0, 1), Db = p(0, 0, 1);
    poly([C, D, Db, Cb], shade(c, 0.62));   // front (z+)
    poly([B, C, Cb, Bb], shade(c, 0.82));   // right (x+)
    poly([A, B, C, D], shade(c, 1.18));      // top
  }
  const pad = 8, w = (maxX - minX) + pad * 2, h = (maxY - minY) + pad * 2;
  return `<svg class="voxel" viewBox="${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" role="img" aria-label="Voxel walker unit">${faces}</svg>`;
}
const VOXEL_SVG = voxelMech();

function pageMission(p, i) {
  const r = '../'; const prev = missions[i - 1], next = missions[i + 1]; const c = campaigns[p.campaign];
  const ld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, datePublished: p.date, author: { '@type': 'Person', name: cfg.pilot }, url: p.abs, keywords: p.tags.join(', ') };
  const index = Object.keys(campaigns).map(k => { const ms = missions.filter(m => m.campaign === k); return ms.length ? `<h3>${esc(campaigns[k].title.toUpperCase())}</h3><ul>${ms.map(m => `<li><a href="${r}${m.url}"${m === p ? ' aria-current="page"' : ''}>#${pad(m.n)} ${esc(m.title)}</a></li>`).join('')}</ul>` : ''; }).join('');
  // hoist a leading tactical map out of the prose into the left briefing column
  let prose = p.html, mapHtml = '';
  const mm = prose.match(/^\s*<figure class="briefmap">[\s\S]*?<\/figure>/);
  if (mm) { mapHtml = mm[0]; prose = prose.slice(mm[0].length); }
  const left = `${mapHtml}
<div class="unitbay"><div id="mech3d" class="mech3d">${VOXEL_SVG}</div><div class="cap">Unit SW-07 · voxel render</div></div>
<aside class="plate idx"><div class="bar"><span>Archive index</span></div><div class="in">${index}</div></aside>`;
  const body = `<article class="debrief">
<header class="plate"><div class="bar"><span>Mission debrief · #${pad(p.n)}</span><span>${esc(fmtDate(p.date))}</span></div>
<div class="head"><div class="kicker">${c ? `<a href="${r}campaigns.html#${esc(p.campaign)}" style="color:inherit">${esc(c.title.toUpperCase())}</a> · ` : ''}${p.mins} MIN READ</div>
<h1>${esc(p.title)}</h1><p style="font-size:18px;color:var(--ink-2);margin:0 0 12px">${esc(p.summary || '')}</p>${tagList(p.tags)}
<div class="actions"><button class="btn" data-copy="permalink">COPY LINK</button><a class="btn ghost" href="${shareIntent(p)}" target="_blank" rel="noopener">SHARE ON X ↗</a>${p.reel ? `<a class="btn ghost" href="${esc(p.reel)}" target="_blank" rel="noopener">WATCH REEL ↗</a>` : ''}${p.x ? `<a class="btn ghost" href="${esc(p.x)}" target="_blank" rel="noopener">JOIN DISCUSSION ↗</a>` : ''}<input id="permalink" type="text" readonly value="${esc(p.abs)}" aria-hidden="true" tabindex="-1" style="position:absolute;left:-9999px;width:1px;opacity:0"></div></div></header>
<div class="brief">
<div class="brief-left">${left}</div>
<div class="brief-right"><section class="plate"><div class="in prose">${prose}</div></section>
<nav class="pager" aria-label="More missions">${prev ? `<a class="plate" href="${r}${prev.url}"><small>◂ PREVIOUS MISSION</small><b>${esc(prev.title)}</b></a>` : '<span></span>'}
${next ? `<a class="plate" href="${r}${next.url}" style="text-align:right"><small>NEXT MISSION ▸</small><b>${esc(next.title)}</b></a>` : `<a class="plate" href="${r}log.html" style="text-align:right"><small>RETURN TO</small><b>Mission log</b></a>`}</nav>
</div></div>
</article>`;
  return layout({ title: p.title, desc: p.summary, r, body, screen: 'brief', ogUrl: p.abs, extraHead: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script><script defer src="${r}assets/mech3d.js"></script>` });
}

function rss() {
  const items = latestFirst.slice(0, 30).map(p => `<item><title>${esc(p.title)}</title><link>${p.abs}</link><guid>${p.abs}</guid><pubDate>${new Date(p.date + 'T12:00:00+05:30').toUTCString()}</pubDate><description>${esc(p.summary || '')}</description></item>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(cfg.title)}</title><link>${SITE}/</link><description>${esc(cfg.description)}</description>${items}</channel></rss>`;
}

// ---- write ----
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'missions'), { recursive: true });
fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });
const w = (f, s) => fs.writeFileSync(path.join(OUT, f), s);
w('index.html', pageIndex()); w('log.html', pageLog()); w('campaigns.html', pageCampaigns()); w('dossier.html', pageDossier());
missions.forEach((p, i) => w(p.url, pageMission(p, i)));
w('rss.xml', rss());
w('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', 'log.html', 'campaigns.html', 'dossier.html', ...missions.map(p => p.url)].map(u => `<url><loc>${SITE}/${u}</loc></url>`).join('')}</urlset>`);
w('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
w('404.html', layout({ title: 'Signal lost', r: `${new URL(SITE).pathname.replace(/\/?$/, '/')}`, body: `<div class="sec"><h1>Signal lost</h1><p>No mission at these coordinates. <a href="${SITE}/">Return to console</a>.</p></div>` }));
w('.nojekyll', '');
console.log(`SORTIE built: ${missions.length} missions, ${Object.keys(campaigns).length} campaigns -> dist/`);
