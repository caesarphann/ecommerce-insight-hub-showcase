// Delivery & experience: late rate and review scores, all cross-filtering.
import { int, monthLabel, pct, rate, tipHtml } from '../lib/format';
import { barView, type Row } from '../lib/charts';
import { value } from '../lib/metrics';
import { $, startPage } from '../lib/page';
import { makeTiles } from '../lib/tiles';
import type { Acc } from '../lib/store';

const MIN_STATE_ORDERS = 20; // states with fewer delivered orders in view are hidden from the rate charts

void startPage(['month', 'bucket', 'late', 'state', 'days'], (store) => {
  const meta = store.data.meta;
  const months = meta.months.months;
  const tiles = makeTiles(store, ['late_rate', 'deliv_days', 'review_score', 'orders']);
  const vMonth = barView($('c-month'), store, 'month');
  const vBucket = barView($('c-bucket'), store, 'bucket');
  const vLate = barView($('c-late'), store, 'late');
  const vState = barView($('c-state'), store, 'state');
  const vDays = barView($('c-days'), store, 'state');
  const score = (a: Acc) => value('review_score', a);
  const stars = (v: number | null) => (v === null ? 'no reviews' : `${v.toFixed(2)} / 5`);

  return (empty) => {
    tiles();
    if (empty) return;
    const bm = store.byValue('month');
    vMonth.draw(months.map((m, i): Row => {
      const a = bm.get(i);
      const r = a ? rate(a.lsum, a.ln) : null;
      return { code: i, label: monthLabel(m), value: r === null ? null : r * 100, partial: meta.months.partial[i],
        tip: tipHtml(monthLabel(m) + (meta.months.partial[i] ? ' (partial month)' : ''),
          [`Late rate ${r === null ? '–' : pct(r)}`, `Delivered orders ${int(a?.ln ?? 0)}`, `Avg review ${stars(a ? score(a) : null)}`]) };
    }), { fmt: (v) => `${v.toFixed(0)}%`, rotate: 45, bottom: 56 });

    const bb = store.byValue('bucket');
    const names = store.names.bucket;
    const brows = names.map((n, i) => ({ i, n, a: bb.get(i) }));
    vBucket.draw(brows.map(({ i, n, a }): Row => ({
      code: i, label: n, value: a?.ord ?? 0,
      tip: tipHtml(n, [`Orders ${int(a?.ord ?? 0)}`, `Avg review ${stars(a ? score(a) : null)}`]),
    })), { fmt: (v) => int(v), line: { name: 'Avg review', data: brows.map(({ a }) => (a ? score(a) : null)), min: 1, max: 5, fmt: (v) => v.toFixed(1) } });

    const bl = store.byValue('late');
    const lrows = [0, 1, 2].filter((i) => (bl.get(i)?.ord ?? 0) > 0).map((i) => ({ i, a: bl.get(i) as Acc }));
    vLate.draw(lrows.map(({ i, a }): Row => ({
      code: i, label: store.names.late[i] ?? '', value: score(a),
      tip: tipHtml(store.names.late[i] ?? '', [`Avg review ${stars(score(a))}`, `Orders ${int(a.ord)}`]),
    })), { fmt: (v) => v.toFixed(1), max: 5 });

    const bs = [...store.byValue('state')].filter(([c, a]) => a.ln >= MIN_STATE_ORDERS || store.isSelected('state', c));
    const stateTip = (c: number, a: Acc) => tipHtml(store.names.state[c] ?? '', [
      `Late rate ${pct(rate(a.lsum, a.ln) ?? 0)}`, `Avg delivery ${(a.dn ? a.dsum / a.dn : 0).toFixed(1)} days`, `Delivered orders ${int(a.ln)}`]);
    vState.draw([...bs].sort((a, b) => (rate(b[1].lsum, b[1].ln) ?? 0) - (rate(a[1].lsum, a[1].ln) ?? 0)).map(([c, a]): Row => ({
      code: c, label: store.names.state[c] ?? '', value: (rate(a.lsum, a.ln) ?? 0) * 100, tip: stateTip(c, a),
    })), { fmt: (v) => `${v.toFixed(0)}%` });
    vDays.draw([...bs].sort((a, b) => (b[1].dn ? b[1].dsum / b[1].dn : 0) - (a[1].dn ? a[1].dsum / a[1].dn : 0)).map(([c, a]): Row => ({
      code: c, label: store.names.state[c] ?? '', value: a.dn ? a.dsum / a.dn : 0, tip: stateTip(c, a),
    })), { fmt: (v) => `${v.toFixed(0)} d` });
  };
});
