// Executive summary text: the headline sentence and the "Needs attention" cards (DECISIONS #46).
// Pure functions: numbers in, text out, no DOM and no store, so they can be tested on their own (attention.test.ts).
// Thresholds come from config/attention.yml via meta.json; DEFAULT_ATTENTION is only for builds made before that file existed.

export interface AttentionCfg {
  max_cards: number; flat_pct: number;
  late: { alert_pp: number; ease_pp: number; min_orders: number };
  review: { alert_drop: number };
  revenue: { watch_pct: number; alert_pct: number };
  category: { min_prev_share_pct: number; watch_pct: number };
  seller: { min_share_pct: number; min_rise_pp: number; min_late_orders: number };
  good: { revenue_yoy_pct: number; days_yoy: number; review_yoy: number; late_yoy_pp: number };
}
export const DEFAULT_ATTENTION: AttentionCfg = {
  max_cards: 6, flat_pct: 0.5,
  late: { alert_pp: 1, ease_pp: 1, min_orders: 30 },
  review: { alert_drop: 0.1 },
  revenue: { watch_pct: 5, alert_pct: 15 },
  category: { min_prev_share_pct: 3, watch_pct: 8 },
  seller: { min_share_pct: 10, min_rise_pp: 3, min_late_orders: 20 },
  good: { revenue_yoy_pct: 10, days_yoy: 0.5, review_yoy: 0.05, late_yoy_pp: 1 },
};
/** Config from meta.json (may be missing or partial in an older build) merged over the defaults. */
export function attentionCfg(from?: { [K in keyof AttentionCfg]?: unknown } | null): AttentionCfg {
  const out = structuredClone(DEFAULT_ATTENTION) as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(from ?? {})) {
    const base = out[k];
    if (typeof base === 'number' && typeof v === 'number') out[k] = v;
    else if (base && typeof base === 'object' && v && typeof v === 'object') {
      for (const [f, x] of Object.entries(v)) if (typeof (base as Record<string, unknown>)[f] === 'number' && typeof x === 'number') (base as Record<string, number>)[f] = x;
    }
  }
  return out as unknown as AttentionCfg;
}

/** One period's figures. `late` is a share 0..1 and `ln` the orders it is measured over; null when there is nothing to average. */
export interface Snap { rev: number; ord: number; late: number | null; ln: number; deliv: number | null; review: number | null }
/** The same measure for one category, state or seller in two periods. */
export interface PairRow { label: string; cur: Snap; prev: Snap }
export interface AttentionInput {
  cur: Snap; prev: Snap | null; yoy: Snap | null;
  curLabel: string; prevLabel: string; yoyLabel: string;
  states: PairRow[];      // current vs the prior period (month on month)
  cats: PairRow[];        // current vs the prior period
  catsYoy: PairRow[];     // current vs a year earlier
  sellers: PairRow[];     // named sellers only, current vs the prior period
  lateStreak: number;     // how many months in a row the late rate has risen, ending now
}
export type Tone = 'alert' | 'watch' | 'good';
export interface Card { tone: Tone; title: string; body?: string }

const MINUS = '−';
const signed = (v: number, d = 0): string => `${v < 0 ? MINUS : '+'}${Math.abs(v).toFixed(d)}`;
const pctChange = (cur: number, prev: number): number | null => (prev > 0 ? ((cur - prev) / prev) * 100 : null);
const ppChange = (cur: number | null, prev: number | null): number | null => (cur === null || prev === null ? null : (cur - prev) * 100);
const share = (n: number, d: number): number => (d > 0 ? n / d : 0);
const lateCount = (s: Snap): number => (s.late === null ? 0 : s.late * s.ln);
/** "6" for 6.0, "3.1" otherwise: keeps sentences short. */
const num = (v: number, d = 1): string => v.toFixed(d).replace(/\.0+$/, '');

