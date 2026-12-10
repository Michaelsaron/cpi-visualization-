// Values worked out from the ESS datasets. Each calc's function is self-contained so readers can check it.

dash.calc('headline', {
  inputs: ['national'],
  title: 'Latest month vs a year earlier',
  description: 'Latest published value of each national measure, the value 12 months earlier, and the change in percentage points.',
  fn: (national) => {
    const rows = national.filter((r) => r.yoy_general !== null && r.yoy_general !== '').slice().sort((a, b) => (a.month < b.month ? -1 : 1));
    if (!rows.length) return [];
    const last = rows[rows.length - 1];
    const [y, m] = last.month.split('-');
    const ago = rows.find((r) => r.month === (Number(y) - 1) + '-' + m + '-01');
    const measures = ['yoy_general', 'yoy_food', 'yoy_nonfood', 'mom_general', 'mma_general', 'mma_food', 'mma_nonfood'];
    return measures.map((k) => {
      const latest = last[k] === '' || last[k] == null ? null : Number(last[k]);
      const prev = !ago || ago[k] === '' || ago[k] == null ? null : Number(ago[k]);
      return { measure: k, month: last.month, latest, year_ago: prev, change: latest == null || prev == null ? null : Math.round((latest - prev) * 10) / 10 };
    });
  },
});

dash.calc('peaks', {
  inputs: ['national'],
  title: 'Highest year-on-year inflation since 2018',
  description: 'The month with the highest year-on-year rate for general, food and non-food prices.',
  fn: (national) => ['yoy_general', 'yoy_food', 'yoy_nonfood'].map((k) => {
    let best = null;
    national.forEach((r) => {
      if (r[k] === '' || r[k] == null) return;
      if (!best || Number(r[k]) > Number(best[k])) best = r;
    });
    return { measure: k, month: best ? best.month : null, value: best ? Number(best[k]) : null };
  }),
});

dash.calc('regional_yoy', {
  inputs: ['regional'],
  title: 'Regional inflation, year-on-year',
  description: 'Year-on-year % change of each region’s CPI, from the ESS regional index levels (December 2016 = 100).',
  fn: (regional) => {
    const byKey = new Map(regional.map((r) => [r.region + '|' + r.month, r]));
    const pct = (a, b) => (a === '' || b === '' || a == null || b == null ? null : Math.round((Number(a) / Number(b) - 1) * 1000) / 10);
    const out = [];
    regional.forEach((r) => {
      const [y, m] = r.month.split('-');
      const prev = byKey.get(r.region + '|' + (Number(y) - 1) + '-' + m + '-01');
      if (!prev) return;
      out.push({
        key: r.region + '|' + r.month, month: r.month, region: r.region,
        yoy_general: pct(r.index_general, prev.index_general),
        yoy_food: pct(r.index_food, prev.index_food),
        yoy_nonfood: pct(r.index_nonfood, prev.index_nonfood),
      });
    });
    return out;
  },
});

dash.calc('group_yoy', {
  inputs: ['groups'],
  title: 'Spending-group inflation, year-on-year',
  description: 'Year-on-year % change of each national spending-group index (December 2016 = 100).',
  fn: (groups) => {
    const byKey = new Map(groups.map((r) => [r.group + '|' + r.month, r]));
    const out = [];
    groups.forEach((r) => {
      const [y, m] = r.month.split('-');
      const prev = byKey.get(r.group + '|' + (Number(y) - 1) + '-' + m + '-01');
      if (!prev || r.index === '' || prev.index === '') return;
      out.push({ key: r.group + '|' + r.month, month: r.month, group: r.group, yoy: Math.round((Number(r.index) / Number(prev.index) - 1) * 1000) / 10 });
    });
    return out;
  },
});

dash.calc('contrib', {
  inputs: ['items'],
  title: 'Basket items with approximate contribution',
  description: 'ESS item weights and inflation rates, plus weight × year-on-year rate as an approximate contribution to headline inflation (percentage points).',
  fn: (items) => items.map((r) => ({
    key: r.month + '|' + r.item, month: r.month, item: r.item, level: r.level, division: r.division,
    weight: Number(r.weight), yoy: Number(r.yoy), mom: Number(r.mom),
    contribution: Math.round(Number(r.weight) * Number(r.yoy)) / 100,
  })),
});

dash.calc('price_level', {
  inputs: ['national', 'regional'],
  title: 'General price level (December 2016 = 100)',
  description: 'ESS national general index for the first 12 months, then carried forward with each month’s published year-on-year rate.',
  fn: (national, regional) => {
    const level = new Map();
    regional.filter((r) => r.region === 'Ethiopia').sort((a, b) => (a.month < b.month ? -1 : 1)).slice(0, 12)
      .forEach((r) => level.set(r.month, Number(r.index_general)));
    national.slice().sort((a, b) => (a.month < b.month ? -1 : 1)).forEach((r) => {
      if (level.has(r.month) || r.yoy_general === '' || r.yoy_general == null) return;
      const [y, m] = r.month.split('-');
      const prev = level.get((Number(y) - 1) + '-' + m + '-01');
      if (prev != null) level.set(r.month, prev * (1 + Number(r.yoy_general) / 100));
    });
    return [...level.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([month, v]) => ({ month, level: Math.round(v * 10) / 10 }));
  },
});
