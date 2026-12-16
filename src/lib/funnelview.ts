// Order funnel view, used by the Operations tab (DECISIONS #23, #24, #30, #31): every order is followed for 30 days after purchase. Ordered, Approved,
// Shipped, Delivered (= closed won) count only what happened inside the window; lost and still-open orders sit on the side.
import { int, monthLabel, pct, rate } from './format';
import { mount, palette, type EOption } from './charts';
import { $ } from './page';
import type { Acc, Store } from './store';

const MIN_W = 18; // narrowest trapezoid edge, % of the funnel width, so small steps stay readable
const counts = (a: Acc): number[] => [a.wn, a.wap, a.wsh, a.wwon];
const sum = (xs: number[]): number => xs.reduce((x, y) => x + y, 0);

export function funnelView(store: Store): (empty: boolean) => void {
  const meta = store.data.meta;
  const months = meta.months.months;
  const win = meta.funnel?.window_days ?? 30;
  const shown = months.map((_, i) => i);
  const steps = [`Ordered`, `Approved`, `Shipped`, `Delivered`];
  const timed = store.data.cols.appr !== undefined;
  document.querySelectorAll<HTMLElement>('[data-win]').forEach((e) => { e.textContent = String(win); });
  $('no-timing').hidden = timed;
  const trend = mount($('c-trend'));
  trend.on('click', (p) => store.toggle('month', (p as { dataIndex: number }).dataIndex));
  const table = $('mtable');
  table.addEventListener('click', (e) => {
    const tr = (e.target as HTMLElement).closest('tr[data-code]') as HTMLElement | null;
    if (tr) store.toggle('month', Number(tr.dataset.code));
  });
  table.addEventListener('keydown', (e) => { if (e.key === 'Enter') (e.target as HTMLElement).click(); });

  function drawFunnel(t: Acc): void {
    const c = counts(t);
    const sel = [...store.monthScope()].sort((a, b) => a - b);
    $('fun-title').textContent = sel.length
      ? `Orders placed in ${sel.length > 3 ? `${monthLabel(months[sel[0] as number] ?? '')} to ${monthLabel(months[sel[sel.length - 1] as number] ?? '')}` : sel.map((i) => monthLabel(months[i] ?? '')).join(', ')}, followed for ${win} days`
      : `All orders in view, followed for ${win} days`;
    const w = c.map((v) => Math.max(MIN_W, (rate(v, t.wn) ?? 0) * 100));
    const lost = sum(t.wlost), open = sum(t.wopen);
    const rows = steps.map((name, i) => {
      const top = i === 0 ? 100 : (w[i - 1] as number), bot = w[i] as number;
      const l = (100 - top) / 2, r = 100 - l, bl = (100 - bot) / 2, br = 100 - bl;
      const side = i < 3
        ? `<div class="drop lost"><b>${int(t.wlost[i] as number)}</b><span>${pct(rate(t.wlost[i] as number, t.wn) ?? 0)} of ordered</span></div>`
          + `<div class="drop open"><b>${int(t.wopen[i] as number)}</b><span>${pct(rate(t.wopen[i] as number, t.wn) ?? 0)} of ordered</span></div>`
        : `<div class="drop lost tot"><b>${int(lost)}</b><span>${pct(rate(lost, t.wn) ?? 0)} in total</span></div>`
          + `<div class="drop open tot"><b>${int(open)}</b><span>${pct(rate(open, t.wn) ?? 0)} in total${t.wlate ? ` · ${int(t.wlate)} delivered after day ${win}` : ''}</span></div>`;
      return `<div class="frow"><div class="fname">${name}${i === 3 ? '<small>closed won</small>' : ''}</div>`
        + `<div class="ftrap"><div class="shape" style="background:var(${i === 3 ? '--s3' : '--s1'});clip-path:polygon(${l}% 0,${r}% 0,${br}% 100%,${bl}% 100%)"></div>`
        + `<div class="ftxt"><b>${i === 0 ? int(c[0] as number) : pct(rate(c[i] as number, t.wn) ?? 0)}</b>`
        + (i === 0 ? '<small>orders placed</small>' : `<small>of ordered</small><small>${int(c[i] as number)} orders</small>`)
        + `</div></div>`
        + `<div class="fside">${side}</div></div>`;
    }).join('');
    $('funnel').innerHTML = `<div class="frow fhead"><div></div><div>Orders that reached each step within ${win} days of purchase</div>`
      + `<div class="fside"><div>Lost<small>canceled or unavailable</small></div><div>Still open at day ${win}<small>not delivered, not lost</small></div></div></div>${rows}`
      + `<p class="mut sm fnote">Right-hand columns: orders that stopped before the step on that row (Delivered row: totals).</p>`;
    $('recon').textContent = `${int(t.wwon)} delivered + ${int(lost)} lost + ${int(open)} still open = ${int(t.wwon + lost + open)} orders followed for ${win} days.`
      + (t.wwon + lost + open === t.wn ? '' : ' The counts do not add up: check the build.')
      + (t.young ? ` ${int(t.young)} more orders were placed less than ${win} days before the data ends and are left out.` : '');
  }

  // Each rate column is compared with its own average over the months in view (weighted by orders): the cell shows the
  // rate and the gap in percentage points. Green = better than usual, red = worse; Lost and Still open are better when lower.
  const MEASURES: { name: string; n: (a: Acc) => number; goodHigh: boolean }[] = [
    { name: 'Approved', n: (a) => a.wap, goodHigh: true },
    { name: 'Shipped', n: (a) => a.wsh, goodHigh: true },
    { name: 'Delivered (won)', n: (a) => a.wwon, goodHigh: true },
    { name: 'Lost', n: (a) => sum(a.wlost), goodHigh: false },
    { name: `Still open at day ${win}`, n: (a) => sum(a.wopen), goodHigh: false },
  ];
  const mix = (t: number): string => `color-mix(in srgb, ${t < 0 ? 'var(--good)' : 'var(--crit)'} ${Math.round(Math.min(1, Math.abs(t)) * 38)}%, transparent)`;
  function drawTable(): void {
    const bm = store.byValue('month');
    const tot = store.total();
    const rows = shown.map((i) => ({ i, a: bm.get(i) })).filter((r): r is { i: number; a: Acc } => r.a !== undefined && r.a.wn > 0);
    const newestFirst = [...rows].reverse(); // stats use all months; the table lists the latest first
    const stats = MEASURES.map((m) => {
      const rs = rows.map((r) => (m.n(r.a) / r.a.wn) * 100);
      const avg = rate(sum(rows.map((r) => m.n(r.a))), sum(rows.map((r) => r.a.wn))) ?? 0;
      const sd = Math.sqrt(rs.reduce((x, v) => x + (v - avg * 100) ** 2, 0) / Math.max(1, rs.length));
      return { avg: avg * 100, sd };
    });
    const cell = (a: Acc, mi: number, shade: boolean): string => {
      const m = MEASURES[mi] as (typeof MEASURES)[number];
      const st = stats[mi] as { avg: number; sd: number };
      const v = rate(m.n(a), a.wn);
      if (v === null) return '<td class="num">–</td>';
      const dv = v * 100 - st.avg;
      const t = st.sd > 1e-9 ? Math.max(-1, Math.min(1, dv / (2 * st.sd))) * (m.goodHigh ? -1 : 1) : 0;
      const gap = Math.abs(dv) < 0.05 ? '0.0' : `${dv > 0 ? '+' : '−'}${Math.abs(dv).toFixed(1)}`;
      return `<td class="num"${shade ? ` style="background:${mix(t)}"` : ''}><b>${pct(v)}</b>${shade ? ` <small class="gap">(${gap} pp)</small>` : ''}<small>${int(m.n(a))} orders</small></td>`;
    };
    const line = (a: Acc, shade: boolean) => `<td class="num">${int(a.wn)}</td>${MEASURES.map((_, mi) => cell(a, mi, shade)).join('')}`;
    const body = newestFirst.map(({ i, a }) =>
      `<tr data-code="${i}" tabindex="0" class="${store.inScope('month', i) ? 'on' : ''}"><td>${monthLabel(months[i] ?? '')}${meta.months.partial[i] ? ' <span class="mut">(partial)</span>' : ''}</td>${line(a, true)}</tr>`).join('');
    table.innerHTML = `<thead><tr><th>Month of order</th><th class="num">Orders placed</th>${MEASURES.map((m) => `<th class="num">${m.name}<small>% of ordered · vs average</small></th>`).join('')}</tr></thead>`
      + `<tbody>${body}</tbody><tfoot><tr class="tot"><td>All in view (the average)</td>${line(tot, false)}</tr></tfoot>`;
  }

  function drawTrend(): void {
    const p = palette();
    const bm = store.byValue('month');
    const series = [['Approved', (a: Acc) => rate(a.wap, a.wn), p.s1], ['Shipped', (a: Acc) => rate(a.wsh, a.wn), p.s2],
      ['Delivered', (a: Acc) => rate(a.wwon, a.wn), p.s3]] as const;
    const sel = store.monthScope();
    // The y-axis starts at 80% (the rates all sit near the top); it drops to the next 10% only if a month falls below.
    const lowest = Math.min(100, ...months.flatMap((_, i) => { const a = bm.get(i); return a && a.wn > 0 ? series.map(([, f]) => f(a)).filter((v): v is number => v !== null).map((v) => v * 100) : []; }));
    const floor = lowest < 80 ? Math.floor(lowest / 10) * 10 : 80;
    const axis = { axisLine: { lineStyle: { color: p.line } }, axisLabel: { color: p.mut }, splitLine: { lineStyle: { color: p.line } } };
    trend.setOption({
      animation: false, grid: { left: 52, right: 20, top: 34, bottom: 60 },
      legend: { top: 0, textStyle: { color: p.ink } },
      tooltip: { trigger: 'axis', backgroundColor: p.card, borderColor: p.line, textStyle: { color: p.ink }, confine: true,
        valueFormatter: (v: number | string) => (typeof v === 'number' ? `${v.toFixed(1)}%` : '–') },
      xAxis: { type: 'category', data: months.map(monthLabel), ...axis, splitLine: { show: false }, axisLabel: { color: p.mut, rotate: 45, interval: 0 } },
      yAxis: { type: 'value', ...axis, min: floor, max: 100, axisLabel: { color: p.mut, formatter: '{value}%' } },
      series: series.map(([name, f, color]) => ({
        type: 'line', name, symbol: 'circle', symbolSize: 8, lineStyle: { color, width: 2 }, itemStyle: { color },
        data: months.map((_, i) => { const a = bm.get(i); const v = a && a.wn > 0 ? f(a) : null; return v === null ? null : { value: v * 100, itemStyle: { color, opacity: sel.size && !sel.has(i) ? 0.35 : 1 } }; }),
      })),
    } as EOption, true);
  }

  return (empty) => {
    const none = empty || store.total().wn === 0;
    $('e-funnel').hidden = !none;
    $('funnel').hidden = none;
    $('e-mtable').hidden = !none;
    table.hidden = none;
    $('e-trend').hidden = !none;
    $('c-trend').style.visibility = none ? 'hidden' : 'visible';
    if (none) { $('recon').textContent = ''; return; }
    drawFunnel(store.total());
    drawTable();
    drawTrend();
  };
}
