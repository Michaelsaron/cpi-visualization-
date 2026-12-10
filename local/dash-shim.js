// Local stand-in for the dashboard runtime: loads the CSVs from ../data,
// runs the calcs and the page's drawings. Same API the page code uses.
(function () {
  const FILES = {
    national: 'data/national.csv',
    regional: 'data/regional.csv',
    groups: 'data/groups.csv',
    items: 'data/items.csv',
  };
  const sources = {};   // id -> {status, data, message}
  const calcs = {};     // id -> {inputs, fn, result, key}
  const draws = {};     // name -> fn | {mount, update, unmount}
  const made = new WeakMap();
  let started = false;

  Object.keys(FILES).forEach((id) => { sources[id] = { status: 'loading', data: [] }; });

  function calcData(id) {
    const c = calcs[id];
    const ins = c.inputs.map((i) => dash.data(i));
    const bad = ins.find((d) => d.status !== 'ok');
    if (bad) return { status: bad.status, data: null };
    const key = ins.map((d) => d.data);
    if (!c.key || c.key.some((k, i) => k !== key[i])) {
      try { c.result = c.fn(...key); c.err = null; } catch (e) { c.err = e; console.error('calc ' + id, e); }
      c.key = key;
    }
    return c.err ? { status: 'error', data: null, message: String(c.err) } : { status: 'ok', data: c.result };
  }

  function runDraw(name) {
    const d = draws[name];
    if (!d) return;
    document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
      try {
        if (typeof d === 'function') d(el);
        else {
          if (!made.has(el)) { el.replaceChildren(); made.set(el, d.mount ? d.mount(el) : undefined); }
          if (d.update) d.update(el, made.get(el));
        }
      } catch (e) { console.error('drawing ' + name, e); }
    });
  }
  const runAll = () => Object.keys(draws).forEach(runDraw);

  window.dash = {
    colors: ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)'],
    data(id) {
      if (calcs[id]) return calcData(id);
      return sources[id] || { status: 'missing', data: [] };
    },
    calc(id, spec) { calcs[id] = { inputs: spec.inputs || [], fn: spec.fn }; },
    loader() {},
    draw(name, fn) {
      if (fn === undefined) { if (started) runDraw(name); return; }
      draws[name] = fn;
    },
    onData(fn) { (window.__dashOnData = window.__dashOnData || []).push(fn); },
    params: () => ({}), setParams() {}, resetParams() {},
    refresh() {},
    redrawAll() { if (started) rerender(); },
    setLink(id) { history.replaceState(null, '', '#' + id); },
  };

  function rerender() { runAll(); (window.__dashOnData || []).forEach((f) => { try { f(); } catch (e) { console.error(e); } }); }

  window.addEventListener('DOMContentLoaded', () => {
    started = true;
    rerender(); // loading state
    Promise.all(Object.entries(FILES).map(([id, url]) =>
      fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.text(); })
        .then((t) => { sources[id] = { status: 'ok', data: d3.csvParse(t) }; })
        .catch((e) => { sources[id] = { status: 'error', data: [], message: String(e) }; console.error(e); })))
      .then(rerender);
    let w = window.innerWidth, h = window.innerHeight, timer;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (window.innerWidth !== w || window.innerHeight !== h) { w = window.innerWidth; h = window.innerHeight; rerender(); }
      }, 150);
    });
  });
})();
