// Shared page boot: load data, build the store, wire the filter bar, redraw on every change, show redraw time.
import { DataMissing, loadData } from './data';
import { Store, type Acc } from './store';
import { initFilterBar } from './filterbar';
import { int } from './format';
import { isCompareMode } from './compare';

export const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** `setup` runs once with the store and returns the draw function; `empty` is true when no order matches the filters. */
export async function startPage(chartIds: string[], setup: (store: Store) => (empty: boolean) => void): Promise<void> {
  const status = $('status');
  let store: Store;
  try {
    store = new Store(await loadData());
  } catch (e) {
    status.textContent = e instanceof DataMissing
      ? 'The data file is not built yet. Run "python -m etl build --zip <path>" and rebuild the site.'
      : `Could not load the data: ${(e as Error).message}`;
    return;
  }
  status.hidden = true;
  $('app').hidden = false;
  const draw = setup(store);
  const bar = initFilterBar(store);
  if (!document.getElementById('tiles')) $('compare').hidden = true; // no change chips on this view
  const cmpBtns = document.querySelectorAll<HTMLButtonElement>('[data-cmp]');
  cmpBtns.forEach((b) => b.addEventListener('click', () => { if (isCompareMode(b.dataset.cmp ?? null)) store.setCompare(b.dataset.cmp as never); }));
  const meta = store.data.meta;

  function render(): void {
    const t0 = performance.now();
    const tot: Acc = store.total();
    const empty = tot.ord === 0 && tot.rev === 0;
    for (const id of chartIds) {
      const e = document.getElementById(`e-${id}`), c = document.getElementById(`c-${id}`);
      if (e) e.hidden = !empty;
      if (c) c.style.visibility = empty ? 'hidden' : 'visible';
    }
    draw(empty);
    bar();
    cmpBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.cmp === store.compare)));
    $('ol-note').hidden = !store.orderLevelFilter();
    $('perf').textContent = `Redraw ${(performance.now() - t0).toFixed(0)} ms · ${int(tot.ord)} orders in view of ${int(meta.orders)}`;
  }
  store.subscribe(render);
  store.syncLinks();
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  render();
}
