(function () {
  const C = window.CPIC;
  const S = (window.CPI = window.CPI || {
    measure: 'yoy', series: { general: true, food: true, nonfood: true }, range: 'all', domain: null, events: true,
    heat: 'yoy_general', basketMetric: 'yoy', basketIdx: null, regionMetric: 'general', regionIdx: null,
    groupMode: 'yoy', picks: ['Housing, Water, Electricity & Fuels', 'Transport', 'Health'], pickSlot: {},
    amount: 1000, ppFrom: null, ppTo: null, animated: {}, timers: {}, geom: null,
  });
  const color = (i) => dash.colors[i % dash.colors.length];
  const SERIES = [
    { id: 'general', label: 'General', c: 0 },
    { id: 'food', label: 'Food', c: 1 },
    { id: 'nonfood', label: 'Non-food', c: 2 },
  ];
  const MEASURE_LABEL = { yoy: 'year-on-year inflation', mom: 'month-on-month change', mma: '12-month moving-average inflation' };
  // Context events: general background, not ESS data.
  const EVENTS = [
    { date: C.P('2020-03-01'), label: 'COVID-19' },
    { date: C.P('2020-11-01'), label: 'Northern conflict' },
    { date: C.P('2022-02-01'), label: 'Ukraine war' },
    { date: C.P('2024-07-01'), label: 'Birr floated' },
    { date: C.P('2025-10-01'), label: '200 markets' },
  ];
  const f1 = d3.format('.1f');
  const fmtPct = (v) => (v == null ? '—' : f1(v) + '%');
  const KEYS = ['yoy_general', 'yoy_food', 'yoy_nonfood', 'mom_general', 'mom_food', 'mom_nonfood', 'mma_general', 'mma_food', 'mma_nonfood'];

  const nat = () => C.rows('national', (r) => {
    const o = { month: r.month, date: C.P(r.month) };
    KEYS.forEach((k) => { o[k] = C.num(r[k]); });
    return o;
  });
  const calcRows = (id) => {
    const d = dash.data(id);
    return d.status === 'ok' && Array.isArray(d.data) ? { status: 'ok', rows: d.data } : { status: d.status, rows: [] };
  };
  // One-shot animation requests (set by a slideshow before it redraws a chart).
  const anim = (k) => { const a = S.anim || {}; const v = a[k]; delete a[k]; return v; };
  const hl = (m) => calcRows('headline').rows.find((r) => r.measure === m) || null;
  const peak = (m) => calcRows('peaks').rows.find((r) => r.measure === m) || null;

  // series key swatches in the static HTML
  document.querySelectorAll('.cpi .cpi-key--1').forEach((e) => { e.style.background = color(0); });
  document.querySelectorAll('.cpi .cpi-key--2').forEach((e) => { e.style.background = color(1); });
  document.querySelectorAll('.cpi .cpi-key--3').forEach((e) => { e.style.background = color(2); });

  // ---------------- headline sentence ----------------
  const setNum = (el, v) => { el.textContent = v == null ? '—' : f1(v); };
  dash.draw('t-latest', (el) => { const h = hl('yoy_general'); setNum(el, h && h.latest); });
  dash.draw('t-ago', (el) => { const h = hl('yoy_general'); setNum(el, h && h.year_ago); });
  dash.draw('t-food', (el) => { const h = hl('yoy_food'); setNum(el, h && h.latest); });
  dash.draw('t-nonfood', (el) => { const h = hl('yoy_nonfood'); setNum(el, h && h.latest); });
  dash.draw('t-month', (el) => { const h = hl('yoy_general'); el.textContent = h ? C.fmtMonth(C.P(h.month)) : '—'; });
  dash.draw('t-dir', (el) => {
    const h = hl('yoy_general');
    el.textContent = !h || h.change == null ? '—' : h.change < 0 ? 'down from' : h.change > 0 ? 'up from' : 'unchanged from';
  });
  dash.draw('t-peak', (el) => { const p = peak('yoy_general'); setNum(el, p && p.value); });
  dash.draw('t-peakmonth', (el) => { const p = peak('yoy_general'); el.textContent = p && p.month ? C.fmtMonth(C.P(p.month)) : '—'; });

  // ---------------- KPI tiles ----------------
  dash.draw('kpi-month', (el) => { const h = hl('yoy_general'); el.textContent = h ? C.fmtMonth(C.P(h.month)) : '—'; });
  dash.draw('kpi-latest', (el) => {
    const st = dash.data('headline').status;
    const h = hl(el.dataset.measure);
    if (st !== 'loading') el.classList.remove('dash-skeleton');
    setNum(el, h && h.latest);
  });
  dash.draw('kpi-change', (el) => { const h = hl(el.dataset.measure); el.textContent = h && h.change != null ? C.signed(h.change) : '—'; });
  dash.draw('kpi-dir', (el) => {
    const h = hl(el.dataset.measure);
    el.classList.remove('is-good', 'is-bad', 'is-flat');
    if (!h || h.change == null) { el.textContent = '—'; return; }
    if (Math.abs(h.change) < 0.05) { el.classList.add('is-flat'); el.textContent = '● Unchanged on the year'; return; }
    el.classList.add(h.change < 0 ? 'is-good' : 'is-bad');
    el.textContent = h.change < 0 ? '▼ Lower than a year ago' : '▲ Higher than a year ago';
  });
  dash.draw('spark', (el) => {
    const n = nat();
    if (n.status !== 'ok') { el.replaceChildren(); return; }
    const m = el.dataset.measure;
    const ci = m.endsWith('_food') ? 1 : m.endsWith('_nonfood') ? 2 : 0;
    C.spark(el, n.rows.slice(-24), m, color(ci), fmtPct);
  });

  // ---------------- explorer ----------------
  function explorerDomain(rows) {
    if (S.range === 'custom' && S.domain) return S.domain;
    if (S.range === 'all') return null;
    const end = rows[rows.length - 1].date;
    return [d3.utcMonth.offset(end, -12 * Number(S.range)), end];
  }
  function activeSeries() {
    return SERIES.filter((s) => S.series[s.id]).map((s) => ({ key: S.measure + '_' + s.id, label: s.label, color: color(s.c) }));
  }
  dash.draw('explorer', (el) => {
    const n = nat();
    if (n.status !== 'ok') { C.message(el, n.status); return; }
    const g = C.lineChart(el, {
      rows: n.rows, series: activeSeries(), domain: explorerDomain(n.rows), fmt: fmtPct,
      events: S.events ? EVENTS : [], animate: !S.animated.explorer, rise: anim('explorer'), morph: true, area: true,
      ariaLabel: `Ethiopia ${MEASURE_LABEL[S.measure]}, general, food and non-food, by month`,
    });
    S.animated.explorer = true;
    if (g) S.geom = { left: g.left, right: g.right };
  });

  dash.draw('explorer-brush', (el) => {
    const n = nat();
    if (n.status !== 'ok') { C.message(el, n.status); return; }
    el.replaceChildren();
    el.classList.remove('dash-skeleton');
    const rows = n.rows;
    const W = Math.max(260, el.clientWidth), H = 60;
    const left = S.geom ? S.geom.left : 36, right = S.geom ? S.geom.right : 12;
    const key = S.measure + '_general';
    const x = d3.scaleUtc().domain(d3.extent(rows, (d) => d.date)).range([left, W - right]);
    const ext = d3.extent(rows, (d) => d[key]);
    const y = d3.scaleLinear().domain([Math.min(0, ext[0]), ext[1]]).range([H - 18, 4]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', 'Overview strip of the whole series. Drag across it to zoom the chart above.');
    svg.append('path').datum(rows).attr('fill', 'none').attr('stroke-width', 1.25).style('stroke', 'var(--cds-chart-muted)')
      .attr('d', d3.line().defined((d) => d[key] != null).x((d) => x(d.date)).y((d) => y(d[key])));
    svg.append('g').attr('class', 'cpi-axis').attr('transform', `translate(0,${H - 18})`)
      .call(d3.axisBottom(x).ticks(d3.utcYear.every(W < 560 ? 2 : 1)).tickSize(3).tickFormat(d3.utcFormat('%Y')));
    const brush = d3.brushX().extent([[left, 2], [W - right, H - 18]])
      .on('brush end', (ev) => {
        if (!ev.sourceEvent) return;
        if (!ev.selection) { S.range = 'all'; S.domain = null; }
        else {
          const [a, b] = ev.selection.map(x.invert);
          if (b - a < 1000 * 3600 * 24 * 75) return;
          S.range = 'custom'; S.domain = [a, b];
        }
        syncSeg('range');
        dash.draw('explorer');
        dash.draw('explorer-stats');
      });
    const bg = svg.append('g').call(brush);
    bg.selectAll('.selection').attr('fill', 'var(--color-fg)').attr('fill-opacity', 0.08).attr('stroke', 'var(--color-fg-muted)');
    const dom = explorerDomain(rows);
    if (dom) bg.call(brush.move, [x(dom[0]), x(dom[1])]);
  });

  dash.draw('explorer-stats', (el) => {
    const n = nat();
    el.replaceChildren();
    if (n.status !== 'ok') return;
    const dom = explorerDomain(n.rows);
    const rows = (dom ? n.rows.filter((r) => r.date >= dom[0] && r.date <= dom[1]) : n.rows);
    const key = S.measure + '_general';
    const valid = rows.filter((r) => r[key] != null);
    if (!valid.length) return;
    const hi = valid.reduce((a, b) => (b[key] > a[key] ? b : a));
    const lo = valid.reduce((a, b) => (b[key] < a[key] ? b : a));
    const first = valid[0], last = valid[valid.length - 1];
    [['Highest in view', hi], ['Lowest in view', lo], ['Start of view', first], ['End of view', last]].forEach(([label, r]) => {
      const box = document.createElement('div');
      box.className = 'cpi-stat';
      const v = document.createElement('p');
      v.className = 'v';
      const num = document.createElement('span');
      num.dataset.source = 'national';
      num.dataset.field = key;
      num.dataset.where = 'month=' + r.month;
      num.textContent = f1(r[key]);
      v.append(num, document.createTextNode('%'));
      const l = document.createElement('p');
      l.className = 'l';
      l.textContent = `${label} · general · ${C.fmtMonth(r.date)}`;
      box.append(v, l);
      el.appendChild(box);
    });
  });

  // ---------------- heat calendar ----------------
  dash.draw('heat', (el) => {
    const n = nat();
    if (n.status !== 'ok') { C.message(el, n.status); return; }
    el.replaceChildren();
    el.classList.remove('dash-skeleton');
    const key = S.heat;
    const rows = n.rows.filter((r) => r[key] != null);
    const years = [...new Set(rows.map((r) => r.date.getUTCFullYear()))].sort();
    const W = Math.max(280, el.clientWidth);
    const labelW = 44, headH = 20, legendH = 46;
    const cw = (W - labelW) / 12;
    const fitted = C.fit(el);
    const ch = fitted ? Math.max(22, (el.clientHeight - headH - legendH) / years.length) : Math.max(24, Math.min(34, cw * 0.7));
    const H = headH + years.length * ch + legendH;
    const cascade = anim('heat') && C.motionOK();
    const isMom = key.startsWith('mom');
    const scale = isMom ? C.div(5) : C.seq(Math.max(10, Math.ceil(d3.max(rows, (r) => r[key]) / 5) * 5));
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', `Calendar heatmap of ${key.replace('_', ' ')} by year and month`);
    const mnames = W < 460 ? ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    mnames.forEach((m, i) => svg.append('text').attr('class', 'cpi-label--muted').attr('x', labelW + cw * i + cw / 2).attr('y', 13).attr('text-anchor', 'middle').text(m));
    years.forEach((yv, j) => svg.append('text').attr('class', 'cpi-label--muted').attr('x', labelW - 8).attr('y', headH + j * ch + ch / 2).attr('dy', '0.32em').attr('text-anchor', 'end').text(yv));
    const tip = C.makeTip(el);
    const showText = cw >= 34;
    const fs = fitted ? Math.round(Math.max(11, Math.min(cw * 0.2, ch * 0.36, 26))) : 11;
    const cells = svg.append('g').selectAll('g').data(rows).join('g')
      .attr('transform', (r) => `translate(${labelW + cw * r.date.getUTCMonth()},${headH + years.indexOf(r.date.getUTCFullYear()) * ch})`);
    cells.attr('class', 'cpi-cell').style('--d', (r) => (r.date.getUTCMonth() + years.indexOf(r.date.getUTCFullYear()) * 2) * 0.18 + 's');
    cells.append('rect').attr('class', 'cpi-cell-bg').attr('x', 1).attr('y', 1).attr('width', cw - 2).attr('height', ch - 2).attr('rx', Math.min(10, ch * 0.18))
      .attr('fill', (r) => scale(r[key]));
    if (showText) cells.append('text').attr('x', cw / 2).attr('y', ch / 2).attr('dy', '0.32em').attr('text-anchor', 'middle')
      .attr('font-size', fs).style('font-variant-numeric', 'tabular-nums').attr('fill', (r) => C.ink(scale(r[key]))).text((r) => f1(r[key]));
    cells.append('rect').attr('width', cw).attr('height', ch).attr('fill', 'transparent')
      .on('pointerenter', function (ev, r) {
        d3.select(this.parentNode).select('rect').attr('stroke', 'var(--color-fg)').attr('stroke-width', 2);
        const [px, py] = d3.pointer(ev, el);
        C.showTip(el, tip, px, py, C.fmtMonth(r.date), [
          { color: color(0), value: fmtPct(r[key.replace(/_(food|nonfood)$/, '_general')]), label: 'General' },
          { color: color(1), value: fmtPct(r[key.replace(/_(general|nonfood)$/, '_food')]), label: 'Food' },
          { color: color(2), value: fmtPct(r[key.replace(/_(general|food)$/, '_nonfood')]), label: 'Non-food' },
        ]);
      })
      .on('pointerleave', function () { d3.select(this.parentNode).select('rect').attr('stroke', null); C.hideTip(tip); });
    if (cascade) {
      cells.attr('opacity', 0).transition().delay((r, i) => i * 45).duration(900).ease(d3.easeCubicOut).attr('opacity', 1);
    }
    const lw = Math.min(260, W - labelW - 20);
    const ticks = isMom ? [-5, 0, 5] : [0, scale.domain()[1] / 2, scale.domain()[1]];
    C.gradientLegend(svg, labelW, H - legendH + 14, lw, scale, (t) => (isMom && t > 0 ? '+' : '') + t + '%', ticks, 'cpi-heat-grad');
  });

  // ---------------- basket ----------------
  const basketMonths = () => [...new Set(calcRows('contrib').rows.map((r) => r.month))].sort();
  const basketMonth = () => {
    const ms = basketMonths();
    if (!ms.length) return null;
    if (S.basketIdx == null || S.basketIdx >= ms.length) S.basketIdx = ms.length - 1;
    return ms[S.basketIdx];
  };
  dash.draw('basket-slider', (el) => {
    const ms = basketMonths();
    el.disabled = !ms.length;
    if (!ms.length) return;
    basketMonth();
    el.min = 0; el.max = ms.length - 1; el.step = 1; el.value = S.basketIdx;
    el.oninput = () => { S.basketIdx = Number(el.value); dash.draw('basket'); dash.draw('basket-month'); };
  });
  dash.draw('basket-month', (el) => { const m = basketMonth(); el.textContent = m ? C.fmtMonth(C.P(m)) : '—'; });
  const METRIC = { yoy: { label: 'Year-on-year', fmt: fmtPct }, mom: { label: 'Month-on-month', fmt: fmtPct }, contribution: { label: 'Contribution', fmt: (v) => (v == null ? '—' : d3.format('.2f')(v) + ' pp') } };

  const BASKET_NOTE = {
    yoy: "Year-on-year is each item's price change over the previous 12 months.",
    mom: "Month-on-month is each item's price change since the previous month.",
    contribution: 'Contribution ≈ item weight × its year-on-year rate, in percentage points of headline inflation. It is a guide, not an official ESS decomposition.',
  };

  dash.draw('basket', (el) => {
    const d = calcRows('contrib');
    if (d.status !== 'ok') { C.message(el, d.status); return; }
    const month = basketMonth();
    const metric = S.basketMetric;
    const foot = document.getElementById('basket-foot');
    if (foot) foot.textContent = BASKET_NOTE[metric] + ' Item detail is published from August 2023.';
    const rows = d.rows.filter((r) => r.month === month);
    if (!rows.length) { C.message(el, 'empty', 'No basket detail for this month.'); return; }
    el.classList.remove('dash-skeleton');
    const lines = [];
    [['Food', 1, 'Food & Non-Alcoholic Beverages'], ['Non-food', 2, 'Non-Food']].forEach(([div, ci, divName]) => {
      const head = rows.find((r) => r.item === divName);
      if (head) lines.push({ ...head, head: true, ci, label: div === 'Food' ? 'Food & non-alcoholic bev.' : 'Non-food' });
      rows.filter((r) => r.level === 'item' && r.division === div).sort((a, b) => b[metric] - a[metric])
        .forEach((r) => lines.push({ ...r, head: false, ci, label: r.item }));
    });
    const W = Math.max(280, el.clientWidth);
    const rowH = C.fit(el) ? Math.max(18, (el.clientHeight - 30) / lines.length) : 30;
    const H = lines.length * rowH + 30;
    let svg = d3.select(el).select('svg');
    const fresh = svg.empty() || Number(svg.attr('width')) !== W || Number(svg.attr('data-n')) !== lines.length;
    if (fresh) { el.replaceChildren(); svg = d3.select(el).append('svg'); }
    svg.attr('width', W).attr('height', H).attr('data-n', lines.length).attr('role', 'img')
      .attr('aria-label', `${METRIC[metric].label} by CPI basket item, ${C.fmtMonth(C.P(month))}`);
    const labelW = Math.min(W * 0.42, Math.ceil(C.textWidth(svg, 'cpi-label', lines.map((l) => l.label))) + 12);
    const weightW = W < 460 ? 0 : 58;
    const vals = lines.map((l) => l[metric]);
    const lo = Math.min(0, d3.min(vals)), hi = Math.max(0, d3.max(vals));
    const x = d3.scaleLinear().domain([lo, hi || 1]).range([labelW, W - weightW - 64]).nice();
    const t = svg.transition().duration(C.motionOK() ? 950 : 0).ease(d3.easeCubicOut);

    let axis = svg.select('g.cpi-axis');
    if (axis.empty()) axis = svg.append('g').attr('class', 'cpi-axis');
    axis.attr('transform', `translate(0,${H - 22})`).transition(t)
      .call(d3.axisBottom(x).ticks(Math.max(3, Math.floor((W - labelW - weightW) / 90))).tickSize(-(H - 26)).tickFormat((v) => v + (metric === 'contribution' ? '' : '%')));
    axis.selectAll('line').attr('stroke', 'var(--cds-chart-grid)');
    axis.select('.domain').remove();
    if (weightW && svg.select('text.cpi-wh').empty()) svg.append('text').attr('class', 'cpi-label--muted cpi-wh').attr('text-anchor', 'end');
    svg.select('text.cpi-wh').attr('x', W - 4).attr('y', 10).text('Weight');

    const tip = el.querySelector(':scope > .cpi-tip') || C.makeTip(el);
    const g = svg.selectAll('g.cpi-row').data(lines, (l) => l.item).join(
      (enter) => {
        const e = enter.append('g').attr('class', 'cpi-row').attr('transform', (l, i) => `translate(0,${i * rowH + 14})`);
        e.append('text').attr('class', 'lbl').attr('x', 0).attr('y', rowH / 2).attr('dy', '0.32em');
        e.append('rect').attr('class', 'bar').attr('rx', 4).attr('x', x(0)).attr('width', 0);
        e.append('text').attr('class', 'val cpi-label').attr('y', rowH / 2).attr('dy', '0.32em');
        e.append('text').attr('class', 'w cpi-label--muted').attr('text-anchor', 'end').attr('y', rowH / 2).attr('dy', '0.32em');
        e.append('rect').attr('class', 'hit').attr('fill', 'transparent');
        return e;
      });
    g.transition(t).attr('transform', (l, i) => `translate(0,${i * rowH + 14})`);
    g.select('text.lbl').attr('class', (l) => 'lbl ' + (l.head ? 'cpi-label' : 'cpi-label--muted')).attr('font-weight', (l) => (l.head ? 600 : null)).text((l) => l.label);
    g.select('rect.bar').attr('y', (l) => rowH * (l.head ? 0.16 : 0.26)).attr('height', (l) => rowH * (l.head ? 0.68 : 0.48))
      .style('fill', (l) => color(l.ci)).attr('fill-opacity', (l) => (l.head ? 1 : 0.72))
      .transition(t).delay((l, i) => (fresh && C.motionOK() ? i * 90 : 0)).attr('x', (l) => x(Math.min(0, l[metric]))).attr('width', (l) => Math.max(1, Math.abs(x(l[metric]) - x(0))));
    g.select('text.val').text((l) => METRIC[metric].fmt(l[metric])).attr('text-anchor', (l) => (l[metric] < 0 ? 'end' : 'start'))
      .transition(t).attr('x', (l) => (l[metric] < 0 ? x(l[metric]) - 6 : x(l[metric]) + 6));
    g.select('text.w').attr('x', W - 4).text((l) => (weightW ? f1(l.weight) + '%' : ''));
    g.select('rect.hit').attr('x', 0).attr('width', W).attr('height', rowH)
      .on('pointerenter', function (ev, l) {
        d3.select(this.parentNode).select('rect.bar').attr('stroke', 'var(--color-fg)').attr('stroke-width', 1.5);
        const [px, py] = d3.pointer(ev, el);
        C.showTip(el, tip, Math.min(px, W - 200), py, `${l.label} · ${C.fmtMonth(C.P(l.month))}`, [
          { color: color(l.ci), value: fmtPct(l.yoy), label: 'year-on-year' },
          { color: color(l.ci), value: fmtPct(l.mom), label: 'month-on-month' },
          { color: color(l.ci), value: f1(l.weight) + '%', label: 'basket weight' },
          { color: color(l.ci), value: METRIC.contribution.fmt(l.contribution), label: 'contribution' },
        ]);
      })
      .on('pointerleave', function () { d3.select(this.parentNode).select('rect.bar').attr('stroke', null); C.hideTip(tip); });
  });

  // ---------------- regions ----------------
  const REGION_ORDER = ['Ethiopia', 'Addis Ababa', 'Afar', 'Amhara', 'Benishangul-Gumuz', 'Dire Dawa', 'Gambella', 'Harari', 'Oromia', 'SNNP', 'Somali', 'Tigray'];
  const regionMonths = () => [...new Set(calcRows('regional_yoy').rows.map((r) => r.month))].sort();
  const regionMonth = () => {
    const ms = regionMonths();
    if (!ms.length) return null;
    if (S.regionIdx == null || S.regionIdx >= ms.length) S.regionIdx = ms.length - 1;
    return ms[S.regionIdx];
  };
  const regionColor = () => color(S.regionMetric === 'food' ? 1 : S.regionMetric === 'nonfood' ? 2 : 0);
  dash.draw('region-slider', (el) => {
    const ms = regionMonths();
    el.disabled = !ms.length;
    if (!ms.length) return;
    regionMonth();
    el.min = 0; el.max = ms.length - 1; el.step = 1; el.value = S.regionIdx;
    el.oninput = () => { S.regionIdx = Number(el.value); redrawRegions(); };
  });
  dash.draw('region-month', (el) => { const m = regionMonth(); el.textContent = m ? C.fmtMonth(C.P(m)) : '—'; });

  dash.draw('region-bars', (el) => {
    const d = calcRows('regional_yoy');
    if (d.status !== 'ok') { C.message(el, d.status); return; }
    const month = regionMonth();
    const key = 'yoy_' + S.regionMetric;
    const all = d.rows.filter((r) => r.month === month && r[key] != null);
    const nation = all.find((r) => r.region === 'Ethiopia');
    const rows = all.filter((r) => r.region !== 'Ethiopia').sort((a, b) => b[key] - a[key]);
    if (!rows.length) { C.message(el, 'empty', 'No regional figures for this month.'); return; }
    el.classList.remove('dash-skeleton');
    const top = 26;
    const W = Math.max(280, el.clientWidth), rowH = C.fit(el) ? Math.max(18, (el.clientHeight - top - 8) / REGION_ORDER.length) : 28;
    const H = top + REGION_ORDER.length * rowH + 8;
    let svg = d3.select(el).select('svg');
    const fresh = svg.empty() || Number(svg.attr('width')) !== W || Number(svg.attr('height')) !== Math.round(H);
    if (fresh) { el.replaceChildren(); svg = d3.select(el).append('svg'); }
    svg.attr('width', W).attr('height', Math.round(H)).attr('role', 'img').attr('aria-label', `Regional ${S.regionMetric} inflation, year-on-year, ${C.fmtMonth(C.P(month))}, ranked`);
    const labelW = Math.ceil(C.textWidth(svg, 'cpi-label', REGION_ORDER)) + 12;
    const vals = rows.map((r) => r[key]).concat(nation ? [nation[key]] : []);
    const x = d3.scaleLinear().domain([Math.min(0, d3.min(vals)), Math.max(1, d3.max(vals))]).range([labelW, W - 56]).nice();
    const t = svg.transition().duration(C.motionOK() ? 950 : 0).ease(d3.easeCubicOut);
    const tip = el.querySelector(':scope > .cpi-tip') || C.makeTip(el);
    const c = regionColor();
    const g = svg.selectAll('g.cpi-row').data(rows, (r) => r.region).join(
      (enter) => {
        const e = enter.append('g').attr('class', 'cpi-row').attr('transform', (r, i) => `translate(0,${top + i * rowH})`).attr('opacity', 0);
        e.append('text').attr('class', 'cpi-label lbl').attr('y', rowH / 2).attr('dy', '0.32em');
        e.append('rect').attr('class', 'bar').attr('rx', 4).attr('y', rowH * 0.22).attr('height', rowH * 0.56).attr('x', x(0)).attr('width', 0);
        e.append('text').attr('class', 'cpi-label val').attr('y', rowH / 2).attr('dy', '0.32em');
        e.append('rect').attr('class', 'hit').attr('fill', 'transparent');
        return e;
      },
      (update) => update,
      (exit) => exit.transition(t).attr('opacity', 0).remove());
    g.transition(t).attr('opacity', 1).attr('transform', (r, i) => `translate(0,${top + i * rowH})`);
    g.select('text.lbl').attr('x', 0).text((r) => r.region);
    g.select('rect.bar').style('fill', c).transition(t).delay((r, i) => (fresh && C.motionOK() ? i * 90 : 0)).attr('x', (r) => x(Math.min(0, r[key]))).attr('width', (r) => Math.max(1, Math.abs(x(r[key]) - x(0))));
    g.select('text.val').text((r) => fmtPct(r[key])).attr('text-anchor', (r) => (r[key] < 0 ? 'end' : 'start'))
      .transition(t).attr('x', (r) => (r[key] < 0 ? x(r[key]) - 6 : x(r[key]) + 6));
    g.select('rect.hit').attr('width', W).attr('height', rowH)
      .on('pointerenter', function (ev, r) {
        const [px, py] = d3.pointer(ev, el);
        C.showTip(el, tip, Math.min(px, W - 190), py, `${r.region} · ${C.fmtMonth(C.P(r.month))}`, [
          { color: color(0), value: fmtPct(r.yoy_general), label: 'General' },
          { color: color(1), value: fmtPct(r.yoy_food), label: 'Food' },
          { color: color(2), value: fmtPct(r.yoy_nonfood), label: 'Non-food' },
        ]);
      })
      .on('pointerleave', () => C.hideTip(tip));
    let ref = svg.select('g.cpi-ref');
    if (ref.empty()) { ref = svg.append('g').attr('class', 'cpi-ref cpi-event'); ref.append('line'); ref.append('text'); }
    if (nation) {
      const rx = x(nation[key]);
      ref.style('display', null);
      ref.select('line').transition(t).attr('x1', rx).attr('x2', rx).attr('y1', 16).attr('y2', top + rows.length * rowH);
      ref.select('text').attr('text-anchor', rx > W - 120 ? 'end' : 'middle').text(`National ${fmtPct(nation[key])}`).transition(t).attr('x', rx).attr('y', 11);
    } else ref.style('display', 'none');
  });

  dash.draw('region-grid', (el) => {
    const d = calcRows('regional_yoy');
    if (d.status !== 'ok') { C.message(el, d.status); return; }
    el.replaceChildren();
    el.classList.remove('dash-skeleton');
    const key = 'yoy_' + S.regionMetric;
    const ms = regionMonths();
    const sel = regionMonth();
    const top = 26;
    const W = Math.max(280, el.clientWidth), rowH = C.fit(el) ? Math.max(18, (el.clientHeight - top - 50) / REGION_ORDER.length) : 28;
    const H = top + REGION_ORDER.length * rowH + 50;
    const cascade = anim('region-grid') && C.motionOK();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', `Heat grid of regional ${S.regionMetric} inflation by month, October 2019 to June 2023`);
    const labelW = Math.ceil(C.textWidth(svg, 'cpi-label--muted', REGION_ORDER)) + 10;
    const cw = (W - labelW) / ms.length;
    const vals = d.rows.map((r) => r[key]).filter((v) => v != null).sort(d3.ascending);
    const scale = C.seq(Math.max(10, Math.ceil(d3.quantile(vals, 0.98) / 5) * 5));
    const byKey = new Map(d.rows.map((r) => [r.region + '|' + r.month, r]));
    ms.forEach((m, i) => {
      if (m.slice(5, 7) === '01') svg.append('text').attr('class', 'cpi-label--muted').attr('x', labelW + i * cw).attr('y', 12).text(m.slice(0, 4));
    });
    REGION_ORDER.forEach((reg, j) => {
      svg.append('text').attr('class', reg === 'Ethiopia' ? 'cpi-label' : 'cpi-label--muted').attr('x', labelW - 8).attr('y', top + j * rowH + rowH / 2)
        .attr('dy', '0.32em').attr('text-anchor', 'end').attr('font-weight', reg === 'Ethiopia' ? 600 : null).text(reg === 'Ethiopia' ? 'National' : reg);
    });
    const cells = [];
    REGION_ORDER.forEach((reg, j) => ms.forEach((m, i) => { const r = byKey.get(reg + '|' + m); if (r && r[key] != null) cells.push({ r, i, j }); }));
    const tip = C.makeTip(el);
    const cellSel = svg.append('g').selectAll('rect').data(cells).join('rect')
      .attr('x', (c) => labelW + c.i * cw + 0.5).attr('y', (c) => top + c.j * rowH + 1).attr('width', Math.max(1, cw - 1)).attr('height', rowH - 2)
      .attr('rx', cw > 8 ? 2 : 0).attr('fill', (c) => scale(c.r[key])).style('cursor', 'pointer')
      .on('pointerenter', function (ev, c) {
        d3.select(this).attr('stroke', 'var(--color-fg)').attr('stroke-width', 1.5);
        const [px, py] = d3.pointer(ev, el);
        C.showTip(el, tip, px, py, `${c.r.region === 'Ethiopia' ? 'National' : c.r.region} · ${C.fmtMonth(C.P(c.r.month))}`, [{ color: regionColor(), value: fmtPct(c.r[key]), label: S.regionMetric + ', y/y' }]);
      })
      .on('pointerleave', function () { d3.select(this).attr('stroke', null); C.hideTip(tip); })
      .on('click', (ev, c) => { S.regionIdx = c.i; stopPlay('region'); redrawRegions(); });
    if (cascade) cellSel.attr('opacity', 0).transition().delay((c) => c.i * 45 + c.j * 25).duration(800).attr('opacity', 1);
    const si = ms.indexOf(sel);
    if (si >= 0) svg.append('rect').attr('x', labelW + si * cw - 1).attr('y', top - 2).attr('width', cw + 1).attr('height', REGION_ORDER.length * rowH + 2)
      .attr('fill', 'none').attr('stroke', 'var(--color-fg)').attr('stroke-width', 1.5).attr('rx', 3).attr('pointer-events', 'none');
    C.gradientLegend(svg, labelW, H - 34, Math.min(240, W - labelW - 10), scale, (t) => t + '%', [0, scale.domain()[1] / 2, scale.domain()[1]], 'cpi-region-grad');
  });
  function redrawRegions() { ['region-bars', 'region-grid', 'region-month', 'region-slider'].forEach((n) => dash.draw(n)); }

  // ---------------- spending groups ----------------
  const AGG = ['General', 'Food & Non-Alcoholic Bev.', 'Non-Food'];
  const groupNames = () => [...new Set(calcRows('groups').rows.map((r) => r.group))].filter((g) => !AGG.includes(g));
  const SLOTS = [3, 4, 5];
  function slotOf(g) {
    if (S.pickSlot[g] == null) {
      const used = new Set(S.picks.filter((p) => p !== g).map((p) => S.pickSlot[p]));
      S.pickSlot[g] = SLOTS.find((s) => !used.has(s));
    }
    return S.pickSlot[g];
  }
  dash.draw('group-chips', (el) => {
    el.hidden = S.groupMode === 'simple';
    const names = groupNames();
    el.replaceChildren();
    names.forEach((g) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cpi-chip';
      const on = S.picks.includes(g);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      const dot = document.createElement('i');
      if (on) dot.style.background = color(slotOf(g));
      b.append(dot, document.createTextNode(g));
      b.onclick = () => {
        if (S.picks.includes(g)) { S.picks = S.picks.filter((p) => p !== g); delete S.pickSlot[g]; }
        else { if (S.picks.length >= SLOTS.length) { const drop = S.picks.shift(); delete S.pickSlot[drop]; } S.picks.push(g); slotOf(g); }
        dash.draw('group-chips');
        dash.draw('groups');
      };
      el.appendChild(b);
    });
  });
  // Plain-words wording for "how many times more expensive" (r = price now / price in Dec 2016).
  function riseWords(r) {
    if (r < 1) return 'got cheaper';
    if (r < 1.1) return 'barely changed';
    if (r < 1.5) return 'went up a little';
    if (r < 1.8) return 'went up by about half';
    const word = (n) => (n === 2 ? 'doubled' : n === 3 ? 'tripled' : `${n} times higher`);
    const n = Math.floor(r), frac = r - n;
    if (frac < 0.15) return word(n);
    if (frac < 0.4) return 'more than ' + word(n);
    if (frac < 0.8) return `about ${n}½ times higher`;
    return 'almost ' + word(n + 1);
  }
  const SHORT = { 'Housing, Water, Electricity & Fuels': 'Housing, water & fuel', 'Furnishings & Household Equip.': 'Furniture & household items', 'Alcoholic Bev. & Tobacco': 'Alcohol & tobacco', 'Communication': 'Phone & internet', 'Misc. Goods & Services': 'Other goods & services', 'Food & Non-Alcoholic Bev.': 'Food' };
  // Price race: every group's cost of a Dec 2016 "100 Birr" basket, month by month.
  const groupMonths = () => [...new Set(calcRows('groups').rows.map((r) => r.month))].sort();
  function groupMonth() {
    const ms = groupMonths();
    if (!ms.length) return null;
    if (S.groupIdx == null || S.groupIdx < 0 || S.groupIdx > ms.length - 1) S.groupIdx = ms.length - 1;
    return ms[S.groupIdx];
  }
  const redrawGroupRace = () => ['groups-simple', 'group-slider', 'group-month'].forEach((n) => dash.draw(n));
  dash.draw('group-slider', (el) => {
    const ms = groupMonths();
    el.disabled = !ms.length;
    if (!ms.length) return;
    groupMonth();
    el.min = 0; el.max = ms.length - 1; el.step = 1; el.value = S.groupIdx;
    el.oninput = () => { S.groupIdx = Number(el.value); dash.draw('groups-simple'); dash.draw('group-month'); };
  });
  dash.draw('group-month', (el) => { const m = groupMonth(); el.textContent = m ? C.fmtMonth(C.P(m)) : '—'; });

  const ROW_H = 36, AXIS_H = 26, SPAN = 86;
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const signed = (v) => (v >= 0 ? '+' : '') + f1(v) + '%';
  function gsSeries() {
    const by = new Map();
    calcRows('groups').rows.forEach((r) => {
      const v = C.num(r.index);
      if (r.group === 'Non-Food' || v == null) return;
      if (!by.has(r.group)) by.set(r.group, []);
      by.get(r.group).push({ m: r.month, date: C.P(r.month), v });
    });
    return [...by].map(([g, pts]) => ({
      g, avg: g === 'General', food: g === 'Food & Non-Alcoholic Bev.',
      name: g === 'General' ? 'All spending (average)' : SHORT[g] || g,
      pts: pts.sort((a, b) => a.date - b.date),
    }));
  }
  const valAt = (s, m) => { const p = s && s.pts.find((q) => q.m === m); return p ? p.v : null; };

  function drawSpark(fig, s, avg, cur) {
    const W = fig.clientWidth || 260, H = fig.clientHeight || 110, B = H - 18;
    const pts = s.pts, both = avg && !s.avg ? pts.concat(avg.pts) : pts;
    const svg = d3.select(fig).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', `${s.name} cost index from ${C.fmtMonth(pts[0].date)} to ${C.fmtMonth(pts[pts.length - 1].date)}. Drag across to change the month.`);
    const x = d3.scaleUtc().domain(d3.extent(pts, (p) => p.date)).range([5, W - 5]);
    const y = d3.scaleLinear().domain([Math.min(100, d3.min(both, (p) => p.v)), d3.max(both, (p) => p.v)]).nice().range([B, 8]);
    const line = d3.line().x((p) => x(p.date)).y((p) => y(p.v)).curve(d3.curveMonotoneX);
    svg.append('path').attr('class', 'gs-sp-area').attr('d', d3.area().x((p) => x(p.date)).y0(B).y1((p) => y(p.v)).curve(d3.curveMonotoneX)(pts));
    if (avg && !s.avg) svg.append('path').attr('class', 'gs-sp-avg').attr('d', line(avg.pts));
    svg.append('path').attr('class', 'gs-sp-line').attr('d', line(pts));
    const cp = pts.find((p) => p.m === cur);
    if (cp) {
      svg.append('line').attr('class', 'gs-sp-cur').attr('x1', x(cp.date)).attr('x2', x(cp.date)).attr('y1', 4).attr('y2', B);
      svg.append('circle').attr('class', 'gs-sp-dot').attr('cx', x(cp.date)).attr('cy', y(cp.v)).attr('r', 5);
    }
    svg.append('text').attr('class', 'gs-sp-lab').attr('x', 5).attr('y', H - 3).text(C.fmtMonth(pts[0].date));
    svg.append('text').attr('class', 'gs-sp-lab').attr('x', W - 5).attr('y', H - 3).attr('text-anchor', 'end').text(C.fmtMonth(pts[pts.length - 1].date));
    const dates = pts.map((p) => p.date), ms = groupMonths();
    svg.on('pointermove pointerdown', (ev) => {
      const i = d3.bisectCenter(dates, x.invert(d3.pointer(ev)[0]));
      const gi = ms.indexOf(pts[i].m);
      if (gi >= 0 && gi !== S.groupIdx) { S.groupIdx = gi; redrawGroupRace(); }
    });
  }

  function gsDetail(el) {
    const ui = el._gs;
    if (!ui || !ui.data) return;
    const { rows, cur, ser, avgRow } = ui.data;
    const d = rows.find((x) => x.g === (S.groupHover || S.groupSel));
    if (!d) return;
    const items = rows.filter((x) => !x.avg);
    const D = ui.detail;
    D.replaceChildren();
    D.className = 'gs-detail' + (d.food ? ' is-food' : '') + (d.avg ? ' is-avg' : '');
    const preview = S.groupHover && S.groupHover !== S.groupSel;
    D.append(mk('p', 'gs-kicker', preview ? 'Previewing · click to keep' : 'Selected group'), mk('h3', 'gs-title', d.name));
    const big = mk('div', 'gs-big');
    big.append(mk('span', 'gs-from', '100'), mk('span', 'gs-arrow', '→'), mk('strong', null, String(Math.round(d.v))), mk('span', 'gs-unit', 'Birr'));
    D.append(big, mk('p', 'gs-say', `What cost 100 Birr in December 2016 cost about ${Math.round(d.v)} Birr in ${C.fmtMonth(C.P(cur))}: ${riseWords(d.v / 100)}.`));
    const facts = mk('dl', 'gs-facts');
    const fact = (k, v) => { const w = mk('div'); w.append(mk('dt', null, k), mk('dd', null, v)); facts.append(w); };
    fact('Past year', d.y ? signed((d.v / d.y - 1) * 100) : '—');
    fact('Vs average', !d.avg && avgRow ? signed((d.v / avgRow.v - 1) * 100) : '—');
    fact('Rank', d.avg ? '—' : `${items.indexOf(d) + 1} of ${items.length}`);
    D.append(facts);
    const fig = mk('div', 'gs-spark');
    D.append(fig);
    drawSpark(fig, ser.find((s) => s.g === d.g), ser.find((s) => s.avg), cur);
    const leg = mk('p', 'gs-legend');
    leg.append(mk('i', 'gs-k-line'), document.createTextNode(d.avg ? 'All spending' : 'This group'));
    if (!d.avg) leg.append(mk('i', 'gs-k-avg'), document.createTextNode('Average'));
    leg.append(mk('span', 'gs-hint', 'Drag across the chart to change the month'));
    D.append(leg);
    const go = mk('button', 'gs-go', d.avg || d.food ? 'See all groups over time →' : 'See it over time →');
    go.type = 'button';
    go.onclick = () => {
      if (!d.avg && !d.food && !S.picks.includes(d.g)) {
        if (S.picks.length >= SLOTS.length) { const drop = S.picks.shift(); delete S.pickSlot[drop]; }
        S.picks.push(d.g); slotOf(d.g);
      }
      const b = document.querySelector('.cpi-seg[data-group="groupMode"] button[data-val="index"]');
      if (b) b.click();
    };
    D.append(go);
  }

  dash.draw('groups-simple', (el) => {
    el.hidden = S.groupMode !== 'simple';
    const pl = document.getElementById('group-player');
    if (pl) pl.hidden = el.hidden;
    if (el.hidden) return;
    const ser = gsSeries();
    if (!ser.length) return;
    const ms = groupMonths(), cur = groupMonth();
    const prevYear = ms[ms.indexOf(cur) - 12];
    const gmax = d3.max(ser, (s) => d3.max(s.pts, (p) => p.v));
    const rows = ser.map((s) => ({ ...s, v: valAt(s, cur), y: prevYear ? valAt(s, prevYear) : null }))
      .filter((s) => s.v != null).sort((a, b) => b.v - a.v);
    const items = rows.filter((d) => !d.avg);
    const avgRow = rows.find((d) => d.avg);
    if (!items.length) return;
    if (!S.groupSel || !rows.some((d) => d.g === S.groupSel)) S.groupSel = items[0].g;

    let ui = el._gs;
    if (!ui) {
      el.replaceChildren();
      ui = el._gs = { rows: new Map() };
      ui.lead = mk('p', 'cpi-simple-lead');
      const grid = mk('div', 'gs');
      ui.board = mk('div', 'gs-board');
      const axis = mk('div', 'gs-axis');
      const at = mk('span', 'gs-track');
      ui.baseLab = mk('span', 'gs-axlab', '100 Birr = Dec 2016 price');
      ui.avgLab = mk('span', 'gs-axlab gs-axlab--avg', 'average');
      at.append(ui.baseLab, ui.avgLab);
      axis.append(mk('span'), mk('span'), at, mk('span'));
      axis.setAttribute('aria-hidden', 'true');
      ui.board.append(axis);
      ui.board.addEventListener('pointerleave', () => { S.groupHover = null; gsDetail(el); });
      ui.detail = mk('aside', 'gs-detail');
      ui.detail.setAttribute('aria-live', 'polite');
      grid.append(ui.board, ui.detail);
      el.append(ui.lead, grid);
    }
    const pos = (v) => (v / gmax) * SPAN;
    ui.board.style.height = AXIS_H + rows.length * ROW_H + 'px';
    ui.board.style.setProperty('--base', pos(100) + '%');
    ui.board.style.setProperty('--avg', avgRow ? pos(avgRow.v) + '%' : '-10%');
    ui.baseLab.style.left = pos(100) + '%';
    ui.avgLab.style.left = avgRow ? pos(avgRow.v) + '%' : '-999px';
    const month = C.fmtMonth(C.P(cur));
    const seen = new Set();
    rows.forEach((d, i) => {
      seen.add(d.g);
      let r = ui.rows.get(d.g);
      if (!r) {
        const b = mk('button', 'gs-row' + (d.avg ? ' is-avg' : '') + (d.food ? ' is-food' : ''));
        b.type = 'button';
        r = { b, rank: mk('span', 'gs-rank'), bar: mk('span', 'gs-bar'), val: mk('span', 'gs-val'), words: mk('span', 'gs-words') };
        const track = mk('span', 'gs-track');
        track.append(r.bar, r.val);
        b.append(r.rank, mk('span', 'gs-name', d.name), track, r.words);
        const g = d.g;
        const peek = () => { S.groupHover = g; gsDetail(el); };
        b.addEventListener('pointerenter', peek);
        b.addEventListener('focus', peek);
        b.addEventListener('blur', () => { S.groupHover = null; gsDetail(el); });
        b.addEventListener('click', () => { S.groupSel = g; S.groupHover = null; dash.draw('groups-simple'); });
        ui.board.appendChild(b);
        ui.rows.set(g, r);
      }
      r.b.hidden = false;
      r.b.style.transform = `translateY(${AXIS_H + i * ROW_H}px)`;
      r.rank.textContent = d.avg ? '' : String(items.indexOf(d) + 1);
      r.bar.style.width = pos(d.v) + '%';
      r.val.style.left = `calc(${pos(d.v)}% + 8px)`;
      r.val.textContent = Math.round(d.v) + ' Birr';
      r.words.textContent = riseWords(d.v / 100);
      const sel = d.g === S.groupSel;
      r.b.classList.toggle('is-sel', sel);
      r.b.setAttribute('aria-pressed', sel ? 'true' : 'false');
      r.b.setAttribute('aria-label', `${d.name}: ${Math.round(d.v)} Birr in ${month} for what cost 100 Birr in December 2016, ${riseWords(d.v / 100)}`);
    });
    ui.rows.forEach((r, g) => { if (!seen.has(g)) r.b.hidden = true; });
    const top = items[0], low = items[items.length - 1];
    ui.lead.textContent = `By ${month}, something that cost 100 Birr in December 2016 cost about ${avgRow ? Math.round(avgRow.v) : '—'} Birr on average. ${top.name} rose the most (${riseWords(top.v / 100)}); ${low.name.toLowerCase()} rose the least (${riseWords(low.v / 100)}).`;
    ui.data = { rows, cur, ser, avgRow };
    gsDetail(el);
  });

  dash.draw('groups', (el) => {
    el.hidden = S.groupMode === 'simple';
    if (el.hidden) return;
    const isIdx = S.groupMode === 'index';
    const d = calcRows(isIdx ? 'groups' : 'group_yoy');
    if (d.status !== 'ok') { C.message(el, d.status); return; }
    const vk = isIdx ? 'index' : 'yoy';
    const byMonth = new Map();
    d.rows.forEach((r) => {
      if (!byMonth.has(r.month)) byMonth.set(r.month, { date: C.P(r.month) });
      byMonth.get(r.month)[r.group] = C.num(r[vk]);
    });
    const rows = [...byMonth.values()].sort((a, b) => a.date - b.date);
    const names = groupNames();
    const series = names.filter((g) => !S.picks.includes(g)).map((g) => ({ key: g, label: g, muted: true }))
      .concat([{ key: 'General', label: 'All items (general)', color: 'var(--cds-chart-reference)', dashed: true }])
      .concat(S.picks.filter((g) => names.includes(g)).map((g) => ({ key: g, label: g, color: color(slotOf(g)) })));
    C.lineChart(el, {
      rows, series, rise: anim('groups'), morph: true, fmt: isIdx ? (v) => (v == null ? '—' : d3.format('.0f')(v) + ' Birr') : fmtPct, zeroBase: true,
      ariaLabel: `National CPI by spending group, ${isIdx ? 'cost in Birr of what cost 100 Birr in December 2016' : 'year-on-year %'}`,
    });
  });

  // ---------------- purchasing power ----------------
  const levels = () => calcRows('price_level');
  function ppPair() {
    const L = levels().rows;
    if (!L.length) return null;
    if (!S.ppFrom || !L.some((r) => r.month === S.ppFrom)) S.ppFrom = L[0].month;
    if (!S.ppTo || !L.some((r) => r.month === S.ppTo)) S.ppTo = L[L.length - 1].month;
    const a = L.find((r) => r.month === S.ppFrom), b = L.find((r) => r.month === S.ppTo);
    return { a, b, L };
  }
  function fillMonths(sel, which) {
    const L = levels().rows;
    const p = ppPair();
    sel.replaceChildren(...L.slice().reverse().map((r) => new Option(C.fmtMonth(C.P(r.month)), r.month)));
    if (p) sel.value = which === 'from' ? S.ppFrom : S.ppTo;
    sel.onchange = () => { if (which === 'from') S.ppFrom = sel.value; else S.ppTo = sel.value; ['pp-result', 'pp-note', 'pp-chart'].forEach((n) => dash.draw(n)); };
  }
  dash.draw('pp-from', (sel) => fillMonths(sel, 'from'));
  dash.draw('pp-to', (sel) => fillMonths(sel, 'to'));
  const birr = (v) => d3.format(',.0f')(v);
  dash.draw('pp-result', (el) => {
    const p = ppPair();
    if (!p || !(S.amount > 0)) { el.textContent = '—'; return; }
    const out = S.amount * p.b.level / p.a.level;
    el.replaceChildren();
    const s1 = document.createElement('span'); s1.textContent = `${birr(S.amount)} Birr in ${C.fmtMonth(C.P(p.a.month))} ≈ `;
    const s2 = document.createElement('b'); s2.textContent = `${birr(out)} Birr`;
    const s3 = document.createElement('span'); s3.textContent = ` in ${C.fmtMonth(C.P(p.b.month))}`;
    el.append(s1, s2, s3);
  });
  dash.draw('pp-note', (el) => {
    const p = ppPair();
    if (!p || !(S.amount > 0)) { el.textContent = '—'; return; }
    const ratio = p.b.level / p.a.level;
    const ch = (ratio - 1) * 100;
    if (Math.abs(ch) < 0.05) { el.textContent = 'Prices were the same in both months.'; return; }
    const later = p.b.month > p.a.month;
    el.textContent = `The general price level ${ch > 0 ? 'rose' : 'fell'} ${d3.format(',.1f')(Math.abs(ch))}% between these months. `
      + (later && ch > 0 ? `So ${birr(S.amount)} Birr in ${C.fmtMonth(C.P(p.b.month))} buys what ${birr(S.amount / ratio)} Birr bought in ${C.fmtMonth(C.P(p.a.month))}.` : '');
  });
  dash.draw('pp-chart', (el) => {
    const d = levels();
    if (d.status !== 'ok') { C.message(el, d.status); return; }
    const rows = d.rows.map((r) => ({ date: C.P(r.month), month: r.month, level: r.level }));
    const g = C.lineChart(el, {
      rows, series: [{ key: 'level', label: 'General price level', color: color(0) }], height: 240, zeroBase: false, area: true,
      fmt: (v) => (v == null ? '—' : d3.format('.0f')(v)), ariaLabel: 'General price level in Ethiopia, December 2016 = 100, by month',
      onClick: (r) => { S.ppTo = r.month; ['pp-to', 'pp-result', 'pp-note', 'pp-chart'].forEach((n) => dash.draw(n)); },
    });
    const p = ppPair();
    if (!g || !p) return;
    const xa = g.x(C.P(p.a.month)), xb = g.x(C.P(p.b.month));
    g.svg.insert('rect', ':first-child').attr('x', Math.min(xa, xb)).attr('width', Math.abs(xb - xa)).attr('y', g.top).attr('height', g.H - g.top - g.bottom)
      .attr('fill', 'var(--color-fg)').attr('fill-opacity', 0.05);
    [p.a, p.b].forEach((r) => {
      g.svg.append('circle').attr('cx', g.x(C.P(r.month))).attr('cy', g.y(r.level)).attr('r', 5).style('fill', color(0))
        .attr('stroke', 'var(--color-panel)').attr('stroke-width', 2).attr('pointer-events', 'none');
    });
  });

  // ---------------- table ----------------
  dash.draw('table', (tb) => {
    const n = nat();
    tb.replaceChildren();
    if (n.status !== 'ok') return;
    n.rows.slice().reverse().forEach((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = r.month;
      const td0 = document.createElement('td');
      td0.textContent = C.fmtMonth(r.date);
      tr.appendChild(td0);
      KEYS.forEach((k) => {
        const td = document.createElement('td');
        td.textContent = r[k] == null ? '—' : f1(r[k]);
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  });

  // ---------------- controls ----------------
  function syncSeg(group) {
    document.querySelectorAll(`.cpi-seg[data-group="${group}"] button`).forEach((b) => {
      let on;
      if (group === 'series') on = !!S.series[b.dataset.val];
      else if (group === 'range') on = S.range === b.dataset.val;
      else on = String(S[group]) === b.dataset.val;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  const REDRAW = {
    measure: ['explorer', 'explorer-brush', 'explorer-stats'],
    series: ['explorer'],
    range: ['explorer', 'explorer-brush', 'explorer-stats'],
    basketMetric: ['basket'],
    regionMetric: ['region-bars', 'region-grid'],
    groupMode: ['groups', 'group-chips', 'groups-simple'],
  };
  document.querySelectorAll('.cpi-seg[data-group]').forEach((seg) => {
    const group = seg.dataset.group;
    seg.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        const v = b.dataset.val;
        if (group === 'series') {
          const next = { ...S.series, [v]: !S.series[v] };
          if (!Object.values(next).some(Boolean)) return;
          S.series = next;
        } else if (group === 'range') { S.range = v; S.domain = null; }
        else S[group] = v;
        syncSeg(group);
        (REDRAW[group] || []).forEach((n) => dash.draw(n));
      });
    });
  });
  document.querySelectorAll('.cpi [data-ctl="events"]').forEach((cb) => cb.addEventListener('change', () => { S.events = cb.checked; dash.draw('explorer'); }));
  document.querySelectorAll('.cpi [data-ctl="heat"]').forEach((sel) => { sel.value = S.heat; sel.addEventListener('change', () => { S.heat = sel.value; dash.draw('heat'); }); });
  document.querySelectorAll('.cpi [data-ctl="amount"]').forEach((inp) => inp.addEventListener('input', () => {
    S.amount = Number(inp.value);
    dash.draw('pp-result'); dash.draw('pp-note');
  }));

  // play buttons
  function stopPlay(which) {
    clearInterval(S.timers[which]);
    S.timers[which] = null;
    document.querySelectorAll(`.cpi [data-play="${which}"]`).forEach((b) => { b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Play through months'); });
  }
  function startPlay(which) {
    const months = which === 'basket' ? basketMonths() : which === 'group' ? groupMonths() : regionMonths();
    if (months.length < 2) return;
    const idxKey = which === 'basket' ? 'basketIdx' : which === 'group' ? 'groupIdx' : 'regionIdx';
    if (S[idxKey] == null || S[idxKey] >= months.length - 1) S[idxKey] = -1;
    document.querySelectorAll(`.cpi [data-play="${which}"]`).forEach((b) => { b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', 'Pause'); });
    const step = () => {
      S[idxKey] += 1;
      if (S[idxKey] >= months.length - 1) { S[idxKey] = months.length - 1; stopPlay(which); }
      if (which === 'basket') ['basket', 'basket-month', 'basket-slider'].forEach((n) => dash.draw(n));
      else if (which === 'group') redrawGroupRace();
      else redrawRegions();
    };
    step();
    S.timers[which] = setInterval(step, which === 'group' ? 320 : S.playMs || 1400);
  }
  document.querySelectorAll('.cpi [data-play]').forEach((b) => b.addEventListener('click', () => {
    const w = b.dataset.play;
    if (S.timers[w]) stopPlay(w); else startPlay(w);
  }));

  // section links
  document.querySelectorAll('.cpi [data-jump]').forEach((a) => a.addEventListener('click', (ev) => {
    const id = a.dataset.jump;
    const target = document.getElementById(id);
    if (!target) return;
    ev.preventDefault();
    target.scrollIntoView({ behavior: C.motionOK() ? 'smooth' : 'auto', block: 'start' });
    dash.setLink(id);
  }));
  const h = (location.hash || '').slice(1);
  if (h && /^[a-z-]+$/.test(h) && !document.querySelector('[data-fit]')) { const t = document.getElementById(h); if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 300); }
})();
