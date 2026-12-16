// Filter bar: one chip per active filter, a Reset button, and Esc to clear everything.
import { DIM_LABEL, type Store } from './store';
import { catLabel, monthLabel } from './format';

export function initFilterBar(store: Store): () => void {
  const bar = document.getElementById('filterbar') as HTMLElement;
  bar.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.reset) store.reset();
    else store.toggle(b.dataset.k as 'month' | 'cat' | 'state', Number(b.dataset.v));
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (e.key === 'Escape' && store.hasFilter() && !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) store.reset();
  });
  return () => {
    const chips = store.chips();
    bar.innerHTML = chips.length === 0
      ? '<span class="mut sm">No filters. Click a bar to filter every chart and tile.</span>'
      : chips.map((c) => {
        const text = c.key === 'month' ? monthLabel(c.text) : c.key === 'cat' ? catLabel(c.text) : c.text;
        return `<button type="button" class="chip" data-k="${c.key}" data-v="${c.value}" aria-label="Remove filter ${DIM_LABEL[c.key]}: ${text}">${DIM_LABEL[c.key]}: ${text} <span aria-hidden="true">×</span></button>`;
      }).join('') + '<button type="button" class="reset" data-reset="1">Reset filters (Esc)</button>';
  };
}
