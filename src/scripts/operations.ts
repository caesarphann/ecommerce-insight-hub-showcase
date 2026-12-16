// Operations tab: KPI tiles and the 30-day order funnel (CP asked for the funnel here, DECISIONS #41). More charts: Milestone 6.
import { $, startPage } from '../lib/page';
import { makeTiles } from '../lib/tiles';
import { funnelView } from '../lib/funnelview';
import { stateMap } from '../lib/statemap';

void startPage(['trend', 'map'], (store) => {
  const tiles = makeTiles(store, ['late_rate', 'deliv_days', 'review_score', 'lost_rate']);
  const funnel = funnelView(store);
  const map = stateMap(store, $('c-map'));
  return (empty) => { tiles(); funnel(empty); if (!empty) map(); };
});