/** The one-line summary above the tiles. `money` formats dollars (compact). */
export function headline(i: AttentionInput, c: AttentionCfg, money: (v: number) => string): string {
  const { cur, prev, yoy } = i;
  if (cur.ord === 0 && cur.rev === 0) return 'No orders match these filters.';
  const mom = prev ? pctChange(cur.rev, prev.rev) : null;
  const yo = yoy ? pctChange(cur.rev, yoy.rev) : null;
  const flat = (v: number): boolean => Math.abs(v) < c.flat_pct;
  const verb = (v: number): string => (v > 0 ? 'rose' : 'fell');
  const amt = (v: number): string => `${num(Math.abs(v))}%`;
  let s = `${i.curLabel} revenue `;
  if (mom === null) s += `was ${money(cur.rev / 100)}`;
  else if (flat(mom)) s += `was flat at ${money(cur.rev / 100)}`;
  else s += `${verb(mom)} ${amt(mom)} to ${money(cur.rev / 100)}`;
  if (yo !== null) s += flat(yo) ? ' and is level with last year' : ` and is ${yo > 0 ? 'up' : 'down'} ${amt(yo)} on last year`;
  const d = ppChange(cur.late, prev?.late ?? null);
  const good = (mom !== null && mom > 0) || (yo !== null && yo > 0);
  if (d !== null && d >= c.late.alert_pp) s += `${good ? ', but' : ' and'} late deliveries are rising`;
  else if (d !== null && d <= -c.late.ease_pp) s += ', and late deliveries are easing';
  return `${s}.`;
}

