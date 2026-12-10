// Drawing helpers shared by the page's drawings. Everything here writes only inside the element it is given.
window.CPIC = (function () {
  const P = d3.utcParse('%Y-%m-%d');
  const fmtMonth = d3.utcFormat('%b %Y');
  const fmtShort = d3.utcFormat("%b '%y");
  const motionOK = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
  const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
  const pct = (v, d = 1) => (v == null ? '—' : d3.format('.' + d + 'f')(v) + '%');
  const signed = (v, d = 1) => (v == null ? '—' : (v > 0 ? '+' : '') + d3.format('.' + d + 'f')(v));
  const caches = {};
  let uid = 0;
  // Inside an element marked data-fit (the full-screen slides), charts fill the height they are given.
  const fit = (el) => !!(el.closest && el.closest('[data-fit]'));
  const fitH = (el, def, min) => (fit(el) ? Math.max(min || 160, el.clientHeight) : def);

  function rows(id, map) {
    const d = dash.data(id);
    if (d.status !== 'ok' || !Array.isArray(d.data)) return { status: d.status, rows: [] };
    const c = caches[id];
    if (c && c.src === d.data) return { status: 'ok', rows: c.rows };
    const out = map ? d.data.map(map) : d.data;
    caches[id] = { src: d.data, rows: out };
    return { status: 'ok', rows: out };
  }

  function message(el, status, text) {
    el.replaceChildren();
    if (status === 'loading') return;
    el.classList.remove('dash-skeleton');
    const div = document.createElement('div');
    div.className = 'cpi-msg';
    div.textContent = text || (status === 'error' ? 'This chart could not load its data.' : '—');
    el.appendChild(div);
  }

  function makeTip(el) {
    const t = document.createElement('div');
    t.className = 'cpi-tip';
    t.setAttribute('role', 'status');
    el.appendChild(t);
    return t;
  }
  function showTip(el, t, x, y, title, items) {
    t.replaceChildren();
    const h = document.createElement('div');
    h.className = 'cpi-tip-title';
    h.textContent = title;
    t.appendChild(h);
    items.forEach((r) => {
      const row = document.createElement('div');
      row.className = 'cpi-tip-row';
      const k = document.createElement('i');
      k.className = 'cpi-tip-key';
      k.style.background = r.color || 'var(--cds-chart-muted)';
      const b = document.createElement('b');
      b.textContent = r.value;
      const s = document.createElement('span');
      s.textContent = r.label;
      row.append(k, b, s);
      t.appendChild(row);
    });
    t.classList.add('is-on');
    const W = el.clientWidth, Hh = el.clientHeight;
    const tw = t.offsetWidth, th = t.offsetHeight;
    let left = x + 16;
    if (left + tw > W) left = x - 16 - tw;
    if (left < 0) left = Math.max(0, Math.min(W - tw, x - tw / 2));
    let top = y - th / 2;
    top = Math.max(0, Math.min(top, Hh - th));
    t.style.left = left + 'px';
    t.style.top = top + 'px';
  }
  const hideTip = (t) => t.classList.remove('is-on');

  function textWidth(svg, cls, strings) {
    const g = svg.append('g').attr('class', cls);
    let w = 0;
    strings.forEach((s) => { const n = g.append('text').text(s).node(); w = Math.max(w, n.getComputedTextLength()); });
    g.remove();
    return w;
  }

  // ---------- multi-series line chart with crosshair tooltip ----------
  function lineChart(el, o) {
    el.replaceChildren();
    el.classList.remove('dash-skeleton');
    const W = Math.max(260, el.clientWidth);
    const H = fit(el) ? Math.max(220, el.clientHeight) : (o.height || (W < 560 ? 280 : 360));
    const id = 'cpi-lc' + (++uid);
    const reveal = o.reveal && motionOK() ? o.reveal : 0;
    const rise = !reveal && o.rise && motionOK() ? o.rise : 0;
    const prev = el.__lc || null;
    const data = o.domain ? o.rows.filter((r) => r.date >= o.domain[0] && r.date <= o.domain[1]) : o.rows;
    const series = o.series.filter((s) => data.some((r) => r[s.key] != null));
    const main = series.filter((s) => !s.muted);
    if (!data.length || !series.length) { message(el, 'empty', o.emptyText || 'Nothing to show for this selection.'); return null; }
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.ariaLabel || 'Line chart');
    const vals = [];
    data.forEach((r) => series.forEach((s) => { if (r[s.key] != null) vals.push(r[s.key]); }));
    let lo = Math.min(o.zeroBase === false ? d3.min(vals) : 0, d3.min(vals));
    let hi = d3.max(vals);
    const pad = (hi - lo) * 0.06 || 1;
    if (o.zeroBase === false) lo -= pad;
    hi += pad;
    const y = d3.scaleLinear().domain([lo, hi]).nice();
    const yTicks = y.ticks(W < 560 ? 4 : Math.max(5, Math.min(9, Math.round(H / 80))));
    const showEvents = o.events && o.events.length && W >= 420;
    const top = showEvents ? 38 : 12, bottom = 26;
    const left = Math.ceil(textWidth(svg, 'cpi-axis', yTicks.map(o.fmt))) + 12;
    const endLabels = main.length <= 4 && W >= 480 ? main.map((s) => {
      let r = null;
      for (let i = data.length - 1; i >= 0; i--) if (data[i][s.key] != null) { r = data[i]; break; }
      return { s, r, text: o.fmt(r[s.key]) };
    }) : [];
    const right = endLabels.length ? Math.ceil(textWidth(svg, 'cpi-label', endLabels.map((e) => e.text))) + 14 : 12;
    const x = d3.scaleUtc().domain(d3.extent(data, (d) => d.date)).range([left, W - right]);
    y.range([H - bottom, top]);
    const spanYears = (x.domain()[1] - x.domain()[0]) / 3.156e10;
    const xFmt = spanYears < 2.2 ? fmtShort : d3.utcFormat('%Y');
    const xTicks = spanYears < 2.2 ? x.ticks(Math.max(2, Math.floor((W - left - right) / 80))) : x.ticks(d3.utcYear.every(spanYears > 5 && W < 560 ? 2 : 1));

    svg.append('g').attr('class', 'cpi-grid').attr('transform', `translate(${left},0)`)
      .call(d3.axisLeft(y).tickValues(yTicks).tickSize(-(W - left - right)).tickFormat(''));
    svg.append('g').attr('class', 'cpi-axis').attr('transform', `translate(${left},0)`)
      .call(d3.axisLeft(y).tickValues(yTicks).tickSize(0).tickPadding(8).tickFormat(o.fmt)).call((g) => g.select('.domain').remove());
    svg.append('g').attr('class', 'cpi-axis').attr('transform', `translate(0,${H - bottom})`)
      .call(d3.axisBottom(x).tickValues(xTicks).tickSize(4).tickFormat(xFmt));
    if (y.domain()[0] < 0) svg.append('line').attr('x1', left).attr('x2', W - right).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', 'var(--cds-chart-reference)');

    if (showEvents) {
      const ev = o.events.filter((e) => e.date >= x.domain()[0] && e.date <= x.domain()[1]);
      const g = svg.append('g');
      ev.forEach((e, i) => {
        const gx = x(e.date);
        const eg = g.append('g').attr('class', 'cpi-event');
        eg.append('line').attr('x1', gx).attr('x2', gx).attr('y1', i % 2 ? 26 : 14).attr('y2', H - bottom);
        const t = eg.append('text').attr('x', gx).attr('y', i % 2 ? 22 : 10).text(e.label);
        const tw = t.node().getComputedTextLength();
        t.attr('text-anchor', gx + tw / 2 > W - 4 ? 'end' : gx - tw / 2 < left ? 'start' : 'middle');
      });
    }

    const lineG = svg.append('g');
    const defs = svg.append('defs');
    let clip = null;
    if (reveal) {
      clip = defs.append('clipPath').attr('id', id + '-clip').append('rect').attr('x', left - 4).attr('y', 0).attr('width', 0).attr('height', H);
      lineG.attr('clip-path', `url(#${id}-clip)`);
    }
    // Each series as pixel points, so lines can rise from the baseline or morph from where they were last drawn.
    const ptsOf = (s) => data.map((d) => (d[s.key] == null ? null : [x(d.date), y(d[s.key])]));
    const lineP = d3.line().defined((p) => p != null);
    const areaP = d3.area().defined((p) => p != null).x((p) => p[0]).y0(y.range()[0]).y1((p) => p[1]);
    const zeroY = y(Math.max(y.domain()[0], Math.min(0, y.domain()[1])));
    const moving = [];
    const order = series.filter((s) => s.muted).concat(main);
    const next = {};
    const plan = (s, sel, gen) => {
      const to = ptsOf(s);
      next[s.label] = new Map(data.map((d, i) => [+d.date, to[i]]));
      sel.attr('d', gen(to));
      if (rise) moving.push({ sel, gen, to, from: to.map((p) => p && [p[0], zeroY]), wave: true });
      else if (o.morph && prev && prev[s.label] && motionOK()) {
        const pm = prev[s.label];
        // pure up/down movement: keep each point's new x; months the old chart lacked start from the nearest old value
        const ys = data.map((d) => { const q = pm.get(+d.date); return q ? q[1] : null; });
        let lastY = null;
        for (let i = 0; i < ys.length; i++) { if (ys[i] != null) lastY = ys[i]; else if (lastY != null) ys[i] = lastY; }
        lastY = null;
        for (let i = ys.length - 1; i >= 0; i--) { if (ys[i] != null) lastY = ys[i]; else ys[i] = lastY != null ? lastY : zeroY; }
        const from = to.map((p, i) => p && [p[0], ys[i]]);
        if (from.some((f, i) => f && to[i] && (Math.abs(f[1] - to[i][1]) > 0.5))) moving.push({ sel, gen, to, from, wave: false });
      }
    };
    // soft gradient under each highlighted line
    if (o.area && main.length <= 3) {
      main.forEach((s, k) => {
        const lg = defs.append('linearGradient').attr('id', `${id}-a${k}`).attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
        lg.append('stop').attr('offset', 0).style('stop-color', s.color).style('stop-opacity', main.length === 1 ? 0.34 : 0.2);
        lg.append('stop').attr('offset', 1).style('stop-color', s.color).style('stop-opacity', 0);
        plan(s, lineG.append('path').attr('class', 'cpi-area').attr('fill', `url(#${id}-a${k})`), areaP);
      });
    }
    const paths = order.map((s) => {
      const p = lineG.append('path')
        .attr('class', s.muted ? 'cpi-line cpi-line--muted' : 'cpi-line')
        .attr('fill', 'none').attr('stroke-width', s.muted ? 1.25 : 2).attr('stroke-dasharray', s.dashed ? '5 4' : null).attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round')
        .style('stroke', s.muted ? 'var(--cds-chart-muted)' : s.color).style('color', s.muted ? null : s.color);
      plan(s, p, lineP);
      return p;
    });
    el.__lc = next;
    const moveMs = rise || o.morphMs || 2800;
    if (moving.length) {
      // a wave runs left to right: every point travels up or down to its value, overshooting a little before it settles
      const n = Math.max(1, data.length - 1), spread = 0.7;
      const back = d3.easeBackOut.overshoot(1.4);
      moving.forEach((m) => {
        m.sel.attr('d', m.gen(m.from)).transition().duration(moveMs).ease(d3.easeLinear)
          .attrTween('d', () => (t) => m.gen(m.to.map((p, i) => {
            if (!p) return null;
            const f = m.from[i] || p;
            let k = m.wave ? Math.max(0, Math.min(1, t * (1 + spread) - spread * (i / n))) : t;
            k = m.wave ? back(k) : d3.easeCubicInOut(k);
            return [f[0] + (p[0] - f[0]) * k, f[1] + (p[1] - f[1]) * k];
          })));
      });
    }
    if (o.animate && !reveal && !moving.length && motionOK()) {
      paths.filter((p, i) => !order[i].dashed).forEach((p) => {
        const L = p.node().getTotalLength();
        p.attr('stroke-dasharray', `${L} ${L}`).attr('stroke-dashoffset', L)
          .transition().duration(1100).ease(d3.easeCubicOut).attr('stroke-dashoffset', 0)
          .on('end', function () { d3.select(this).attr('stroke-dasharray', null); });
      });
    }

    const bis = d3.bisector((d) => d.date).center;
    const endG = svg.append('g');
    if (endLabels.length) {
      const gap = fit(el) ? 20 : 14;
      const items = endLabels.map((e) => ({ ...e, y: y(e.r[e.s.key]) })).sort((a, b) => a.y - b.y);
      for (let i = 1; i < items.length; i++) if (items[i].y - items[i - 1].y < gap) items[i].y = items[i - 1].y + gap;
      items.forEach((e) => {
        endG.append('circle').attr('class', 'cpi-halo').attr('cx', x(e.r.date)).attr('cy', y(e.r[e.s.key])).attr('r', 5).style('fill', e.s.color);
        endG.append('circle').attr('cx', x(e.r.date)).attr('cy', y(e.r[e.s.key])).attr('r', 3.5).style('fill', e.s.color)
          .attr('stroke', 'var(--color-panel)').attr('stroke-width', 2);
        endG.append('text').attr('class', 'cpi-label cpi-endval').attr('x', W - right + 8).attr('y', e.y).attr('dy', '0.32em').text(e.text);
      });
    }

    if (moving.length) { endG.attr('opacity', 0).transition().delay(moveMs * 0.85).duration(700).attr('opacity', 1); }

    // playhead: the lines draw themselves through time while a cursor reads out the month and values
    if (reveal) {
      endG.attr('opacity', 0);
      const plotW = W - right - left;
      const head = svg.append('g').attr('pointer-events', 'none');
      const hl = head.append('line').attr('class', 'cpi-playhead').attr('y1', top).attr('y2', H - bottom);
      const hdate = head.append('text').attr('class', 'cpi-playdate').attr('y', top + 6).attr('dy', '0.9em');
      const hdots = main.map((s) => head.append('circle').attr('r', 6).style('fill', s.color).attr('stroke', 'var(--color-panel)').attr('stroke-width', 2.5));
      const hvals = main.map(() => head.append('text').attr('class', 'cpi-playval').attr('dy', '0.32em'));
      const bisL = d3.bisector((d) => d.date).left;
      const valAt = (key, dt) => {
        const i = Math.max(1, Math.min(data.length - 1, bisL(data, dt)));
        const a = data[i - 1], b = data[i];
        if (a[key] == null) return b[key];
        if (b[key] == null) return a[key];
        const t = Math.max(0, Math.min(1, (dt - a.date) / (b.date - a.date || 1)));
        return a[key] + (b[key] - a[key]) * t;
      };
      const place = (px) => {
        const dt = x.invert(px);
        hl.attr('x1', px).attr('x2', px);
        const near = data[bis(data, dt)];
        hdate.attr('x', px > left + 170 ? px - 10 : px + 10).attr('text-anchor', px > left + 170 ? 'end' : 'start').text(fmtMonth(near.date));
        const pts = main.map((s, k) => ({ k, v: valAt(s.key, dt) })).filter((p) => p.v != null).map((p) => ({ ...p, y: y(p.v) }));
        hdots.forEach((d) => d.style('display', 'none'));
        hvals.forEach((t) => t.style('display', 'none'));
        pts.forEach((p) => hdots[p.k].style('display', null).attr('cx', px).attr('cy', p.y));
        const lab = pts.slice().sort((a, b) => a.y - b.y);
        for (let i = 1; i < lab.length; i++) if (lab[i].y - lab[i - 1].y < 18) lab[i].y = lab[i - 1].y + 18;
        const flip = px > W - right - 70;
        lab.forEach((p) => hvals[p.k].style('display', null).attr('x', flip ? px - 12 : px + 12).attr('text-anchor', flip ? 'end' : 'start').attr('y', p.y).text(o.fmt(p.v)));
      };
      place(left);
      clip.transition().duration(reveal).ease(d3.easeSinInOut)
        .attrTween('width', () => (t) => { place(left + t * plotW); return t * (plotW + 8); })
        .on('end', () => {
          lineG.attr('clip-path', null);
          head.transition().duration(450).attr('opacity', 0).remove();
          endG.transition().duration(600).attr('opacity', 1);
        });
    }

    // hover layer
    const tip = makeTip(el);
    const cross = svg.append('line').attr('y1', top).attr('y2', H - bottom).attr('stroke', 'var(--cds-chart-axis)').style('display', 'none');
    const dots = main.map((s) => svg.append('circle').attr('r', 4.5).style('fill', s.color).attr('stroke', 'var(--color-panel)').attr('stroke-width', 2).style('display', 'none'));
    let cur = data.length - 1;
    const show = (i) => {
      cur = Math.max(0, Math.min(data.length - 1, i));
      const d = data[cur];
      const cx = x(d.date);
      cross.attr('x1', cx).attr('x2', cx).style('display', null);
      main.forEach((s, k) => {
        if (d[s.key] == null) dots[k].style('display', 'none');
        else dots[k].attr('cx', cx).attr('cy', y(d[s.key])).style('display', null);
      });
      const ys = main.filter((s) => d[s.key] != null).map((s) => y(d[s.key]));
      showTip(el, tip, cx, ys.length ? d3.mean(ys) : H / 2, (o.tipTitle || fmtMonth)(d.date),
        main.map((s) => ({ color: s.color, value: o.fmt(d[s.key]), label: s.label })).concat(o.tipExtra ? o.tipExtra(d) : []));
    };
    const hide = () => { cross.style('display', 'none'); dots.forEach((dd) => dd.style('display', 'none')); hideTip(tip); };
    svg.append('rect').attr('x', left).attr('y', top).attr('width', Math.max(1, W - left - right)).attr('height', H - top - bottom)
      .attr('fill', 'transparent').style('cursor', 'crosshair')
      .on('pointermove', (ev) => show(bis(data, x.invert(d3.pointer(ev)[0]))))
      .on('pointerleave', hide)
      .on('click', (ev) => { if (o.onClick) o.onClick(data[bis(data, x.invert(d3.pointer(ev)[0]))]); });
    svg.attr('tabindex', 0)
      .on('focus', () => show(cur))
      .on('blur', hide)
      .on('keydown', (ev) => {
        if (ev.key === 'ArrowLeft') { show(cur - 1); ev.preventDefault(); }
        if (ev.key === 'ArrowRight') { show(cur + 1); ev.preventDefault(); }
      });
    return { x, y, svg, left, right, top, bottom, W, H };
  }

  // ---------- sparkline ----------
  function spark(el, data, key, color, fmt) {
    el.replaceChildren();
    const W = Math.max(120, el.clientWidth), H = fitH(el, 40, 40);
    const pts = data.filter((r) => r[key] != null);
    if (!pts.length) return;
    const x = d3.scaleUtc().domain(d3.extent(pts, (d) => d.date)).range([2, W - 6]);
    const ext = d3.extent(pts, (d) => d[key]);
    const y = d3.scaleLinear().domain([Math.min(0, ext[0]), ext[1]]).range([H - 3, 5]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', `Last ${pts.length} months, from ${fmt(pts[0][key])} to ${fmt(pts[pts.length - 1][key])}`);
    if (fit(el)) {
      const gid = 'cpi-sp' + (++uid);
      const lg = svg.append('defs').append('linearGradient').attr('id', gid).attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
      lg.append('stop').attr('offset', 0).style('stop-color', color).style('stop-opacity', 0.3);
      lg.append('stop').attr('offset', 1).style('stop-color', color).style('stop-opacity', 0);
      svg.append('path').datum(pts).attr('class', 'cpi-area').attr('fill', `url(#${gid})`).attr('d', d3.area().x((d) => x(d.date)).y0(H).y1((d) => y(d[key])));
    }
    svg.append('path').datum(pts).attr('class', 'cpi-line').style('color', color).attr('fill', 'none').attr('stroke-width', 2).attr('stroke-linejoin', 'round').style('stroke', color)
      .attr('d', d3.line().x((d) => x(d.date)).y((d) => y(d[key])));
    const l = pts[pts.length - 1];
    svg.append('circle').attr('class', 'cpi-halo').attr('cx', x(l.date)).attr('cy', y(l[key])).attr('r', 4).style('fill', color);
    svg.append('circle').attr('cx', x(l.date)).attr('cy', y(l[key])).attr('r', 3.5).style('fill', color).attr('stroke', 'var(--color-panel)').attr('stroke-width', 2);
    const tip = makeTip(el);
    const dot = svg.append('circle').attr('r', 3.5).style('fill', color).style('display', 'none');
    const bis = d3.bisector((d) => d.date).center;
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const d = pts[bis(pts, x.invert(d3.pointer(ev)[0]))];
        dot.attr('cx', x(d.date)).attr('cy', y(d[key])).style('display', null);
        showTip(el, tip, x(d.date), y(d[key]) - 20, fmtMonth(d.date), [{ color, value: fmt(d[key]), label: '' }]);
      })
      .on('pointerleave', () => { dot.style('display', 'none'); hideTip(tip); });
  }

  // ---------- color scales ----------
  // Ramps come from CSS variables (--heat-0..4, --div-neg/mid/pos) when the page defines them.
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const ramp = (names, fallback) => { const v = names.map(cssVar); return v.every(Boolean) ? v : fallback; };
  const seq = (max) => d3.scaleSequential(d3.interpolateRgbBasis(ramp(['--heat-0', '--heat-1', '--heat-2', '--heat-3', '--heat-4'],
    ['#ffffb2', '#fecc5c', '#fd8d3c', '#f03b20', '#bd0026']))).domain([0, max]).clamp(true);
  const div = (m) => { const [a, b, c] = ramp(['--div-neg', '--div-mid', '--div-pos'], ['#2166ac', '#f0f0f0', '#b2182b']);
    return d3.scaleDiverging(d3.interpolateRgbBasis([a, b, c])).domain([-m, 0, m]).clamp(true); };
  const lum = (c) => { const r = d3.rgb(c); return [r.r, r.g, r.b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); };
  const ink = (c) => { const L = lum(c); return (L + 0.05) / 0.0605 >= 1.05 / (L + 0.05) ? '#1b1b1b' : '#ffffff'; };

  function gradientLegend(svg, x0, y0, w, scale, fmt, ticks, id) {
    const defs = svg.append('defs');
    const grad = defs.append('linearGradient').attr('id', id);
    const [a, b] = [scale.domain()[0], scale.domain()[scale.domain().length - 1]];
    d3.range(0, 1.0001, 0.1).forEach((t) => grad.append('stop').attr('offset', t).attr('stop-color', scale(a + (b - a) * t)));
    svg.append('rect').attr('x', x0).attr('y', y0).attr('width', w).attr('height', 8).attr('rx', 4).attr('fill', `url(#${id})`);
    const lx = d3.scaleLinear().domain([a, b]).range([x0, x0 + w]);
    ticks.forEach((t) => svg.append('text').attr('class', 'cpi-label--muted').attr('x', lx(t)).attr('y', y0 + 22).attr('text-anchor', 'middle').text(fmt(t)));
  }

  return { fit, fitH, P, fmtMonth, fmtShort, num, pct, signed, rows, message, makeTip, showTip, hideTip, textWidth, lineChart, spark, seq, div, ink, gradientLegend, motionOK };
})();
