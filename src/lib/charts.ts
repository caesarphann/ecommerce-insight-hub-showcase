// ECharts, modular build (smaller bundle). Colours are read from the CSS variables so light and dark stay in step.
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, TitleComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { DimKey, Store } from './store';
echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, LegendComponent, TitleComponent, CanvasRenderer]);

export type EOption = echarts.EChartsCoreOption;
export const css = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
export const palette = () => ({ ink: css('--ink'), mut: css('--mut'), line: css('--line'), card: css('--card'), s1: css('--s1'), s2: css('--s2'), s3: css('--s3'), acc: css('--acc') });

export function mount(el: HTMLElement): echarts.ECharts {
  const chart = echarts.init(el, undefined, { renderer: 'canvas' });
  new ResizeObserver(() => chart.resize()).observe(el);
  return chart;
}
export { echarts };

// ---- shared bar-chart helper: every chart is a set of rows, each row one filter value ----
export interface Row { code: number; label: string; value: number | null; tip: string; partial?: boolean | undefined }
export interface BarCfg {
  horizontal?: boolean; fmt?: (v: number) => string; left?: number; bottom?: number; max?: number;
  /** Optional second series drawn as a line on a right-hand axis. */
  line?: { name: string; data: (number | null)[]; fmt?: (v: number) => string; min?: number; max?: number };
  rotate?: number;
}
const fade = (sel: boolean, any: boolean): number => (!any || sel ? 1 : 0.3);

/** A bar chart whose bars toggle one crossfilter dimension. `draw` takes the rows to show, in display order. */
export function barView(el: HTMLElement, store: Store, key: DimKey) {
  const chart = mount(el);
  let rows: Row[] = [];
  chart.on('click', (p) => { const r = rows[(p as { dataIndex: number }).dataIndex]; if (r) store.toggle(key, r.code); });
  return {
    chart,
    draw(next: Row[], cfg: BarCfg = {}): void {
      rows = next;
      const p = palette();
      const any = key === 'month' ? store.monthScope().size > 0 : store.hasFilter(key);
      const axis = { axisLine: { lineStyle: { color: p.line } }, axisLabel: { color: p.mut }, splitLine: { lineStyle: { color: p.line } } };
      const fmt = cfg.fmt ?? ((v: number) => String(v));
      const cat = { type: 'category' as const, data: rows.map((r) => r.label), ...axis, splitLine: { show: false },
        axisLabel: { color: p.mut, rotate: cfg.rotate ?? 0, interval: 0 }, inverse: !!cfg.horizontal };
      const val = { type: 'value' as const, ...axis, max: cfg.max, axisLabel: { color: p.mut, formatter: (v: number) => fmt(v) } };
      const bars = {
        type: 'bar' as const, name: 'bars',
        data: rows.map((r) => ({ value: r.value, itemStyle: {
          color: p.s1, opacity: fade(store.inScope(key, r.code), any) * (r.partial ? 0.55 : 1),
          borderColor: p.s1, borderType: r.partial ? ('dashed' as const) : ('solid' as const), borderWidth: r.partial ? 1 : 0 } })),
      };
      const series: unknown[] = [bars];
      const yAxis: unknown[] = cfg.horizontal ? [] : [val];
      if (cfg.line) {
        series.push({ type: 'line', name: cfg.line.name, yAxisIndex: 1, data: cfg.line.data, symbol: 'circle', symbolSize: 6,
          lineStyle: { color: p.s2, width: 2 }, itemStyle: { color: p.s2 } });
        const lf = cfg.line.fmt ?? ((v: number) => String(v));
        yAxis.push({ type: 'value', ...axis, splitLine: { show: false }, min: cfg.line.min, max: cfg.line.max, axisLabel: { color: p.mut, formatter: (v: number) => lf(v) } });
      }
      chart.setOption({
        animation: false,
        grid: { left: cfg.left ?? 56, right: cfg.line ? 44 : 20, top: cfg.line ? 28 : 10, bottom: cfg.bottom ?? 28 },
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: p.card, borderColor: p.line,
          textStyle: { color: p.ink }, confine: true,
          formatter: (a: unknown) => rows[(a as { dataIndex: number }[])[0]?.dataIndex ?? 0]?.tip ?? '' },
        xAxis: cfg.horizontal ? val : cat,
        yAxis: cfg.horizontal ? cat : yAxis,
        series,
      } as EOption, true);
    },
  };
}