/** The cards, worst first. Always at least one card (a calm note when nothing crossed a threshold). */
export function attention(i: AttentionInput, c: AttentionCfg): Card[] {
  const { cur, prev, yoy } = i;
  if (cur.ord === 0 && cur.rev === 0) return [];
  const alerts: Card[] = [], watch: Card[] = [], good: Card[] = [];

  if (prev) {
    // Late rate up: names the state that pushed it most, and the review move if it was down too.
    const dLate = ppChange(cur.late, prev.late);
    const dRev = cur.review !== null && prev.review !== null ? cur.review - prev.review : null;
    if (dLate !== null && dLate >= c.late.alert_pp && cur.late !== null) {
      const eligible = i.states
        .filter((r) => r.cur.ln >= c.late.min_orders && r.prev.ln >= c.late.min_orders)
        .map((r) => ({ label: r.label, d: ppChange(r.cur.late, r.prev.late) ?? 0 }))
        .filter((r) => r.d > 0)
        .sort((a, b) => b.d - a.d);
      const parts: string[] = [];
      const top = eligible[0];
      if (top) parts.push(`Largest contributor: state ${top.label} (${signed(top.d, 1)} pp).`);
      if (dRev !== null && dRev < 0) parts.push(`Reviews fell ${Math.abs(dRev).toFixed(2)} in the same period.`);
      if (i.lateStreak >= 2) parts.push(`Up ${i.lateStreak} months running.`);
      alerts.push({ tone: 'alert', title: `Late rate ${num(cur.late * 100)}%, up ${num(dLate)} pp vs ${i.prevLabel}`, ...(parts.length ? { body: parts.join(' ') } : {}) });
    } else if (dRev !== null && dRev <= -c.review.alert_drop && cur.review !== null) {
      alerts.push({ tone: 'alert', title: `Average review fell to ${cur.review.toFixed(2)}, down ${Math.abs(dRev).toFixed(2)} vs ${i.prevLabel}` });
    }

    // Revenue down.
    const mom = pctChange(cur.rev, prev.rev);
    if (mom !== null && mom <= -c.revenue.alert_pct) alerts.push({ tone: 'alert', title: `Revenue ${signed(mom)}% vs ${i.prevLabel}`, body: orderVsSize(cur, prev) });
    else if (mom !== null && mom <= -c.revenue.watch_pct) watch.push({ tone: 'watch', title: `Revenue ${signed(mom)}% vs ${i.prevLabel}`, body: orderVsSize(cur, prev) });

    // The category that fell most (only categories big enough to matter).
    const fall = i.cats
      .filter((r) => r.prev.rev >= (c.category.min_prev_share_pct / 100) * prev.rev)
      .map((r) => ({ r, p: pctChange(r.cur.rev, r.prev.rev) ?? 0 }))
      .filter((x) => x.p <= -c.category.watch_pct)
      .sort((a, b) => a.p - b.p)[0];
    if (fall) watch.push({ tone: 'watch', title: `${fall.r.label} revenue ${signed(fall.p)}% vs ${i.prevLabel}`, body: orderVsSize(fall.r.cur, fall.r.prev) });

    // A named seller whose share of late orders is high and rising.
    const lc = lateCount(cur), lp = lateCount(prev);
    if (lc >= c.seller.min_late_orders) {
      const s = i.sellers
        .map((r) => ({ label: r.label, now: share(lateCount(r.cur), lc) * 100, was: share(lateCount(r.prev), lp) * 100 }))
        .filter((x) => x.now >= c.seller.min_share_pct && x.now - x.was >= c.seller.min_rise_pp)
        .sort((a, b) => b.now - b.was - (a.now - a.was))[0];
      if (s) watch.push({ tone: 'watch', title: `${s.label} carries ${num(s.now, 0)}% of late orders`, body: `Up from ${num(s.was, 0)}% in ${i.prevLabel}.` });
    }
  }

  if (yoy) {
    const yo = pctChange(cur.rev, yoy.rev);
    if (yo !== null && yo >= c.good.revenue_yoy_pct) {
      const lead = i.catsYoy.map((r) => ({ label: r.label, gain: r.cur.rev - r.prev.rev })).filter((x) => x.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 2);
      good.push({ tone: 'good', title: `Revenue ${signed(yo)}% year over year`, ...(lead.length ? { body: `${lead.map((x) => x.label).join(' and ')} ${lead.length > 1 ? 'lead' : 'leads'} growth.` } : {}) });
    }
    if (cur.deliv !== null && yoy.deliv !== null && yoy.deliv - cur.deliv >= c.good.days_yoy) good.push({ tone: 'good', title: `Delivery ${num(yoy.deliv - cur.deliv)} days faster than ${i.yoyLabel}`, body: `Average ${num(cur.deliv)} days, from ${num(yoy.deliv)}.` });
    const dl = ppChange(cur.late, yoy.late);
    if (dl !== null && dl <= -c.good.late_yoy_pp) good.push({ tone: 'good', title: `Late rate down ${num(Math.abs(dl))} pp on ${i.yoyLabel}` });
    if (cur.review !== null && yoy.review !== null && cur.review - yoy.review >= c.good.review_yoy) good.push({ tone: 'good', title: `Reviews up ${(cur.review - yoy.review).toFixed(2)} on ${i.yoyLabel}`, body: `Average ${cur.review.toFixed(2)}, from ${yoy.review.toFixed(2)}.` });
  }

  const all = [...alerts, ...watch, ...good].slice(0, Math.max(1, Math.round(c.max_cards)));
  if (all.length) return all;
  return [{ tone: 'good', title: 'Nothing needs attention', body: prev ? `No metric crossed an alert threshold vs ${i.prevLabel}.` : 'There is no earlier period to compare with under these filters.' }];
}

/** "Orders -8%: fewer orders, not smaller ones." Says which of order count or order size moved more. */
function orderVsSize(cur: Snap, prev: Snap): string {
  const o = pctChange(cur.ord, prev.ord);
  const a = cur.ord > 0 && prev.ord > 0 ? pctChange(cur.rev / cur.ord, prev.rev / prev.ord) : null;
  if (o === null) return '';
  const lead = `Orders ${signed(o)}%`;
  if (a === null) return `${lead}.`;
  return o < 0 && Math.abs(o) >= Math.abs(a) ? `${lead}: fewer orders, not smaller ones.` : `${lead}, average order value ${signed(a)}%.`;
}
