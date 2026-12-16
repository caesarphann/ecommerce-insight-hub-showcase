// Analyst Explorer (DECISIONS #30): grouped filters, a measure switch and linked breakout charts for quick segment checks.
import { catLabel, int, money, monthLabel, tipHtml } from '../lib/format';
import { barView, type Row } from '../lib/charts';
import { TILES, value } from '../lib/metrics';
import { $, startPage } from '../lib/page';
import { makeTiles } from '../lib/tiles';
import { DIM_LABEL, type Acc, type DimKey } from '../lib/store';

interface Measure { id: string; label: string; get: (a: Acc) => number | null; axis: (v: number) => string; show: (v: number) => string; rate: boolean }
const MEASURES: Measure[] = [
  { id: 'rev', label: 'Revenue', get: (a) => a.rev / 100, axis: (v) => money(v, true), show: (v) => money(v), rate: false },
  { id: 'ord', label: 'Orders', get: (a) => a.ord, axis: (v) => int(v), show: (v) => int(v), rate: false },
  { id: 'late', label: 'Late rate', get: (a) => { const v = value('late_rate', a); return v === null ? null : v * 100; }, axis: (v) => `${v.toFixed(0)}%`, show: (v) => `${v.toFixed(1)}%`, rate: true },
  { id: 'score', label: 'Avg review', get: (a) => value('review_score', a), axis: (v) => v.toFixed(1), show: (v) => `${v.toFixed(2)} / 5`, rate: true },
  { id: 'days', label: 'Avg delivery days', get: (a) => value('deliv_days', a), axis: (v) => `${v.toFixed(0)} d`, show: (v) => `${v.toFixed(1)} days`, rate: true },
  { id: 'won', label: 'Closed won', get: (a) => { const v = value('won_rate', a); return v === null ? null : v * 100; }, axis: (v) => `${v.toFixed(0)}%`, show: (v) => `${v.toFixed(1)}%`, rate: true },
];
const FILTER_DIMS: DimKey[] = ['month', 'cat', 'state', 'seller', 'bucket', 'late', 'wday'];
const MIN_ORDERS = 20; // rates under this many orders are too noisy to rank
const TOP_CATS = 15;

void startPage(['month', 'cat', 'state', 'seller', 'bucket', 'wday'], (store) => {
  const months = store.data.meta.months.months;
  const tiles = makeTiles(store, TILES);
  let m: Measure = MEASURES[0] as Measure;
  const label = (k: DimKey, c: number): string => {
    const n = store.names[k][c] ?? String(c);
    return k === 'cat' ? catLabel(n) : k === 'month' ? monthLabel(n) : n;
  };

  // Filter dropdowns: one checkbox list per dimension, built once, ticked from the store on every redraw.
  $('dds').innerHTML = FILTER_DIMS.map((k) => `<details class="dd" data-k="${k}"><summary>${DIM_LABEL[k]}<span class="cnt"></span></summary><div class="ddl">`
    + store.names[k].map((_, c) => `<label><input type="checkbox" data-c="${c}"> ${label(k, c)}</label>`).join('') + '</div></details>').join('');
  $('dds').addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const k = (input.closest('details') as HTMLElement).dataset.k as DimKey;
    store.toggle(k, Number(input.dataset.c));
  });
  document.addEventListener('click', (e) => {
    document.querySelectorAll<HTMLDetailsElement>('#dds details[open]').forEach((d) => { if (!d.contains(e.target as Node)) d.open = false; });
  });
  function syncDropdowns(): void {
    document.querySelectorAll<HTMLElement>('#dds details').forEach((d) => {
      const k = d.dataset.k as DimKey;
      d.querySelectorAll<HTMLInputElement>('input').forEach((i) => { i.checked = store.isSelected(k, Number(i.dataset.c)); });
      const n = store.selected(k).length;
      (d.querySelector('.cnt') as HTMLElement).textContent = n ? ` (${n})` : '';
      d.classList.toggle('on', n > 0);
    });
  }

  $('measure').innerHTML = MEASURES.map((x) => `<button type="button" role="radio" aria-checked="${x === m}" data-id="${x.id}" class="mbtn${x === m ? ' on' : ''}">${x.label}</button>`).join('');
  $('measure').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    m = MEASURES.find((x) => x.id === b.dataset.id) ?? m;
    document.querySelectorAll<HTMLElement>('#measure button').forEach((x) => { const on = x.dataset.id === m.id; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
    store.refresh();
  });
  $('copy').addEventListener('click', () => {
    const done = (msg: string) => { $('copy-msg').textContent = msg; setTimeout(() => { $('copy-msg').textContent = ''; }, 2500); };
    void (navigator.clipboard?.writeText(location.href).then(() => done('Link copied.'), () => done('Could not copy: copy the address bar.')) ?? done('Could not copy: copy the address bar.'));
  });

  const views = {
    month: barView($('c-month'), store, 'month'), cat: barView($('c-cat'), store, 'cat'), state: barView($('c-state'), store, 'state'),
    seller: barView($('c-seller'), store, 'seller'), bucket: barView($('c-bucket'), store, 'bucket'), wday: barView($('c-wday'), store, 'wday'),
  };
  const row = (k: DimKey, c: number, a: Acc | undefined, extra = ''): Row => {
    const v = a ? m.get(a) : null;
    return { code: c, label: label(k, c), value: v, partial: k === 'month' ? store.data.meta.months.partial[c] : false,
      tip: tipHtml(label(k, c) + extra, [`${m.label} ${v === null ? '–' : m.show(v)}`, `Orders ${int(a?.ord ?? 0)}`, `Revenue ${money((a?.rev ?? 0) / 100)}`]) };
  };
  const ranked = (k: DimKey, limitByOrders?: number): Row[] => {
    let es = [...store.byValue(k)].filter(([c, a]) => a.ord > 0 && (!m.rate || a.ord >= MIN_ORDERS || store.isSelected(k, c)));
    if (limitByOrders) {
      const keep = new Set([...[...es].sort((a, b) => b[1].ord - a[1].ord).slice(0, limitByOrders).map(([c]) => c), ...store.selected(k)]);
      es = es.filter(([c]) => keep.has(c));
    }
    return es.sort((a, b) => (m.get(b[1]) ?? -Infinity) - (m.get(a[1]) ?? -Infinity)).map(([c, a]) => row(k, c, a));
  };
  const natural = (k: DimKey, codes: number[]): Row[] => { const g = store.byValue(k); return codes.map((c) => row(k, c, g.get(c))); };

  return (empty) => {
    tiles();
    syncDropdowns();
    if (empty) return;
    const cfg = { fmt: m.axis };
    views.month.draw(natural('month', months.map((_, i) => i)), { ...cfg, rotate: 45, bottom: 56 });
    views.cat.draw(ranked('cat', TOP_CATS), { ...cfg, horizontal: true, left: 150 });
    views.state.draw(ranked('state'), cfg);
    views.seller.draw(ranked('seller'), { ...cfg, horizontal: true, left: 100 });
    views.bucket.draw(natural('bucket', store.names.bucket.map((_, i) => i)), cfg);
    views.wday.draw(natural('wday', [0, 1, 2, 3, 4, 5, 6]), cfg);
  };
});
