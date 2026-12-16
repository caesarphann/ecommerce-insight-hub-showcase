// Loads the compact order-item table once and exposes typed column arrays (SPEC data model, decisions #3, #13).
const files = import.meta.glob('../data/*.json', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

export interface MetricDef { label: string; definition: string; format: string; better: 'higher' | 'lower' }
export interface Meta {
  dataset: string; built: string; source: string; license: string; rows: number; orders: number; epoch: string;
  lookups: { cat: string[]; state: string[]; seller: string[]; status: string[]; stage: string[]; pay?: string[] };
  months: { months: string[]; orders: number[]; partial: boolean[]; window: [string, string] | null };
  metrics: Record<string, MetricDef>;
  funnel?: { steps: { name: string; rule: string }[]; won: string[]; lost: string[]; open: string[]; quality: { name: string; rule: string }[]; window_days?: number };
  attention?: Partial<import('./attention').AttentionCfg>; // config/attention.yml (Executive summary thresholds)
  data_end?: number;
  funnel_totals?: { ordered: number; approved: number; shipped: number; delivered: number; lost: number; open: number };
}
export interface Insight { id: string; tone: 'good' | 'bad' | 'flat'; text: string }
export interface Insights { window: [string, string] | null; months: Record<string, Insight[]> }
type Col = (number | null)[];
export interface Cols {
  day: Col; cat: Col; state: Col; seller: Col; status: Col; price: Col; freight: Col; first: Col;
  deliv: Col; late: Col; review: Col; stage: Col;
  pay?: Col; // payment type of the order's largest payment (lookups.pay); first rows only; absent before the rebuild data
  repeat?: Col; // absent in files built before Milestone 4
  appr?: Col; ship?: Col; // days from purchase to approval / carrier pick-up; absent before the 30-day funnel (#31)
}
export interface Data { meta: Meta; n: number; cols: Cols }

export class DataMissing extends Error {}

export async function loadData(): Promise<Data> {
  const ordersUrl = files['../data/orders.json'];
  const metaUrl = files['../data/meta.json'];
  if (!ordersUrl || !metaUrl) throw new DataMissing('orders.json or meta.json is not in src/data');
  const [o, m] = await Promise.all([fetch(ordersUrl), fetch(metaUrl)]);
  if (!o.ok || !m.ok) throw new Error(`Data request failed (${o.status}/${m.status})`);
  const orders = (await o.json()) as { n: number; cols: Cols };
  return { meta: (await m.json()) as Meta, n: orders.n, cols: orders.cols };
}

/** insights.json is optional (older builds have none); the page then hides the panel. */
export async function loadInsights(): Promise<Insights | null> {
  const url = files['../data/insights.json'];
  if (!url) return null;
  try { const r = await fetch(url); return r.ok ? ((await r.json()) as Insights) : null; } catch { return null; }
}
