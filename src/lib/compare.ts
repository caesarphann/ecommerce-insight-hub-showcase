// Compare modes for the change chips (DECISIONS #40). Pure month arithmetic over the store's per-month accumulators.
import { zero, type Acc, type Store } from './store';
import { monthLabel } from './format';

export type CompareMode = 'mom' | 'yoy' | 'ytd' | 'cp';
export const COMPARE_MODES: { id: CompareMode; label: string; tag: string; help: string }[] = [
  { id: 'mom', label: 'MoM', tag: 'MoM', help: 'Month over month: the month against the month before.' },
  { id: 'yoy', label: 'YoY', tag: 'YoY', help: 'Year over year: the month against the same month a year earlier.' },
  { id: 'ytd', label: 'YTD vs LY', tag: 'YTD', help: 'Year to date: January up to the month, against the same months last year.' },
  { id: 'cp', label: 'Comparable period', tag: 'vs prior', help: 'The months in view against the same number of months right before them.' },
];
export const DEFAULT_COMPARE: CompareMode = 'mom';
export const isCompareMode = (s: string | null): s is CompareMode => COMPARE_MODES.some((m) => m.id === s);

/** Adds accumulators field by field (the funnel arrays too). */
export function sumAcc(list: Acc[]): Acc {
  const t = zero();
  for (const a of list) {
    for (const k of Object.keys(t) as (keyof Acc)[]) {
      const v = a[k], cur = t[k];
      if (Array.isArray(cur)) cur.forEach((_, i) => { (cur as number[])[i] = ((cur as number[])[i] as number) + ((v as number[])[i] as number); });
      else (t as unknown as Record<string, number>)[k] = (cur as number) + (v as number);
    }
  }
  return t;
}

/** "2018-03" shifted by n calendar months. */
export function shiftMonth(ym: string, n: number): string {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

export const span = (yms: string[]): string => {
  const s = [...yms].sort();
  const a = s[0], b = s[s.length - 1];
  if (a === undefined || b === undefined) return '';
  if (a === b) return monthLabel(a);
  return a.slice(0, 4) === b.slice(0, 4) && a.slice(5) === '01' ? `${monthLabel(a).slice(0, 3)} to ${monthLabel(b)}` : `${monthLabel(a)} to ${monthLabel(b)}`;
};

export interface Periods { cur: string[]; prev: string[]; curLabel: string; prevLabel: string }

/**
 * The two periods a mode compares. `anchor` is the selected month (or the last full month); `chosen` is every selected month,
 * used only by "Comparable period". Months missing from the data stay in the list: they simply add nothing.
 */
export function periods(mode: CompareMode, anchor: string, chosen: string[]): Periods {
  let cur: string[], prev: string[];
  switch (mode) {
    case 'yoy': cur = [anchor]; prev = [shiftMonth(anchor, -12)]; break;
    case 'ytd': {
      const m = Number(anchor.slice(5, 7));
      cur = Array.from({ length: m }, (_, i) => shiftMonth(anchor, i - m + 1));
      prev = cur.map((x) => shiftMonth(x, -12));
      break;
    }
    case 'cp': {
      cur = chosen.length ? [...chosen].sort() : [anchor];
      const k = cur.length, first = cur[0] as string;
      prev = Array.from({ length: k }, (_, i) => shiftMonth(first, i - k));
      break;
    }
    default: cur = [anchor]; prev = [shiftMonth(anchor, -1)];
  }
  return { cur, prev, curLabel: mode === 'ytd' ? `${span(cur)} (year to date)` : span(cur), prevLabel: span(prev) };
}

export interface Compared { mode: CompareMode; p: Periods; cur: Acc; prev: Acc }

/** The two periods for the store's compare mode: anchored on the one selected month, else the last full month. */
export function currentPeriods(store: Store, mode: CompareMode): Periods {
  const months = store.data.meta.months.months;
  const win = store.data.meta.months.window;
  const sel = store.selected('month');
  const anchor = sel.length >= 1
    ? (months[sel[sel.length - 1] as number] as string)
    : (win ? win[1] : (months[months.length - 1] as string));
  return periods(mode, anchor, sel.map((i) => months[i] as string));
}

/**
 * Month indices every chart is scoped to (DECISIONS #42): the months clicked if there are two or more, else the current
 * period of the compare mode. Charts that draw one bar per month still draw them all and shade these.
 */
export function scopeMonths(store: Store, mode: CompareMode): Set<number> {
  const sel = store.selected('month');
  if (sel.length > 1) return new Set(sel);
  const months = store.data.meta.months.months;
  return new Set(currentPeriods(store, mode).cur.map((ym) => months.indexOf(ym)).filter((i) => i >= 0));
}

/** Current and previous accumulators under the store's filters (the month filter itself is ignored, as in byValue). */
export function compared(store: Store, mode: CompareMode): Compared {
  const months = store.data.meta.months.months;
  const p = currentPeriods(store, mode);
  const by = store.byValue('month');
  const pick = (yms: string[]): Acc => sumAcc(yms.flatMap((ym) => { const i = months.indexOf(ym); const a = i >= 0 ? by.get(i) : undefined; return a ? [a] : []; }));
  return { mode, p, cur: pick(p.cur), prev: pick(p.prev) };
}
