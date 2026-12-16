// Products & regions: category ranking, states, weekday pattern, freight share, returning customers (optional).
import { catLabel, int, money, monthLabel, pct, rate, tipHtml } from '../lib/format';
import { barView, type Row } from '../lib/charts';
import { value, type MetricKey } from '../lib/metrics';
import { $, startPage } from '../lib/page';
import { makeTiles } from '../lib/tiles';
import type { Acc } from '../lib/store';

const TOP_CATS = 25;

void startPage(['cat', 'state', 'wday', 'freight', 'repeat'], (store) => {
  const meta = store.data.meta;
  const months = meta.months.months;
  const hasRepeat = store.data.cols.repeat !== undefined;
  const keys: MetricKey[] = ['revenue', 'orders', 'freight_share', ...(hasRepeat ? (['repeat_share'] as MetricKey[]) : [])];
  const tiles = makeTiles(store, keys);
  const vCat = barView($('c-cat'), store, 'cat');
  const vState = barView($('c-state'), store, 'state');
  const vWday = barView($('c-wday'), store, 'wday');
  const vFreight = barView($('c-freight'), store, 'state');
  const vRepeat = barView($('c-repeat'), store, 'month');
  $('repeat-card').hidden = !hasRepeat;
  $('repeat-missing').hidden = hasRepeat;
  const fr = (a: Acc) => (rate(a.fr, a.rev) ?? 0) * 100;

  return (empty) => {
    tiles();
    if (empty) return;
    const bc = [...store.byValue('cat')].filter(([, a]) => a.rev > 0).sort((a, b) => b[1].rev - a[1].rev);
    const keep = new Set([...bc.slice(0, TOP_CATS).map(([c]) => c), ...store.selected('cat')]);
    vCat.draw(bc.filter(([c]) => keep.has(c)).map(([c, a]): Row => ({
      code: c, label: catLabel(store.names.cat[c] ?? ''), value: a.rev / 100,
      tip: tipHtml(catLabel(store.names.cat[c] ?? ''), [`Revenue ${money(a.rev / 100)}`, `Orders ${int(a.ord)}`,
        `Freight share ${pct(rate(a.fr, a.rev) ?? 0)}`, `Avg review ${value('review_score', a)?.toFixed(2) ?? '–'}`]),
    })), { horizontal: true, left: 170, fmt: (v) => money(v, true) });

    const bs = [...store.byValue('state')].filter(([, a]) => a.rev > 0).sort((a, b) => b[1].rev - a[1].rev);
    const stateTip = (c: number, a: Acc) => tipHtml(store.names.state[c] ?? '', [`Revenue ${money(a.rev / 100)}`, `Orders ${int(a.ord)}`,
      `Freight share ${pct(rate(a.fr, a.rev) ?? 0)}`]);
    vState.draw(bs.map(([c, a]): Row => ({ code: c, label: store.names.state[c] ?? '', value: a.rev / 100, tip: stateTip(c, a) })),
      { fmt: (v) => money(v, true) });
    vFreight.draw([...bs].sort((a, b) => fr(b[1]) - fr(a[1])).map(([c, a]): Row => ({
      code: c, label: store.names.state[c] ?? '', value: fr(a), tip: stateTip(c, a) })), { fmt: (v) => `${v.toFixed(0)}%` });

    const bw = store.byValue('wday');
    vWday.draw(store.names.wday.map((n, i): Row => {
      const a = bw.get(i);
      return { code: i, label: n, value: a?.ord ?? 0, tip: tipHtml(n, [`Orders ${int(a?.ord ?? 0)}`, `Revenue ${money((a?.rev ?? 0) / 100)}`]) };
    }), { fmt: (v) => int(v) });

    if (hasRepeat) {
      const bm = store.byValue('month');
      vRepeat.draw(months.map((m, i): Row => {
        const a = bm.get(i);
        const r = a ? rate(a.rep, a.ord) : null;
        return { code: i, label: monthLabel(m), value: r === null ? null : r * 100, partial: meta.months.partial[i],
          tip: tipHtml(monthLabel(m), [`Returning customers ${r === null ? '–' : pct(r)}`, `Orders ${int(a?.ord ?? 0)}`]) };
      }), { fmt: (v) => `${v.toFixed(0)}%`, rotate: 45, bottom: 56 });
    }
  };
});
