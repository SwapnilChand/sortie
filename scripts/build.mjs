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
const xIntent = p => `https://x.com/intent/post?text=${encodeURIComponent(`Mission ${pad(p.n)}: ${p.title}`)}&url=${encodeURIComponent(p.abs)}`;

function layout({ title, desc, r, body, current, ogUrl, extraHead = '', pre = '' }) {
  const full = title ? `${title} · ${cfg.title}` : `${cfg.title} · ${cfg.pilot}'s field log`;
  const nav = [['index.html', 'CONSOLE'], ['log.html', 'MISSION LOG'], ['campaigns.html', 'CAMPAIGNS'], ['dossier.html', 'DOSSIER']]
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
</head><body>
${pre}
<header class="top"><div class="wrap">
<a class="logo" href="${r}index.html">${logoSvg}<span>${esc(cfg.title)}<small>field log of ${esc(cfg.pilot)}</small></span></a>
<nav class="nav" aria-label="Main">${nav}</nav>
<div class="sys"><span id="clock" aria-label="Local time"></span>
<button class="tog" id="t-mus" aria-pressed="true" title="Ambient music">MUSIC</button>
<button class="tog" id="t-sfx" aria-pressed="true" title="Sound effects (M)">SFX</button>
<button class="tog" id="t-plain" aria-pressed="false" title="Plain reading mode (P)">PLAIN</button></div>
</div></header>
<main class="wrap">${body}</main>
<div class="ticker" aria-hidden="true"><div>${ticker}${ticker}</div></div>
<footer><div class="wrap"><span>© ${new Date().getFullYear()} ${esc(cfg.pilot)} · built from plain Markdown, deployed on GitHub Pages</span>
<span><a href="${r}rss.xml">RSS</a> · keys: number keys jump · M sound · P plain</span></div></footer>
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
    .map(([x,y]) => `<circle cx="${x}" cy="${y}" r="${(x + y) % 4 ? 1 : 1.7}" fill="#ffd9b8" opacity="${0.25 + ((x + y) % 5) / 12}"/>`).join('');
  const backdrop = `<svg class="backdrop" viewBox="0 0 1200 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><radialGradient id="sky" cx="50%" cy="0%" r="95%"><stop offset="0" stop-color="#1c0f08"/><stop offset="55%" stop-color="#0a0809"/><stop offset="100%" stop-color="#060507"/></radialGradient>
<linearGradient id="atm" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff8c42" stop-opacity=".85"/><stop offset="100%" stop-color="#ff6a1f" stop-opacity="0"/></linearGradient>
<radialGradient id="pl" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#16191d"/><stop offset="100%" stop-color="#080a0c"/></radialGradient></defs>
<rect width="1200" height="620" fill="url(#sky)"/>${stars}
<ellipse cx="600" cy="1060" rx="780" ry="540" fill="url(#atm)" opacity=".55"/>
<circle cx="600" cy="1120" r="640" fill="url(#pl)" stroke="#ff8c42" stroke-width="3" stroke-opacity=".75"/>
<path d="M0 455 Q600 405 1200 455" fill="none" stroke="#ff6a1f" stroke-opacity=".22" stroke-width="1.5"/></svg>`;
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
  return layout({ r, body, pre, current: 'index.html' });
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

function pageMission(p, i) {
  const r = '../'; const prev = missions[i - 1], next = missions[i + 1]; const c = campaigns[p.campaign];
  const ld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, datePublished: p.date, author: { '@type': 'Person', name: cfg.pilot }, url: p.abs, keywords: p.tags.join(', ') };
  const index = Object.keys(campaigns).map(k => { const ms = missions.filter(m => m.campaign === k); return ms.length ? `<h3>${esc(campaigns[k].title.toUpperCase())}</h3><ul>${ms.map(m => `<li><a href="${r}${m.url}"${m === p ? ' aria-current="page"' : ''}>#${pad(m.n)} ${esc(m.title)}</a></li>`).join('')}</ul>` : ''; }).join('');
  const body = `<div class="codex"><aside class="plate idx"><div class="bar"><span>ARCHIVE INDEX</span></div><div class="in">${index}</div></aside><article class="debrief">
<header class="plate"><div class="bar"><span>MISSION DEBRIEF · #${pad(p.n)}</span><span>${esc(fmtDate(p.date))}</span></div>
<div class="head"><div class="kicker">${c ? `<a href="${r}campaigns.html#${esc(p.campaign)}" style="color:inherit">${esc(c.title.toUpperCase())}</a> · ` : ''}${p.mins} MIN READ</div>
<h1>${esc(p.title)}</h1><p style="font-size:18px;color:var(--ink-2);margin:0 0 12px">${esc(p.summary || '')}</p>${tagList(p.tags)}
<div class="actions"><a class="btn" href="${xIntent(p)}" target="_blank" rel="noopener">POST TO X ↗</a>${p.reel ? `<a class="btn ghost" href="${esc(p.reel)}" target="_blank" rel="noopener">WATCH REEL ↗</a>` : ''}${p.x ? `<a class="btn ghost" href="${esc(p.x)}" target="_blank" rel="noopener">DISCUSS ON X ↗</a>` : ''}</div></div></header>
<section class="plate sec"><div class="in prose">${p.html}</div></section>
<nav class="pager" aria-label="More missions">${prev ? `<a class="plate" href="${r}${prev.url}"><small>◂ PREVIOUS MISSION</small><b>${esc(prev.title)}</b></a>` : '<span></span>'}
${next ? `<a class="plate" href="${r}${next.url}" style="text-align:right"><small>NEXT MISSION ▸</small><b>${esc(next.title)}</b></a>` : `<a class="plate" href="${r}log.html" style="text-align:right"><small>RETURN TO</small><b>Mission log</b></a>`}</nav>
</article></div>`;
  return layout({ title: p.title, desc: p.summary, r, body, ogUrl: p.abs, extraHead: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` });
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
