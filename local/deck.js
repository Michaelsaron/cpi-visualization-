// Presentation layer for the local dashboard: a sidebar of topics, one visual per screen,
// entrance animations, an auto-playing show, fullscreen, and keyboard / presenter-clicker control.
(function () {
  const S = (window.CPI = window.CPI || {});
  const root = document.querySelector('.cpi');
  const deck = document.getElementById('deck');
  if (!root || !deck) return;
  const motion = () => window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
  const $ = (id) => document.getElementById(id);

  const ICON = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    trend: '<path d="M3 17l5-5 4 3 8-8"/><path d="M15 7h5v5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    bars: '<path d="M4 6h11M4 12h16M4 18h7"/>',
    pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.6-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.9-2.8 2.1s1.1 1.8 2.8 2.1 2.9.9 2.9 2.2-1.3 2.1-2.9 2.1c-1.3 0-2.4-.6-3-1.5M12 6v1.8M12 16.2V18"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  };
  const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;

  const monthsOf = (id) => { const d = dash.data(id); return d.status === 'ok' ? new Set(d.data.map((r) => r.month)).size : 30; };
  const PLAY_MS = 1500;      // one month per 1.5 s in the show, slow enough to read
  const SHOW_MONTHS = 15;    // the show plays the last 15 months of the basket and regions
  const SLIDES = [
    { id: 'overview', title: 'Overview', sub: 'Latest inflation figures', icon: 'home', dur: () => 14000 },
    { id: 'explorer', title: 'Inflation trend', sub: 'General, food & non-food', icon: 'trend', dur: () => 28000 },
    { id: 'calendar', title: 'Heat calendar', sub: 'Every month at a glance', icon: 'grid', dur: () => 24000 },
    { id: 'basket', title: 'What drives prices', sub: 'Basket items, month by month', icon: 'bars', dur: () => 2500 + Math.min(SHOW_MONTHS, monthsOf('contrib') - 1) * PLAY_MS + 4000 },
    { id: 'regions', title: 'Regions', sub: 'Inflation across Ethiopia', icon: 'pin', dur: () => 2500 + Math.min(SHOW_MONTHS, monthsOf('regional_yoy') - 1) * PLAY_MS + 4000 },
    { id: 'groups', title: 'Spending groups', sub: 'Housing, transport, health…', icon: 'layers', dur: () => 40000 },
    { id: 'purchasing', title: 'Value of the Birr', sub: 'Purchasing power calculator', icon: 'coin', dur: () => 17000 },
    { id: 'data', title: 'Monthly data', sub: 'Full national table', icon: 'table', dur: () => 7000, inShow: false },
    { id: 'about', title: 'About the data', sub: 'Definitions, method, sources', icon: 'info', dur: () => 7000, inShow: false },
  ];

  // ---------- turn the long page into slides ----------
  const head = $('overview'), kpis = $('kpis');
  const ov = document.createElement('section');
  ov.className = 'cpi-card cpi-section deck-home';
  head.id = 'overview-head';
  root.insertBefore(ov, head);
  ov.append(head, kpis);
  ov.id = 'overview';
  const notes = $('notes');
  const about = document.createElement('section');
  about.className = 'cpi-card cpi-section deck-about';
  about.id = 'about';
  const h = document.createElement('h2');
  h.textContent = 'About the data';
  root.appendChild(about);
  about.append(h, notes);
  notes.open = true;

  const nav = $('deck-nav');
  SLIDES.forEach((s, i) => {
    s.el = $(s.id);
    s.el.classList.add('deck-slide');
    s.el.setAttribute('aria-roledescription', 'slide');
    [...s.el.children].forEach((c, k) => c.style.setProperty('--i', k));
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'deck-nav-item';
    b.dataset.slide = s.id;
    b.title = `${s.title} (${i + 1})`;
    b.innerHTML = `<span class="deck-num">${String(i + 1).padStart(2, '0')}</span>${svg(ICON[s.icon])}<span class="t"><b></b><small></small></span>`;
    b.querySelector('b').textContent = s.title;
    b.querySelector('small').textContent = s.sub;
    b.addEventListener('click', () => go(s.id));
    nav.appendChild(b);
    s.btn = b;
  });

  // ---------- moving between slides ----------
  let cur = null, ready = false, sweepTimer = null;
  let timers = [], restore = [];
  const later = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
  const show = { on: false, timer: null };

  function go(id) {
    const s = SLIDES.find((x) => x.id === id);
    if (!s) return;
    if (cur && cur !== s) leave(cur);
    SLIDES.forEach((x) => {
      const on = x === s;
      x.el.classList.toggle('is-active', on);
      x.el.setAttribute('aria-hidden', on ? 'false' : 'true');
      x.el.inert = !on;
      x.btn.setAttribute('aria-current', on ? 'true' : 'false');
    });
    cur = s;
    s.btn.scrollIntoView({ block: 'nearest' });
    $('deck-count').textContent = `${String(SLIDES.indexOf(s) + 1).padStart(2, '0')} / ${String(SLIDES.length).padStart(2, '0')}`;
    history.replaceState(null, '', '#' + s.id);
    if (ready) perform(s);
    if (show.on) schedule(s);
  }
  const step = (d) => { const i = SLIDES.indexOf(cur); go(SLIDES[(i + d + SLIDES.length) % SLIDES.length].id); };

  function leave(s) {
    s.el.querySelectorAll('[data-play][aria-pressed="true"]').forEach((b) => b.click());
    clearInterval(sweepTimer);
    timers.forEach(clearTimeout);
    timers = [];
    restore.splice(0).forEach((f) => f());
  }

  // Redraw the slide's visuals with their entrance animations.
  function perform(s) {
    const rev = motion() ? (show.on ? 7500 : 6000) : 0;
    if (show.on && s.id === 'basket') S.basketIdx = Math.max(0, monthsOf('contrib') - 1 - SHOW_MONTHS);
    if (show.on && s.id === 'regions') S.regionIdx = Math.max(0, monthsOf('regional_yoy') - 1 - SHOW_MONTHS);
    S.anim = { explorer: rev, groups: rev, heat: true, 'region-grid': true };
    s.el.querySelectorAll('[data-draw="basket"], [data-draw="region-bars"]').forEach((e) => e.replaceChildren());
    const names = [...new Set([...s.el.querySelectorAll('[data-draw]')].map((e) => e.dataset.draw))];
    names.forEach((n) => dash.draw(n));
    S.anim = {};
    const after = AFTER[s.id];
    if (after) after(s.el);
  }

  function countUp(el, ms) {
    const txt = el.textContent.trim();
    const v = parseFloat(txt.replace(/,/g, ''));
    if (isNaN(v) || !motion()) return;
    const dec = (txt.split('.')[1] || '').length;
    const t0 = performance.now();
    cancelAnimationFrame(el._cu);
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      el.textContent = (v * (1 - Math.pow(1 - k, 3))).toFixed(dec);
      if (k < 1) el._cu = requestAnimationFrame(tick);
    };
    el._cu = requestAnimationFrame(tick);
  }
  function drawPaths(scope, sel, ms) {
    if (!motion()) return;
    scope.querySelectorAll(sel).forEach((p) => {
      const L = p.getTotalLength();
      p.style.transition = 'none';
      p.style.strokeDasharray = `${L} ${L}`;
      p.style.strokeDashoffset = L;
      p.getBoundingClientRect();
      p.style.transition = `stroke-dashoffset ${ms}ms cubic-bezier(.3,.7,.3,1)`;
      p.style.strokeDashoffset = 0;
    });
  }
  function playMonths(el, which) {
    later(2500, () => {
      const b = el.querySelector(`[data-play="${which}"]`);
      if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
    });
  }
  // Switch a segmented control (lines then morph up and down to the new values); put it back when the slide is left.
  function press(el, group, val) {
    const b = el.querySelector(`.cpi-seg[data-group="${group}"] button[data-val="${val}"]`);
    if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
  }
  function cycle(el, group, steps, home) {
    steps.forEach(([ms, val]) => later(ms, () => press(el, group, val)));
    restore.push(() => press(el, group, home));
  }
  // Walk a spotlight through the hottest month of each year, showing its tooltip.
  function heatSpot(el, every) {
    const chart = el.querySelector('[data-draw="heat"]');
    if (!chart || !motion()) return;
    const best = new Map();
    chart.querySelectorAll('g.cpi-cell').forEach((g) => {
      const r = g.__data__, v = r && r[S.heat];
      if (v == null) return;
      const yv = r.date.getUTCFullYear(), b = best.get(yv);
      if (!b || v > b.__data__[S.heat]) best.set(yv, g);
    });
    const seq = [...best.values()];
    const fire = (g, type) => {
      if (!g.isConnected) return;
      const hit = g.querySelector('rect:last-of-type'), bb = hit.getBoundingClientRect();
      hit.dispatchEvent(new PointerEvent(type, { clientX: bb.x + bb.width / 2, clientY: bb.y + bb.height / 2 }));
      g.classList.toggle('is-spot', type === 'pointerenter');
    };
    let stopped = false;
    chart.addEventListener('pointermove', () => { stopped = true; }, { once: true });
    seq.forEach((g, i) => later(i * every, () => {
      if (stopped) return;
      if (i) fire(seq[i - 1], 'pointerleave');
      fire(g, 'pointerenter');
    }));
    later(seq.length * every, () => { if (!stopped && seq.length) fire(seq[seq.length - 1], 'pointerleave'); });
    restore.push(() => seq.forEach((g) => g.classList.remove('is-spot')));
  }
  function sweepBirr(ms) {
    const L = dash.data('price_level');
    if (L.status !== 'ok' || L.data.length < 3 || !motion()) return;
    const rows = L.data;
    let i = Math.max(0, rows.findIndex((r) => r.month === S.ppFrom)) + 1;
    const n = rows.length;
    const every = Math.max(25, ms / (n - i));
    clearInterval(sweepTimer);
    sweepTimer = setInterval(() => {
      S.ppTo = rows[i].month;
      ['pp-to', 'pp-result', 'pp-note', 'pp-chart'].forEach((d) => dash.draw(d));
      i += 1;
      if (i >= n) clearInterval(sweepTimer);
    }, every);
  }
  const AFTER = {
    overview(el) {
      el.querySelectorAll('[data-draw="kpi-latest"], .cpi-lede b[data-draw]').forEach((e) => countUp(e, 2800));
      drawPaths(el, '.cpi-spark path.cpi-line', 3200);
    },
    explorer(el) { if (show.on) cycle(el, 'measure', [[12500, 'mma'], [21000, 'yoy']], 'yoy'); },
    calendar(el) { later(5800, () => heatSpot(el, 2000)); },
    groups(el) { if (show.on) { playMonths(el, 'group'); cycle(el, 'groupMode', [[24000, 'index'], [32000, 'simple']], 'yoy'); } },
    basket(el) { if (show.on) playMonths(el, 'basket'); },
    regions(el) { if (show.on) playMonths(el, 'region'); },
    purchasing() { sweepBirr(show.on ? 12000 : 8000); },
    data(el) {
      el.querySelectorAll('tbody tr').forEach((tr, i) => {
        if (i > 28) return;
        tr.style.animationDelay = i * 70 + 'ms';
        tr.classList.add('deck-in');
      });
    },
  };

  // ---------- the auto-playing show ----------
  const bar = $('deck-bar');
  function schedule(s) {
    clearTimeout(show.timer);
    const ms = s.dur();
    bar.style.transition = 'none';
    bar.style.width = '0%';
    bar.getBoundingClientRect();
    bar.style.transition = `width ${ms}ms linear`;
    bar.style.width = '100%';
    show.timer = setTimeout(() => {
      const loop = SLIDES.filter((x) => x.inShow !== false);
      go(loop[(loop.indexOf(cur) + 1) % loop.length].id);
    }, ms);
  }
  const showBtn = $('deck-show');
  function setShow(on) {
    show.on = on;
    deck.classList.toggle('is-showing', on);
    showBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    showBtn.querySelector('.tx').textContent = on ? 'Pause show' : 'Play show';
    S.playMs = on ? PLAY_MS : 1400;
    if (on) {
      if (cur.inShow === false) go(SLIDES[0].id);
      else { leave(cur); if (ready) perform(cur); schedule(cur); }
    } else {
      clearTimeout(show.timer);
      bar.style.transition = 'none';
      bar.style.width = '0%';
    }
  }
  showBtn.addEventListener('click', () => setShow(!show.on));
  S.playMs = 1400;

  // If a chart was drawn before its slide had its final size (seen in Safari), redraw it at the right size.
  if (window.ResizeObserver) {
    const pending = new Set();
    let t;
    const ro = new ResizeObserver((entries) => {
      entries.forEach((e) => {
        const el = e.target, svgEl = el.querySelector(':scope > svg');
        if (!ready || !svgEl) return;
        const want = Math.round(el.clientHeight), have = Math.round(Number(svgEl.getAttribute('height')));
        const wantW = Math.round(el.clientWidth), haveW = Math.round(Number(svgEl.getAttribute('width')));
        if ((want > 220 && Math.abs(want - have) > 6) || Math.abs(wantW - haveW) > 6) pending.add(el.dataset.draw);
      });
      clearTimeout(t);
      t = setTimeout(() => { pending.forEach((n) => dash.draw(n)); pending.clear(); }, 150);
    });
    document.querySelectorAll('.deck-slide .cpi-chart[data-draw], .deck-slide .cpi-spark[data-draw]').forEach((el) => ro.observe(el));
  }

  // ---------- fullscreen, sidebar, keys ----------
  const fullBtn = $('deck-full');
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  };
  fullBtn.addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', () => {
    fullBtn.querySelector('.tx').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  });
  const menuBtn = $('deck-menu');
  const setSide = (open) => {
    deck.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    if (open) (nav.querySelector('[aria-current="true"]') || $('deck-close')).focus({ preventScroll: true });
    else if (document.activeElement && deck.querySelector('.deck-side').contains(document.activeElement)) menuBtn.focus({ preventScroll: true });
  };
  const toggleSide = () => setSide(!deck.classList.contains('is-open'));
  menuBtn.addEventListener('click', () => setSide(true));
  $('deck-close').addEventListener('click', () => setSide(false));
  $('deck-scrim').addEventListener('click', () => setSide(false));
  nav.addEventListener('click', (ev) => { if (ev.target.closest('.deck-nav-item')) setSide(false); });
  showBtn.addEventListener('click', () => { if (show.on) setSide(false); });
  $('deck-prev').addEventListener('click', () => step(-1));
  $('deck-next').addEventListener('click', () => step(1));

  document.addEventListener('keydown', (ev) => {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const t = ev.target;
    if (t.closest && t.closest('input, select, textarea, [contenteditable]')) return;
    const k = ev.key;
    if (k === 'Escape' && deck.classList.contains('is-open')) setSide(false);
    else if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown') step(1);
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') step(-1);
    else if (k === 'Home') go(SLIDES[0].id);
    else if (k === 'End') go(SLIDES[SLIDES.length - 1].id);
    else if (k === ' ' && !(t.closest && t.closest('button'))) setShow(!show.on);
    else if (k === 'f' || k === 'F') toggleFull();
    else if (k === 's' || k === 'S') toggleSide();
    else if (/^[1-9]$/.test(k) && SLIDES[Number(k) - 1]) go(SLIDES[Number(k) - 1].id);
    else return;
    ev.preventDefault();
  });

  // hide the pointer when it rests during a show
  let idle;
  document.addEventListener('pointermove', () => {
    deck.classList.remove('is-idle');
    clearTimeout(idle);
    idle = setTimeout(() => { if (show.on) deck.classList.add('is-idle'); }, 2500);
  });

  // ---------- headline ticker ----------
  function ticker() {
    const hd = dash.data('headline'), pk = dash.data('peaks');
    if (hd.status !== 'ok' || !hd.data.length) return;
    const get = (m) => hd.data.find((r) => r.measure === m) || {};
    const f = (v) => (v == null ? '—' : d3.format('.1f')(v) + '%');
    const month = window.CPIC.fmtMonth(window.CPIC.P(hd.data[0].month));
    const g = get('yoy_general');
    const live = document.querySelector('.deck-live');
    if (live) live.textContent = `LATEST · ${month.toUpperCase()}`;
    const peak = pk.status === 'ok' ? pk.data.find((r) => r.measure === 'yoy_general') : null;
    const items = [
      ['Headline inflation', f(g.latest)],
      ['A year earlier', f(g.year_ago)],
      ['Food inflation', f(get('yoy_food').latest)],
      ['Non-food inflation', f(get('yoy_nonfood').latest)],
      ['Monthly change', f(get('mom_general').latest)],
      ['12-month average', f(get('mma_general').latest)],
      ['Peak since 2018', peak ? `${f(peak.value)} in ${window.CPIC.fmtMonth(window.CPIC.P(peak.month))}` : '—'],
      ['Source', 'Ethiopian Statistics Service (ESS)'],
    ];
    const track = $('deck-ticker');
    track.replaceChildren();
    for (let rep = 0; rep < 2; rep++) items.forEach(([a, b]) => {
      const sp = document.createElement('span');
      const bb = document.createElement('b');
      bb.textContent = b;
      sp.append(document.createTextNode(a + ' '), bb);
      track.appendChild(sp);
    });
  }

  dash.onData(() => {
    if (ready || dash.data('national').status !== 'ok') return;
    ready = true;
    ticker();
    perform(cur);
  });

  const start = (location.hash || '').slice(1);
  go(SLIDES.some((s) => s.id === start) ? start : SLIDES[0].id);
  requestAnimationFrame(() => requestAnimationFrame(() => deck.classList.add('is-ready')));
})();
