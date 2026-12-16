export const money = (v: number, compact = false): string => {
  if (compact) {
    const a = Math.abs(v);
    if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
    if (a >= 1e3) return `$${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  }
  return `$${Math.round(v).toLocaleString('en-US')}`;
};
export const int = (v: number): string => Math.round(v).toLocaleString('en-US');
export const pct = (v: number, d = 1): string => `${(v * 100).toFixed(d)}%`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2017-03" -> "Mar 2017" */
export const monthLabel = (ym: string): string => `${MON[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`;
/** "health_beauty" -> "Health beauty" */
export const catLabel = (c: string): string => { const s = c.replaceAll('_', ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
/** Tooltip html: a bold title and one line per fact. */
export const tipHtml = (title: string, lines: string[]): string => `<b>${title}</b><br/>${lines.join('<br/>')}`;
/** Share of a count, or null when the denominator is zero. */
export const rate = (num: number, den: number): number | null => (den > 0 ? num / den : null);
