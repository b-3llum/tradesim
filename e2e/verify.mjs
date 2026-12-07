// End-to-end Definition-of-Done check. Usage: node e2e/verify.mjs [baseUrl]
import { chromium } from '@playwright/test';

const BASE = process.argv[2] || 'http://localhost:5199/';
const results = [];
const errors = [];
let failed = false;
const check = (name, cond, detail = '') => {
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
  if (!cond) failed = true;
};
const money = (txt) => Number(String(txt).replace(/[^0-9.\-−]/g, '').replace('−', '-'));
const near = (a, b, eps = 0.0051) => Math.abs(a - b) <= eps;
const usd = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));

await page.clock.install({ time: new Date('2026-12-07T14:30:00') });
await page.goto(BASE);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="sim-badge"]');
check('Simulated market data badge visible', await page.isVisible('[data-testid="sim-badge"]'));

const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('tradesim:v1') || 'null'));
const headerCash = async () => money(await page.textContent('[data-testid="header-cash"]'));
const tick = (ms = 3000) => page.clock.runFor(ms);

async function trade(side, shares) {
  await page.click(`[data-testid="side-${side}"]`);
  await page.fill('[data-testid="shares-input"]', String(shares));
  const est = await page.textContent('[data-testid="est-total"]');
  await page.click('[data-testid="confirm-trade"]');
  return est;
}

// 1. Buy 0.5 NVDA
await page.goto(BASE + '#/markets/NVDA');
await page.waitForSelector('[data-testid="price-chart"]');
const cash0 = await headerCash();
const est1 = await trade('buy', '0.5');
const cash1 = await headerCash();
check('Buy 0.5 NVDA: cash drops by shown total', near(cash0 - cash1, money(est1), 0.011), `before ${usd(cash0)} after ${usd(cash1)} shown ${est1}`);
let st = await store();
const p1 = st.transactions[0]?.price;
await page.goto(BASE + '#/holdings');
check('Holding NVDA appears', await page.isVisible('[data-testid="holding-row-NVDA"]'));

// 2. Buy more at a different price
await tick(9000);
await page.goto(BASE + '#/markets/NVDA');
await trade('buy', '1');
st = await store();
const p2 = st.transactions[1]?.price;
const expAvg = (0.5 * p1 + 1 * p2) / 1.5;
check('Second buy at a different price', p1 !== p2, `p1=${p1} p2=${p2}`);
check('Average cost = weighted average (state)', Math.abs(st.holdings.NVDA.avgCost - expAvg) < 1e-9, `${st.holdings.NVDA.avgCost} vs ${expAvg}`);
await page.goto(BASE + '#/holdings');
const avgShown = await page.textContent('[data-testid="avg-cost-NVDA"]');
check('Average cost displayed correctly', money(avgShown) === Number(expAvg.toFixed(2)), `${avgShown} vs ${usd(expAvg)}`);

// 3. Sell 0.25
await tick(6000);
await page.goto(BASE + '#/markets/NVDA');
await trade('sell', '0.25');
st = await store();
const sellTx = st.transactions[2];
check('Sell 0.25: avg cost unchanged', Math.abs(st.holdings.NVDA.avgCost - expAvg) < 1e-9);
check('Sell 0.25: shares = 1.25', Math.abs(st.holdings.NVDA.shares - 1.25) < 1e-9);
const expReal = (sellTx.price - expAvg) * 0.25;
check('Realized P/L recorded', Math.abs(st.realizedPL - expReal) < 1e-9 && Math.abs(sellTx.realizedPL - expReal) < 1e-9, `${st.realizedPL}`);
await page.goto(BASE + '#/holdings');
const realShown = await page.textContent('[data-testid="realized-pl"]');
check('Realized P/L displayed', near(money(realShown), expReal), realShown);

// 4. Over-cash buy
await page.goto(BASE + '#/markets/NVDA');
let before = JSON.stringify(await store());
await trade('buy', '100000');
check('Over-cash buy shows error', await page.isVisible('[data-testid="trade-error"]'), await page.textContent('[data-testid="trade-error"]').catch(() => ''));
check('Over-cash buy changes nothing', JSON.stringify(await store()) === before);

// 5. Oversell
before = JSON.stringify(await store());
await trade('sell', '5');
check('Oversell shows error', await page.isVisible('[data-testid="trade-error"]'), await page.textContent('[data-testid="trade-error"]').catch(() => ''));
check('Oversell changes nothing', JSON.stringify(await store()) === before);

// Invalid inputs
for (const bad of ['', '0', '-1', 'abc', '0.12345']) {
  await page.click('[data-testid="side-buy"]');
  await page.fill('[data-testid="shares-input"]', bad);
  await page.click('[data-testid="confirm-trade"]').catch(() => {});
  const visible = await page.isVisible('[data-testid="trade-error"]') || (await page.locator('.field-error').count()) > 0;
  const btnDisabled = await page.isDisabled('[data-testid="confirm-trade"]');
  check(`Invalid input "${bad}" shows inline error`, visible, btnDisabled ? '(button disabled)' : '');
}
check('Invalid inputs change nothing', JSON.stringify(await store()) === before);

// Watchlist star from detail page
await page.click('[data-testid="detail-star"]');
st = await store();
check('Star adds to watchlist', st.watchlist.includes('NVDA'));

