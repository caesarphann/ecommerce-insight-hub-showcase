// Revenue by state as a tile map (Brazil's states as tiles placed roughly where they sit). Moved to Operations from the
// Executive summary at CP's request (DECISIONS #47). Click a tile to filter by state.
import type { Store } from './store';
import { L, LITE } from './store';
import { money } from './format';

/** Brazil's states as tiles, placed roughly where they sit on the map: [state, column, row] on a 6-column grid. */
const MAP: [string, number, number][] = [
  ['RR', 2, 0], ['AP', 3, 0],
  ['AM', 1, 1], ['PA', 2, 1], ['MA', 3, 1], ['CE', 4, 1], ['RN', 5, 1],
  ['AC', 0, 2], ['RO', 1, 2], ['TO', 2, 2], ['PI', 3, 2], ['PE', 4, 2], ['PB', 5, 2],
  ['MT', 1, 3], ['GO', 2, 3], ['BA', 3, 3], ['AL', 4, 3],
  ['MS', 1, 4], ['DF', 2, 4], ['MG', 3, 4], ['SE', 4, 4],
  ['SP', 2, 5], ['RJ', 3, 5], ['ES', 4, 5],
  ['PR', 2, 6], ['SC', 2, 7], ['RS', 2, 8],
];


const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/** Builds the tiles inside `el` once and returns the function that repaints them for the months in scope. */
export function stateMap(store: Store, el: HTMLElement): () => void {
  el.setAttribute('role', 'group');
  const codes = store.data.meta.lookups.state;
  const extra = codes.filter((c) => !MAP.some(([m]) => m === c)); // codes the layout does not know go in a row at the end
  el.innerHTML = `<div class="tmap">${MAP.map(([c, x, y]) => `<button type="button" data-st="${codes.indexOf(c)}" data-code="${c}" style="grid-column:${x + 1};grid-row:${y + 1}" aria-pressed="false">${c}</button>`).join('')}${
    extra.map((c, i) => `<button type="button" data-st="${codes.indexOf(c)}" data-code="${esc(c)}" style="grid-column:${(i % 6) + 1};grid-row:${10 + Math.floor(i / 6)}" aria-pressed="false">${esc(c)}</button>`).join('')}</div>`;
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-st]');
    if (b && !b.disabled) store.toggle('state', Number(b.dataset.st));
  });
  return () => {
    const scope = [...store.monthScope()];
    const sl = store.slices(['state'], scope).get('state') ?? new Map<number, Float64Array>();
    const rev = new Map([...sl].map(([c, a]) => [c, scope.reduce((t, m) => t + (a[m * LITE + L.rev] ?? 0), 0)]));
    const max = Math.max(0, ...rev.values()), tot = [...rev.values()].reduce((a, b) => a + b, 0);
    el.querySelectorAll<HTMLButtonElement>('button[data-st]').forEach((b) => {
      const c = Number(b.dataset.st), r = rev.get(c) ?? 0;
      if (c < 0) { b.disabled = true; b.style.background = ''; b.title = `${b.dataset.code ?? ''}: no orders in the data`; return; }
      const t = max > 0 ? Math.sqrt(r / max) : 0;
      b.style.background = r > 0 ? `color-mix(in srgb, var(--acc) ${Math.round(12 + 78 * t)}%, var(--card))` : '';
      b.classList.toggle('dark', t > 0.6);
      b.disabled = r === 0 && !store.isSelected('state', c);
      b.setAttribute('aria-pressed', String(store.isSelected('state', c)));
      b.title = `${store.names.state[c] ?? ''}: ${money(r / 100, true)}${tot > 0 ? ` (${((r / tot) * 100).toFixed(1)}% of revenue)` : ''}`;
    });
  };
}
