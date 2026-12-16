// Executive summary tab (Milestone 3, DECISIONS #46): auto-written headline, Needs attention cards, six KPI tiles with MoM and
// YoY chips and sparklines, and five linked charts. Everything is read from the cross-filter store, so every click filters all of it.
import { TILES, change, show, value, type Change } from '../lib/metrics';
import { catLabel, money, monthLabel, tipHtml } from '../lib/format';
import { barView, css, mount, palette, type EOption, type Row } from '../lib/charts';
import { $, startPage } from '../lib/page';
import { L, LITE, type Acc, type Store } from '../lib/store';
import { shiftMonth, span, sumAcc } from '../lib/compare';
import { attention, attentionCfg, headline, type PairRow, type Snap } from '../lib/attention';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Fields of a `store.slices` row for the given months, as an attention.ts Snap. */
function liteSnap(a: Float64Array | undefined, ms: number[]): Snap {
  const s = (f: number): number => ms.reduce((t, m) => t + (a?.[m * LITE + f] ?? 0), 0);
  const ln = s(L.ln), dn = s(L.dn), rn = s(L.rn);
  return { rev: s(L.rev), ord: s(L.ord), late: ln ? s(L.lsum) / ln : null, ln, deliv: dn ? s(L.dsum) / dn : null, review: rn ? s(L.rsum) / rn : null };
}
const accSnap = (a: Acc): Snap => ({ rev: a.rev, ord: a.ord, late: a.ln ? a.lsum / a.ln : null, ln: a.ln, deliv: a.dn ? a.dsum / a.dn : null, review: a.rn ? a.rsum / a.rn : null });
const pctChange = (cur: number, prev: number): number | null => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

