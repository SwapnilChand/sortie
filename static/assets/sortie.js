{
  // ---- prefs (per-viewer convenience only) ----
  const store = {
    get(k, d) { try { const v = localStorage.getItem('sortie:' + k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('sortie:' + k, v); } catch (e) {} },
    sget(k) { try { return sessionStorage.getItem('sortie:' + k); } catch (e) { return '1'; } },
    sset(k, v) { try { sessionStorage.setItem('sortie:' + k, v); } catch (e) {} }
  };
  const body = document.body;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sfxOn = store.get('sfx', '1') === '1';
  if (store.get('plain', '0') === '1') body.classList.add('plain');

  // ---- original synthesized SFX (WebAudio, no samples) ----
  let ac = null, master = null;
  function audio() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = 0.18; master.connect(ac.destination);
      } catch (e) { return null; }
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  function tone(f, t0, dur, type, vol, f2) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f, a.currentTime + t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, a.currentTime + t0 + dur);
    g.gain.setValueAtTime(0.0001, a.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.5, a.currentTime + t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
    o.connect(g); g.connect(master); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.02);
  }
  function noise(t0, dur, vol, hp) {
    const a = audio(); if (!a) return;
    const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    f.type = 'bandpass'; f.frequency.value = hp || 900; g.gain.value = vol || 0.4;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(master); s.start(a.currentTime + t0);
  }
  const SFX = {
    hover() { tone(1650, 0, 0.03, 'square', 0.12); },
    click() { noise(0, 0.07, 0.5, 700); tone(420, 0, 0.09, 'square', 0.35, 180); },
    confirm() { tone(660, 0, 0.07, 'square', 0.3); tone(990, 0.08, 0.1, 'square', 0.3); },
    key() { tone(2200 + Math.random() * 400, 0, 0.012, 'square', 0.06); },
    boot() {
      tone(55, 0, 1.4, 'sawtooth', 0.35, 110);
      [0, 1, 2, 3].forEach(i => tone(440 + i * 220, 0.35 + i * 0.16, 0.07, 'square', 0.25));
      noise(1.1, 0.3, 0.3, 300);
    }
  };
  const play = n => { if (sfxOn && !body.classList.contains('plain')) SFX[n] && SFX[n](); };

  // ---- toggles ----
  const tSfx = document.getElementById('t-sfx'), tPlain = document.getElementById('t-plain');
  function syncToggles() {
    if (tSfx) tSfx.setAttribute('aria-pressed', String(sfxOn));
    if (tPlain) tPlain.setAttribute('aria-pressed', String(body.classList.contains('plain')));
  }
  syncToggles();
  tSfx && tSfx.addEventListener('click', () => { sfxOn = !sfxOn; store.set('sfx', sfxOn ? '1' : '0'); syncToggles(); play('confirm'); });
  tPlain && tPlain.addEventListener('click', () => { body.classList.toggle('plain'); store.set('plain', body.classList.contains('plain') ? '1' : '0'); syncToggles(); });

  // ---- hover / click sounds ----
  let lastHover = null;
  document.addEventListener('pointerover', e => {
    const el = e.target.closest('a,button'); if (!el || el === lastHover) return; lastHover = el; play('hover');
  });
  document.addEventListener('pointerout', e => { if (!e.relatedTarget || !lastHover || !lastHover.contains(e.relatedTarget)) lastHover = null; });
  document.addEventListener('click', e => {
    const a = e.target.closest('a,button'); if (!a || a.id === 't-sfx') return;
    play('click');
    // let the click sound land before same-site navigation
    if (a.tagName === 'A' && sfxOn && !body.classList.contains('plain') && a.target !== '_blank' && a.href && a.origin === location.origin && !a.hash && !e.metaKey && !e.ctrlKey) {
      e.preventDefault(); setTimeout(() => { location.href = a.href; }, 110);
    }
  });

  // ---- clock (viewer local) ----
  const clock = document.getElementById('clock');
  if (clock) { const t = () => { clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }); }; t(); setInterval(t, 1000); }

  // ---- typewriter ----
  function typeOut(el) {
    const full = el.dataset.text || el.textContent; el.textContent = '';
    const caret = document.createElement('span'); caret.className = 'caret';
    if (reduced || body.classList.contains('plain')) { el.textContent = full; return; }
    let i = 0; el.appendChild(caret);
    const step = () => {
      if (i >= full.length) return;
      const n = Math.min(full.length, i + 2); el.insertBefore(document.createTextNode(full.slice(i, n)), caret); i = n;
      if (i % 6 === 0) play('key'); setTimeout(step, 18);
    };
    step();
  }

  // ---- boot sequence (index only, once per session) ----
  const boot = document.getElementById('boot');
  const startConsole = () => document.querySelectorAll('[data-type]').forEach(typeOut);
  if (boot && !store.sget('booted') && !body.classList.contains('plain')) {
    boot.hidden = false;
    const engage = () => {
      if (boot.dataset.done) return; boot.dataset.done = '1'; store.sset('booted', '1');
      play('boot'); boot.style.transition = 'opacity .5s'; boot.style.opacity = '0';
      setTimeout(() => { boot.remove(); startConsole(); }, reduced ? 0 : 500);
    };
    boot.addEventListener('click', engage);
    addEventListener('keydown', engage, { once: true });
  } else { boot && boot.remove(); startConsole(); }

  // ---- keyboard shortcuts ----
  addEventListener('keydown', e => {
    if (e.target.closest('input,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const m = document.querySelector('[data-key="' + k + '"]');
    if (m) { play('click'); setTimeout(() => { location.href = m.href; }, 110); }
    if (k === 'm' && tSfx) tSfx.click();
    if (k === 'p' && tPlain) tPlain.click();
  });

  // ---- copy buttons ----
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => {
    const src = document.getElementById(b.dataset.copy);
    const text = src ? src.value || src.textContent : '';
    const done = ok => { const o = b.textContent; b.textContent = ok ? 'COPIED' : 'SELECT + COPY'; setTimeout(() => { b.textContent = o; }, 1400); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => { play('confirm'); done(true); }, () => { src && src.select && src.select(); done(false); });
    else { src && src.select && src.select(); done(false); }
  }));

  // ---- tag filter on the log ----
  const filt = document.getElementById('filters');
  if (filt) {
    let active = location.hash ? decodeURIComponent(location.hash.slice(1)) : '';
    const apply = () => {
      filt.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tag === active || (!active && b.dataset.tag === ''))));
      document.querySelectorAll('tr[data-tags]').forEach(r => { r.hidden = !!active && !r.dataset.tags.split(' ').includes(active); });
    };
    filt.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; active = b.dataset.tag;
      try { history.replaceState(null, '', active ? '#' + active : location.pathname); } catch (er) {}
      apply();
    });
    apply();
  }
}