// 6. Timeframes
const sigs = {};
for (const tf of ['1D', '1W', '1M', '3M', '1Y']) {
  await page.click(`[data-testid="tf-${tf}"]`);
  await page.waitForTimeout(50);
  const path = await page.locator('[data-testid="price-chart"] .recharts-area-curve').first().getAttribute('d').catch(() => null);
  sigs[tf] = (path || '') + '|' + (await page.textContent('[data-testid="period-change"]'));
}
const distinct = new Set(Object.values(sigs)).size;
check('Every timeframe button changes the chart', distinct === 5 && !Object.values(sigs).some((v) => v.startsWith('|')), `${distinct}/5 distinct`);
// seeded: same 1Y chart after reload

// 7. Reload persistence
const snapCount = (await store()).snapshots.length;
await page.reload();
await page.waitForSelector('[data-testid="sim-badge"]');
st = await store();
check('Reload: state persisted', st.transactions.length === 3 && Math.abs(st.holdings.NVDA.shares - 1.25) < 1e-9 && st.watchlist.includes('NVDA'));
await page.goto(BASE + '#/history');
check('Reload: history shows 3 rows', (await page.locator('[data-testid="tx-row"]').count()) === 3);
const firstRow = await page.locator('[data-testid="tx-row"]').first().textContent();
await page.click('[data-testid="sort-toggle"]');
const firstRowAfter = await page.locator('[data-testid="tx-row"]').first().textContent();
check('History sort toggle reorders', firstRow !== firstRowAfter && /SELL/i.test(firstRow) && /BUY/i.test(firstRowAfter));
await page.goto(BASE + '#/watchlist');
check('Reload: watchlist shows NVDA', await page.isVisible('[data-testid="watch-row-NVDA"]'));
async function fresh1Y() {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await c.newPage();
  await p.clock.install({ time: new Date('2026-12-07T14:30:00') });
  await p.goto(BASE + '#/markets/TSLA');
  await p.click('[data-testid="tf-1Y"]');
  const d = await p.locator('[data-testid="price-chart"] .recharts-area-curve').first().getAttribute('d');
  await c.close();
  return d;
}
const fa = await fresh1Y(), fb = await fresh1Y();
check('Seeded history identical across fresh loads', !!fa && fa === fb);

// Snapshots every 30s of ticks
await tick(31000);
check('Snapshot recorded after 30s of ticks', (await store()).snapshots.length > snapCount - 0);

// Dashboard & markets
await page.goto(BASE + '#/dashboard');
check('Dashboard perf chart renders', (await page.locator('[data-testid="perf-chart"] .recharts-area-curve').count()) > 0);
check('Dashboard allocation pie renders', (await page.locator('[data-testid="alloc-chart"] .recharts-pie-sector').count()) >= 2);
await page.goto(BASE + '#/markets');
const searchSel = '[data-testid="market-search"]';
await page.fill(searchSel, 'micro');
const rowsMicro = await page.locator('[data-testid="market-table"] [data-testid^="row-"]').count();
await page.fill(searchSel, 'tsla');
const rowsTsla = await page.locator('[data-testid="market-table"] [data-testid^="row-"]').count();
check('Market search by name and ticker', rowsMicro === 1 && rowsTsla === 1, `${rowsMicro}, ${rowsTsla}`);
await page.fill(searchSel, '');

// Theme switch
const th0 = await page.getAttribute('html', 'data-theme');
await page.click('[data-testid="theme-toggle"]');
await page.waitForTimeout(300);
const th1 = await page.getAttribute('html', 'data-theme');
const bg1 = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
check('Theme toggle switches theme', th0 !== th1 && ['light', 'dark'].includes(th1), `${th0} -> ${th1} (${bg1})`);
await page.reload();
await page.waitForSelector('[data-testid="sim-badge"]');
check('Theme persists across reload', (await page.getAttribute('html', 'data-theme')) === th1);
await page.click('[data-testid="theme-toggle"]');
await page.waitForTimeout(300);
check('Theme toggles back', (await page.getAttribute('html', 'data-theme')) === th0);

// 8. Reset
await page.click('[data-testid="open-reset"]');
await page.click('[data-testid="reset-cancel"]');
await page.waitForTimeout(250);
check('Reset cancel keeps state', (await store()).transactions.length === 3);
await page.click('[data-testid="open-reset"]');
await page.click('[data-testid="reset-confirm"]');
st = await store();
check('Reset: $100,000 cash, no holdings, no history', st.cash === 100000 && Object.keys(st.holdings).length === 0 && st.transactions.length === 0);
check('Reset: header shows $100,000.00', (await page.textContent('[data-testid="header-cash"]')) === '$100,000.00');
// Undo toast restores, then reset again for the remaining checks
check('Undo toast shown after reset', await page.isVisible('[data-testid="toast-action"]'));
await page.click('[data-testid="toast-action"]');
check('Undo restores previous portfolio', (await store()).transactions.length === 3);
await page.click('[data-testid="open-reset"]');
await page.click('[data-testid="reset-confirm"]');
await page.waitForTimeout(250);
check('Reset again: state cleared, dialog closed', (await store()).transactions.length === 0 && !(await page.isVisible('[data-testid="reset-dialog"]')));
await page.goto(BASE + '#/holdings');
check('Reset: holdings empty', (await page.locator('[data-testid^="holding-row-"]').count()) === 0);
await page.goto(BASE + '#/history');
check('Reset: history empty', (await page.locator('[data-testid="tx-row"]').count()) === 0);

// Responsive smoke test
await page.setViewportSize({ width: 820, height: 1000 });
await page.goto(BASE + '#/markets/AAPL');
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
check('Tablet width (820px): no page-level horizontal overflow', !overflow);
await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/tablet.png' : '/dev/null' }).catch(() => {});

check('No console errors/warnings', errors.length === 0, errors.slice(0, 5).join(' | '));
console.log(results.join('\n'));
await browser.close();
process.exit(failed ? 1 : 0);
