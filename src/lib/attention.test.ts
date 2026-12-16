// Tests for the Executive summary rules (run with `npm test`; uses Node's built-in test runner, no extra dependency).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attention, attentionCfg, headline, DEFAULT_ATTENTION, type AttentionInput, type Snap } from './attention.ts';

const C = DEFAULT_ATTENTION;
const snap = (o: Partial<Snap> = {}): Snap => ({ rev: 100000, ord: 100, late: 0.05, ln: 100, deliv: 12, review: 4.2, ...o });
const input = (o: Partial<AttentionInput> = {}): AttentionInput => ({
  cur: snap(), prev: snap(), yoy: null, curLabel: 'Aug 2018', prevLabel: 'Jul 2018', yoyLabel: 'Aug 2017',
  states: [], cats: [], catsYoy: [], sellers: [], lateStreak: 0, ...o,
});
const money = (v: number): string => `$${Math.round(v)}`;

test('quiet month gives one calm card', () => {
  const cards = attention(input(), C);
  assert.equal(cards.length, 1);
  assert.equal(cards[0]?.title, 'Nothing needs attention');
});

test('late rate up 1 pp or more is an alert that names the biggest state and the review drop', () => {
  const cards = attention(input({
    cur: snap({ late: 0.064, review: 4.12 }), prev: snap({ late: 0.056, review: 4.15 }),
    states: [
      { label: 'BA', cur: snap({ late: 0.12 }), prev: snap({ late: 0.07 }) },
      { label: 'SP', cur: snap({ late: 0.06 }), prev: snap({ late: 0.05 }) },
      { label: 'AC', cur: snap({ late: 0.5, ln: 5 }), prev: snap({ late: 0.0, ln: 5 }) }, // too few orders to name
    ],
    lateStreak: 2,
  }), C);
  // 0.8 pp is under the 1 pp threshold: no alert yet
  assert.ok(cards.every((c) => c.tone !== 'alert'));
  const hot = attention(input({
    cur: snap({ late: 0.071, review: 4.12 }), prev: snap({ late: 0.056, review: 4.15 }),
    states: [
      { label: 'BA', cur: snap({ late: 0.12 }), prev: snap({ late: 0.07 }) },
      { label: 'AC', cur: snap({ late: 0.5, ln: 5 }), prev: snap({ late: 0.0, ln: 5 }) },
    ],
    lateStreak: 2,
  }), C);
  assert.equal(hot[0]?.tone, 'alert');
  assert.match(hot[0]?.title ?? '', /Late rate 7\.1%, up 1\.5 pp vs Jul 2018/);
  assert.match(hot[0]?.body ?? '', /state BA \(\+5\.0 pp\)/);
  assert.doesNotMatch(hot[0]?.body ?? '', /AC/);
  assert.match(hot[0]?.body ?? '', /Reviews fell 0\.03/);
  assert.match(hot[0]?.body ?? '', /Up 2 months running/);
});

test('review drop alone is an alert', () => {
  const cards = attention(input({ cur: snap({ review: 4.0 }), prev: snap({ review: 4.2 }) }), C);
  assert.equal(cards[0]?.tone, 'alert');
  assert.match(cards[0]?.title ?? '', /review fell to 4\.00, down 0\.20/);
});

test('category that fell: watch, says fewer orders not smaller ones; small categories are ignored', () => {
  const cards = attention(input({
    cur: snap({ rev: 99000 }),
    cats: [
      { label: 'Furniture', prev: snap({ rev: 10000, ord: 50 }), cur: snap({ rev: 9100, ord: 46 }) },
      { label: 'Tiny', prev: snap({ rev: 100, ord: 1 }), cur: snap({ rev: 10, ord: 1 }) },
    ],
  }), C);
  assert.equal(cards.length, 1);
  assert.equal(cards[0]?.tone, 'watch');
  assert.equal(cards[0]?.title, 'Furniture revenue −9% vs Jul 2018');
  assert.match(cards[0]?.body ?? '', /Orders −8%: fewer orders, not smaller ones/);
});

test('revenue fall: watch at 5%, alert at 15%', () => {
  assert.equal(attention(input({ cur: snap({ rev: 94000 }) }), C)[0]?.tone, 'watch');
  assert.equal(attention(input({ cur: snap({ rev: 80000 }) }), C)[0]?.tone, 'alert');
  assert.equal(attention(input({ cur: snap({ rev: 97000 }) }), C)[0]?.title, 'Nothing needs attention');
});

