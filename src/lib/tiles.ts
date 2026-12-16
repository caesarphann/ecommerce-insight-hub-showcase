// KPI tiles with change chips (shared by the pages that show them).
import type { Store } from './store';
import { change, show, value, type MetricKey } from './metrics';
import { COMPARE_MODES, compared } from './compare';
import { $ } from './page';

/** Builds the tiles once and returns the function that refreshes them. Change = the compare mode's current period vs its earlier period (lib/compare.ts). */
export function makeTiles(store: Store, keys: MetricKey[]): () => void {
  const meta = store.data.meta;
  $('tiles').innerHTML = keys.map((k) => {
    const m = meta.metrics[k];
    return `<div class="tile" id="t-${k}" title="${m?.definition ?? ''}"><div class="tl">${m?.label ?? k.replaceAll('_', ' ')}</div><div class="tv">–</div><div class="tc"></div></div>`;
  }).join('');
  $('tiles').style.setProperty('--n', String(keys.length));
  $('defs').innerHTML = keys.map((k) => `<dt>${meta.metrics[k]?.label ?? k}</dt><dd>${meta.metrics[k]?.definition ?? ''}</dd>`).join('');

  return () => {
    const tot = store.total();
    const { mode, p, cur, prev } = compared(store, store.compare);
    const tag = COMPARE_MODES.find((m) => m.id === mode)?.tag ?? '';
    const ok = cur.ord > 0 && prev.ord > 0;
    $('tile-note').textContent = ok
      ? `Tiles and charts show ${p.curLabel} (the shaded months). Change chips (${tag}) compare it with ${p.prevLabel}, under the current filters.`
      : `No ${tag} comparison: ${p.curLabel} or ${p.prevLabel} has no orders under the current filters.`;
    const approx = store.hasFilter('cat') || store.hasFilter('seller') || store.orderLevelFilter();
    for (const k of keys) {
      const el = $(`t-${k}`);
      (el.querySelector('.tv') as HTMLElement).textContent = show(k, value(k, tot), k === 'aov' && approx);
      const ch = ok ? change(k, value(k, cur), value(k, prev), meta.metrics[k]?.better ?? 'higher') : null;
      const chip = el.querySelector('.tc') as HTMLElement;
      chip.textContent = ch ? `${ch.text} ${tag}` : '';
      chip.title = ch ? `${p.curLabel} vs ${p.prevLabel}` : '';
      chip.className = `tc ${ch?.tone ?? ''}`;
    }
  };
}