void startPage(['yoy', 'cat', 'ontime', 'pay', 'sellers'], (store: Store) => {
  const meta = store.data.meta;
  const months = meta.months.months;
  const partial = meta.months.partial;
  const cfg = attentionCfg(meta.attention);
  // This tab is always month-based: the compare toggle is hidden here and the period follows the month in view.
  store.setCompare('mom');

  const idxOf = (ym: string): number => months.indexOf(ym);
  const full = (ym: string): boolean => { const i = idxOf(ym); return i >= 0 && partial[i] === false; };
  const winIdx = months.map((_, i) => i).filter((i) => !partial[i]);
  const last12 = winIdx.slice(-12); // the two month-by-month charts show the latest 12 full months (CP, DECISIONS #47)
  const short = (i: number): string => { const ym = months[i] ?? ''; return `${MON[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(2, 4)}`; };
  const hasPay = store.data.cols.pay !== undefined && (meta.lookups.pay?.length ?? 0) > 0;
  const topN = Math.min(10, Math.max(0, meta.lookups.seller.length - 1)); // the last seller entry is "Other sellers"

  // Charts that are plain ECharts instances (the bar views come from barView).
  const yoyChart = mount($('c-yoy'));
  const catChart = mount($('c-cat'));
  const ontimeChart = mount($('c-ontime'));
  const payChart = mount($('c-pay'));
  const sellers = barView($('c-sellers'), store, 'month');
  let yoyYear = 0;
  let catRows: { code: number }[] = [];
  let payRows: { code: number }[] = [];
  // Line charts: a click anywhere in a month's column picks that month (not only on the dot).
  const monthClick = (chart: ReturnType<typeof mount>, grids: number, pick: (n: number) => number | undefined): void => {
    chart.getZr().on('click', (e: { offsetX: number; offsetY: number }) => {
      for (let g = 0; g < grids; g++) {
        const pt = [e.offsetX, e.offsetY];
        if (!chart.containPixel({ gridIndex: g }, pt)) continue;
        const n = chart.convertFromPixel({ xAxisIndex: g }, e.offsetX) as unknown as number;
        const i = pick(Math.round(n));
        if (i !== undefined && i >= 0) store.toggle('month', i);
        return;
      }
    });
  };
  monthClick(yoyChart, 1, (n) => idxOf(`${yoyYear}-${String(n + 1).padStart(2, '0')}`));
  catChart.on('click', (p) => { const r = catRows[(p as { dataIndex: number }).dataIndex]; if (r) store.toggle('cat', r.code); });
  payChart.on('click', (p) => { const r = payRows[(p as { dataIndex: number }).dataIndex]; if (r) store.toggle('pay', r.code); });
  monthClick(ontimeChart, 2, (n) => last12[n]);

  // Notes that replace a chart when its comparison does not exist (YoY needs a complete month a year earlier).
  const note = (id: string): HTMLElement => {
    const p = document.createElement('p');
    p.className = 'note nocmp'; p.hidden = true;
    $(`card-${id}`).appendChild(p);
    return p;
  };
  const noteYoy = note('yoy'), noteCat = note('cat'), notePay = note('pay');
  const showNote = (n: HTMLElement, chart: { clear(): void } | null, el: HTMLElement, text: string | null): void => {
    n.hidden = text === null;
    if (text !== null) { n.textContent = text; chart?.clear(); }
    el.style.visibility = text === null ? 'visible' : 'hidden';
  };

  // Tile shells and definitions.
  const keys = TILES;
  $('xtiles').innerHTML = keys.map((k) => {
    const m = meta.metrics[k];
    return `<div class="tile" id="x-${k}" title="${esc(m?.definition ?? '')}"><div class="tl">${esc(m?.label ?? k)}</div><div class="tv">–</div><div class="xchips"></div><svg class="spark" viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true"></svg><div class="xwarn"></div></div>`;
  }).join('');
  $('defs').innerHTML = keys.map((k) => `<dt>${esc(meta.metrics[k]?.label ?? k)}</dt><dd>${esc(meta.metrics[k]?.definition ?? '')}</dd>`).join('');

  const chip = (ch: Change | null, tag: string, why: string): string =>
    ch ? `<span class="xchip ${ch.tone}" title="${esc(why)}">${ch.text}<small>${tag}</small></span>` : `<span class="xchip na" title="${esc(why)}">${tag} n/a</span>`;

  function spark(svg: Element, ys: (number | null)[]): void {
    const pts = ys.map((y, i) => [i, y] as const).filter((p): p is readonly [number, number] => p[1] !== null);
    if (pts.length < 2) { svg.innerHTML = ''; return; }
    const lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1]));
    const x = (i: number): number => (i / Math.max(1, ys.length - 1)) * 118 + 1;
    const y = (v: number): number => (hi === lo ? 15 : 27 - ((v - lo) / (hi - lo)) * 24);
    const last = pts[pts.length - 1] as readonly [number, number];
    svg.innerHTML = `<polyline points="${pts.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/><circle cx="${x(last[0]).toFixed(1)}" cy="${y(last[1]).toFixed(1)}" r="2.2"/>`;
  }

  return (empty) => {
    const by = store.byValue('month');
    const monthAcc = (i: number): Acc | undefined => by.get(i);
    const accOf = (yms: string[]): Acc => sumAcc(yms.flatMap((ym) => { const a = monthAcc(idxOf(ym)); return a ? [a] : []; }));

    // The period in view (the clicked months, else the last full month) against the months before it and a year earlier.
    const cur = [...store.monthScope()].sort((a, b) => a - b).map((i) => months[i] as string);
    const k = Math.max(1, cur.length);
    const first = cur[0] ?? (meta.months.window?.[1] ?? months[months.length - 1] ?? '');
    const last = cur[cur.length - 1] ?? first;
    const prevYms = Array.from({ length: k }, (_, i) => shiftMonth(first, i - k));
    const yoyYms = cur.map((m) => shiftMonth(m, -12));
    const prevOk = prevYms.every(full), yoyOk = yoyYms.length > 0 && yoyYms.every(full);
    const curLabel = span(cur), prevLabel = span(prevYms), yoyLabel = span(yoyYms);
    const tag = k === 1 ? 'MoM' : 'vs prior';

    const curAcc = accOf(cur), prevAcc = prevOk ? accOf(prevYms) : null, yoyAcc = yoyOk ? accOf(yoyYms) : null;
    const tot = store.total();

    // Tiles with both chips and a sparkline of the last 12 complete months up to the period.
    const sparkIdx = winIdx.filter((i) => i <= idxOf(last)).slice(-12);
    const lateSeries = sparkIdx.map((i) => { const a = monthAcc(i); return a ? value('late_rate', a) : null; });
    let streak = 0;
    for (let i = lateSeries.length - 1; i > 0; i--) {
      const a = lateSeries[i], b = lateSeries[i - 1];
      if (a != null && b != null && a > b) streak++; else break;
    }
    for (const key of keys) {
      const el = $(`x-${key}`);
      const better = meta.metrics[key]?.better ?? 'higher';
      const now = value(key, tot);
      (el.querySelector('.tv') as HTMLElement).textContent = show(key, now);
      const m = prevAcc && !empty ? change(key, value(key, curAcc), value(key, prevAcc), better) : null;
      const y = yoyAcc && !empty ? change(key, value(key, curAcc), value(key, yoyAcc), better) : null;
      (el.querySelector('.xchips') as HTMLElement).innerHTML = empty ? '' :
        chip(m, tag, prevOk ? `${curLabel} vs ${prevLabel}` : `No complete month before ${curLabel} to compare with`) +
        chip(y, 'YoY', yoyOk ? `${curLabel} vs ${yoyLabel}` : `No complete month a year before ${curLabel} in the data`);
      spark(el.querySelector('.spark') as Element, empty ? [] : sparkIdx.map((i) => { const a = monthAcc(i); return a ? value(key, a) : null; }));
      (el.querySelector('.xwarn') as HTMLElement).textContent = key === 'late_rate' && streak >= 2 && !empty ? `⚠ rose ${streak} months running` : '';
    }

    // Slices: per category, state, seller and payment type, per month, under all filters except month and their own.
    const sl = store.slices(hasPay ? ['cat', 'state', 'seller', 'pay'] : ['cat', 'state', 'seller'], last12.concat(cur.map(idxOf), prevYms.map(idxOf), yoyYms.map(idxOf)).filter((i, n, a) => i >= 0 && a.indexOf(i) === n));
    const ix = (yms: string[]): number[] => yms.map(idxOf).filter((i) => i >= 0);
    const rowsFor = (key: 'cat' | 'state' | 'seller', names: string[], from: string[], label: (n: string) => string, skip?: (code: number) => boolean): (PairRow & { code: number })[] =>
      [...(sl.get(key) ?? [])].filter(([c]) => !skip?.(c)).map(([c, a]) => ({ code: c, label: label(names[c] ?? ''), cur: liteSnap(a, ix(cur)), prev: liteSnap(a, ix(from)) }));
    const other = meta.lookups.seller.length - 1;

    // Headline and Needs attention.
    const input = {
      cur: accSnap(curAcc), prev: prevAcc ? accSnap(prevAcc) : null, yoy: yoyAcc ? accSnap(yoyAcc) : null,
      curLabel, prevLabel, yoyLabel,
      states: prevOk ? rowsFor('state', store.names.state, prevYms, (n) => n) : [],
      cats: prevOk ? rowsFor('cat', store.names.cat, prevYms, (n) => catLabel(n)) : [],
      catsYoy: yoyOk ? rowsFor('cat', store.names.cat, yoyYms, (n) => catLabel(n)) : [],
      sellers: prevOk ? rowsFor('seller', store.names.seller, prevYms, (n) => n, (c) => c === other) : [],
      lateStreak: streak,
    };
    $('xs-head').textContent = headline(input, cfg, (v) => money(v, true));
    $('xs-sub').textContent = `Written by rules from the data, not by AI. ${store.hasFilter() ? 'Under the filters in the bar above. ' : ''}Click anything below to filter the whole page.`;
    const cards = attention(input, cfg);
    $('attn-sub').textContent = cards.length ? `${curLabel} against ${prevOk ? prevLabel : 'the prior period'}${yoyOk ? ` and ${yoyLabel}` : ''}.` : '';
    $('attn-list').innerHTML = cards.length === 0
      ? '<p class="note empty-inline">No orders match these filters.</p>'
      : cards.map((c) => `<div class="acard ${c.tone}"><span class="atag">${c.tone === 'good' ? 'GOOD NEWS' : c.tone.toUpperCase()}</span><b>${esc(c.title)}</b>${c.body ? `<p>${esc(c.body)}</p>` : ''}</div>`).join('');

    if (empty) { [noteYoy, noteCat, notePay].forEach((n) => { n.hidden = true; }); return; }
    const p = palette();
    const inScope = (i: number): boolean => store.monthScope().has(i);
    const axis = { axisLine: { lineStyle: { color: p.line } }, axisLabel: { color: p.mut }, splitLine: { lineStyle: { color: p.line } } };
    const tip = { backgroundColor: p.card, borderColor: p.line, textStyle: { color: p.ink }, confine: true };
    const sty = { animation: false };

    // 1. Revenue this year vs last year (January to the month in view).
    yoyYear = Number(last.slice(0, 4));
    const lastMonthNo = Number(last.slice(5, 7));
    const idxs = Array.from({ length: lastMonthNo }, (_, i) => `${yoyYear}-${String(i + 1).padStart(2, '0')}`);
    const revOf = (ym: string): number | null => { const a = monthAcc(idxOf(ym)); return a && full(ym) ? a.rev / 100 : null; };
    const thisY = idxs.map((ym) => { const a = monthAcc(idxOf(ym)); return a && a.ord > 0 ? a.rev / 100 : null; });
    const lastY = idxs.map((ym) => revOf(shiftMonth(ym, -12)));
    noteYoy.hidden = lastY.some((v) => v !== null);
    noteYoy.textContent = `No complete month a year before ${curLabel} in the data, so there is no last-year line.`;
    yoyChart.setOption({
      ...sty, grid: { left: 64, right: 20, top: 30, bottom: 28 },
      legend: { top: 0, right: 10, textStyle: { color: p.mut }, icon: 'roundRect' },
      tooltip: { trigger: 'axis', ...tip, formatter: (a: unknown) => {
        const i = (a as { dataIndex: number }[])[0]?.dataIndex ?? 0;
        const t = thisY[i], l = lastY[i];
        const ch = t != null && l != null ? pctChange(t, l) : null;
        return tipHtml(monthLabel(idxs[i] as string), [`This year ${t == null ? '–' : money(t)}`, `Last year ${l == null ? 'no complete month' : money(l)}${ch == null ? '' : ` (${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}%)`}`]);
      } },
      xAxis: { type: 'category', data: idxs.map((ym) => MON[Number(ym.slice(5, 7)) - 1]), ...axis, splitLine: { show: false } },
      yAxis: { type: 'value', ...axis, axisLabel: { color: p.mut, formatter: (v: number) => money(v, true) } },
      series: [
        { type: 'line', name: 'This year', data: thisY.map((v, i) => ({ value: v, symbolSize: inScope(idxOf(idxs[i] as string)) ? 11 : 6 })), symbol: 'circle', lineStyle: { color: p.s1, width: 2.5 }, itemStyle: { color: p.s1 } },
        { type: 'line', name: 'Last year', data: lastY, symbol: 'none', lineStyle: { color: p.mut, width: 2, type: 'dashed' }, itemStyle: { color: p.mut } },
      ],
    } as EOption, true);

    // 2. Revenue change by category, year over year.
    if (!yoyOk) showNote(noteCat, catChart, $('c-cat'), `Needs a complete ${yoyLabel}. Year over year is only available where the same month a year earlier is in the data.`);
    else {
      showNote(noteCat, null, $('c-cat'), null);
      const rows = rowsFor('cat', store.names.cat, yoyYms, (n) => catLabel(n))
        .filter((r) => r.prev.rev > 0 && r.cur.rev > 0).sort((a, b) => b.cur.rev - a.cur.rev).slice(0, 10)
        .map((r) => ({ ...r, change: pctChange(r.cur.rev, r.prev.rev) ?? 0 })).sort((a, b) => b.change - a.change);
      catRows = rows;
      const anyCat = store.hasFilter('cat');
      catChart.setOption({
        ...sty, grid: { left: 130, right: 56, top: 8, bottom: 22 },
        tooltip: { trigger: 'item', ...tip, formatter: (a: unknown) => {
          const r = rows[(a as { dataIndex: number }).dataIndex];
          return r ? tipHtml(r.label, [`${curLabel} ${money(r.cur.rev / 100, true)}`, `${yoyLabel} ${money(r.prev.rev / 100, true)}`, `Change ${r.change >= 0 ? '+' : '−'}${Math.abs(r.change).toFixed(1)}%`]) : '';
        } },
        xAxis: { type: 'value', ...axis, axisLabel: { color: p.mut, formatter: (v: number) => `${v}%` } },
        yAxis: { type: 'category', data: rows.map((r) => r.label), ...axis, splitLine: { show: false }, axisLabel: { color: p.mut, interval: 0 }, inverse: true },
        series: [{ type: 'bar', data: rows.map((r) => ({ value: Number(r.change.toFixed(1)), itemStyle: { color: r.change >= 0 ? css('--good') : css('--crit'), opacity: !anyCat || store.isSelected('cat', r.code) ? 1 : 0.3 } })),
          label: { show: true, position: 'right', color: p.mut, formatter: (a: { value: number }) => `${a.value >= 0 ? '+' : '−'}${Math.abs(a.value).toFixed(0)}%` } }],
      } as EOption, true);
    }

    // 3. On-time delivery rate and review score by month.
    const ot = last12.map((i) => { const a = monthAcc(i); return a && a.ln ? (1 - a.lsum / a.ln) * 100 : null; });
    const rv = last12.map((i) => { const a = monthAcc(i); return a && a.rn ? a.rsum / a.rn : null; });
    const dots = (v: (number | null)[]) => v.map((x, n) => ({ value: x, symbolSize: inScope(last12[n] as number) ? 10 : 5 }));
    const cx = (i: number) => ({ type: 'category' as const, gridIndex: i, data: last12.map(short), ...axis, splitLine: { show: false }, axisTick: { show: false }, axisLabel: { color: p.mut, interval: 0, rotate: 45, show: i === 1 } });
    ontimeChart.setOption({
      ...sty, axisPointer: { link: [{ xAxisIndex: 'all' }] },
      grid: [{ left: 52, right: 16, top: 26, height: 108 }, { left: 52, right: 16, top: 170, height: 78 }],
      title: [
        { text: 'On-time rate', left: 52, top: 0, textStyle: { fontSize: 12, color: p.s1 } },
        { text: 'Avg review score', left: 52, top: 144, textStyle: { fontSize: 12, color: p.s2 } },
      ],
      tooltip: { trigger: 'axis', ...tip, formatter: (a: unknown) => {
        const i = (a as { dataIndex: number }[])[0]?.dataIndex ?? 0, m = last12[i] ?? 0;
        return tipHtml(monthLabel(months[m] ?? ''), [`On time ${ot[i] == null ? '–' : `${(ot[i] as number).toFixed(1)}%`}`, `Avg review ${rv[i] == null ? '–' : (rv[i] as number).toFixed(2)}`]);
      } },
      xAxis: [cx(0), cx(1)],
      yAxis: [
        { type: 'value', scale: true, gridIndex: 0, ...axis, axisLabel: { color: p.mut, formatter: (v: number) => `${v.toFixed(0)}%` } },
        { type: 'value', scale: true, gridIndex: 1, ...axis, axisLabel: { color: p.mut, formatter: (v: number) => v.toFixed(2) } },
      ],
      series: [
        { type: 'line', name: 'On-time rate', xAxisIndex: 0, yAxisIndex: 0, data: dots(ot), symbol: 'circle', lineStyle: { color: p.s1, width: 2.5 }, itemStyle: { color: p.s1 } },
        { type: 'line', name: 'Avg review', xAxisIndex: 1, yAxisIndex: 1, data: dots(rv), symbol: 'circle', lineStyle: { color: p.s2, width: 2.5 }, itemStyle: { color: p.s2 } },
      ],
    } as EOption, true);

    // 4. Payment mix: share of orders by main payment type, this period vs a year earlier (else vs the prior period).
    if (!hasPay) showNote(notePay, payChart, $('c-pay'), 'Payment types are not in this data file. Rebuild it with "python -m etl build --kaggle".');
    else {
      const cmpYms = yoyOk ? yoyYms : prevOk ? prevYms : [], cmpLabel = yoyOk ? yoyLabel : prevLabel;
      showNote(notePay, null, $('c-pay'), null);
      const pt = sl.get('pay') ?? new Map<number, Float64Array>();
      const share = (yms: string[]): Map<number, number> => {
        const n = new Map([...pt].map(([c, a]) => [c, liteSnap(a, ix(yms)).ord]));
        const tot2 = [...n.values()].reduce((a, b) => a + b, 0);
        return new Map([...n].map(([c, v]) => [c, tot2 ? (v / tot2) * 100 : 0]));
      };
      const now = share(cur), was = cmpYms.length ? share(cmpYms) : new Map<number, number>();
      const rows = [...pt.keys()].filter((c) => (now.get(c) ?? 0) >= 0.5 || (was.get(c) ?? 0) >= 0.5).sort((a, b) => (now.get(b) ?? 0) - (now.get(a) ?? 0));
      payRows = rows.map((code) => ({ code }));
      const anyPay = store.hasFilter('pay');
      const fade = (c: number): number => (!anyPay || store.isSelected('pay', c) ? 1 : 0.3);
      payChart.setOption({
        ...sty, grid: { left: 100, right: 48, top: 30, bottom: 8 },
        legend: { top: 0, right: 10, textStyle: { color: p.mut }, icon: 'roundRect' },
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...tip, formatter: (a: unknown) => {
          const c = rows[(a as { dataIndex: number }[])[0]?.dataIndex ?? 0] ?? -1;
          const n = now.get(c) ?? 0, w = was.get(c);
          return tipHtml(catLabel(store.names.pay[c] ?? ''), [`${curLabel} ${n.toFixed(1)}%`, ...(cmpYms.length ? [`${cmpLabel} ${(w ?? 0).toFixed(1)}%`, `Shift ${n - (w ?? 0) >= 0 ? '+' : '−'}${Math.abs(n - (w ?? 0)).toFixed(1)} pp`] : [])]);
        } },
        xAxis: { type: 'value', ...axis, axisLabel: { color: p.mut, formatter: (v: number) => `${v}%` } },
        yAxis: { type: 'category', data: rows.map((c) => catLabel(store.names.pay[c] ?? '')), ...axis, splitLine: { show: false }, axisLabel: { color: p.mut, interval: 0 }, inverse: true },
        series: [
          { type: 'bar', name: curLabel, itemStyle: { color: p.s1 }, data: rows.map((c) => ({ value: Number((now.get(c) ?? 0).toFixed(1)), itemStyle: { color: p.s1, opacity: fade(c) } })), label: { show: true, position: 'right', color: p.mut, formatter: (a: { value: number }) => `${a.value.toFixed(0)}%` } },
          ...(cmpYms.length ? [{ type: 'bar', name: cmpLabel, itemStyle: { color: p.line }, data: rows.map((c) => ({ value: Number((was.get(c) ?? 0).toFixed(1)), itemStyle: { color: p.line, opacity: fade(c) } })) }] : []),
        ],
      } as EOption, true);
    }

    // 5. Share of revenue from the ten biggest sellers, by month.
    const sellerSl = sl.get('seller') ?? new Map<number, Float64Array>();
    const shareRows = last12.map((i): Row => {
      let all = 0, top = 0;
      for (const [c, a] of sellerSl) { const r = a[i * LITE + L.rev] ?? 0; all += r; if (c < topN) top += r; }
      const v = all > 0 ? (top / all) * 100 : null;
      return { code: i, label: short(i), value: v, tip: tipHtml(monthLabel(months[i] ?? ''), [v === null ? 'No orders' : `Top ${topN} sellers ${v.toFixed(1)}% of revenue`]) };
    });
    sellers.draw(shareRows, { fmt: (v) => `${v.toFixed(0)}%`, rotate: 45, bottom: 56 });
  };
});