test('seller with a big and rising share of late orders is a watch card; Other-style small shares are not', () => {
  const cards = attention(input({
    cur: snap({ late: 0.2, ln: 100 }), prev: snap({ late: 0.2, ln: 100 }),
    sellers: [
      { label: 'Seller 7', cur: snap({ late: 0.28, ln: 50 }), prev: snap({ late: 0.18, ln: 50 }) }, // 14 of 20 vs 9 of 20
      { label: 'Seller 2', cur: snap({ late: 0.1, ln: 50 }), prev: snap({ late: 0.1, ln: 50 }) },
    ],
  }), C);
  assert.equal(cards.length, 1);
  assert.equal(cards[0]?.title, 'Seller 7 carries 70% of late orders');
  assert.match(cards[0]?.body ?? '', /Up from 45% in Jul 2018/);
});

test('good news needs the thresholds: revenue +48% YoY, names the two biggest category gains', () => {
  const cards = attention(input({
    cur: snap({ rev: 148000, deliv: 11, late: 0.05, review: 4.3 }), prev: snap({ rev: 148000 }),
    yoy: snap({ rev: 100000, deliv: 12.2, late: 0.07, review: 4.2 }),
    catsYoy: [
      { label: 'Health', cur: snap({ rev: 30000 }), prev: snap({ rev: 10000 }) },
      { label: 'Watches', cur: snap({ rev: 20000 }), prev: snap({ rev: 10000 }) },
      { label: 'Toys', cur: snap({ rev: 9000 }), prev: snap({ rev: 9500 }) },
    ],
  }), C);
  const titles = cards.map((c) => c.title);
  assert.ok(cards.every((c) => c.tone === 'good'));
  assert.deepEqual(titles, ['Revenue +48% year over year', 'Delivery 1.2 days faster than Aug 2017', 'Late rate down 2 pp on Aug 2017', 'Reviews up 0.10 on Aug 2017']);
  assert.equal(cards[0]?.body, 'Health and Watches lead growth.');
});

test('alerts come before watch before good, and max_cards caps the list', () => {
  const cards = attention(input({
    cur: snap({ rev: 148000, late: 0.09 }), prev: snap({ rev: 140000, late: 0.05 }), yoy: snap({ rev: 100000, late: 0.09 }),
  }), { ...C, max_cards: 1 });
  assert.equal(cards.length, 1);
  assert.equal(cards[0]?.tone, 'alert');
});

test('no earlier period: no comparison cards, says so', () => {
  const cards = attention(input({ prev: null }), C);
  assert.match(cards[0]?.body ?? '', /no earlier period/);
});

test('empty view gives no cards and the empty headline', () => {
  const none = snap({ rev: 0, ord: 0, late: null, ln: 0, deliv: null, review: null });
  assert.deepEqual(attention(input({ cur: none }), C), []);
  assert.equal(headline(input({ cur: none }), C, money), 'No orders match these filters.');
});

test('headline: rose and up on last year, but late rising', () => {
  const h = headline(input({
    cur: snap({ rev: 99000000, late: 0.07 }), prev: snap({ rev: 96000000, late: 0.056 }), yoy: snap({ rev: 67000000 }),
  }), C, (v) => `$${Math.round(v / 1000)}K`);
  assert.equal(h, 'Aug 2018 revenue rose 3.1% to $990K and is up 47.8% on last year, but late deliveries are rising.');
});

test('headline: fell, no year-ago month, late easing; flat reads as flat', () => {
  assert.equal(headline(input({ cur: snap({ rev: 90000, late: 0.03 }), prev: snap({ rev: 100000, late: 0.05 }) }), C, money),
    'Aug 2018 revenue fell 10% to $900, and late deliveries are easing.');
  assert.equal(headline(input({ cur: snap({ rev: 100200 }) }), C, money), 'Aug 2018 revenue was flat at $1002.');
});

test('config merges over defaults and ignores junk', () => {
  const c = attentionCfg({ max_cards: 3, late: { alert_pp: 2, junk: 'x' } } as never);
  assert.equal(c.max_cards, 3);
  assert.equal(c.late.alert_pp, 2);
  assert.equal(c.late.min_orders, 30);
  assert.equal(attentionCfg(null).good.days_yoy, 0.5);
});
