import test from 'node:test';
import assert from 'node:assert/strict';
import { findNoBuyPathPages, parseCsv, renderMarkdown } from '../src/opportunity-rules.mjs';

const row = (path, clicks, extra = {}) => ({ site: 'ergodesk.shop', path, page_type: 'guide', impressions_90d: '900', clicks_90d: String(clicks), url: `https://ergodesk.shop${path}`, ...extra });
const withLink = '<a rel="nofollow sponsored noopener" href="x" data-link-type="amazon_affiliate">Check</a>';
const noLink = '<p>Just reading</p><a href="/desks/">All desks</a>';
const pages = (map) => (p) => (p in map ? map[p] : null);

test('a page with search clicks and no affiliate link is flagged with the numbers in the evidence', () => {
  const { opportunities } = findNoBuyPathPages({ rows: [row('/guides/a/', 12)], readHtml: pages({ '/guides/a/': noLink }) });
  assert.equal(opportunities.length, 1);
  assert.equal(opportunities[0].id, 'OPP-ergodesk.shop-1');
  assert.deepEqual(opportunities[0].pages, ['/guides/a/']);
  assert.ok(opportunities[0].evidence.join(' ').includes('12 search clicks'));
  assert.ok(opportunities[0].evidence.join(' ').includes('900 impressions'));
  assert.equal(opportunities[0].confidence, 'low');
  assert.equal(opportunities[0].status, 'proposed');
});

test('a page with an affiliate link is not flagged', () => {
  const { opportunities } = findNoBuyPathPages({ rows: [row('/guides/a/', 50)], readHtml: pages({ '/guides/a/': withLink }) });
  assert.equal(opportunities.length, 0);
});

test('a page below 5 clicks is not flagged', () => {
  const { opportunities, skipped } = findNoBuyPathPages({ rows: [row('/guides/a/', 4)], readHtml: pages({ '/guides/a/': noLink }) });
  assert.equal(opportunities.length, 0);
  assert.equal(skipped.length, 0);
});

test('confidence is medium from 20 clicks', () => {
  const { opportunities } = findNoBuyPathPages({ rows: [row('/guides/a/', 20)], readHtml: pages({ '/guides/a/': noLink }) });
  assert.equal(opportunities[0].confidence, 'medium');
});

test('empty impressions or clicks skips the row with a reason', () => {
  const { opportunities, skipped } = findNoBuyPathPages({
    rows: [row('/a/', '', {}), row('/b/', 9, { impressions_90d: '' })],
    readHtml: pages({ '/a/': noLink, '/b/': noLink }),
  });
  assert.equal(opportunities.length, 0);
  assert.deepEqual(skipped.map((s) => s.path), ['/a/', '/b/']);
  assert.ok(skipped.every((s) => s.reason === 'missing impressions or clicks'));
});

test('missing built HTML skips the row with a reason', () => {
  const { opportunities, skipped } = findNoBuyPathPages({ rows: [row('/gone/', 30)], readHtml: pages({}) });
  assert.equal(opportunities.length, 0);
  assert.deepEqual(skipped, [{ path: '/gone/', reason: 'built page not found' }]);
});

test('expected_impact always starts with the estimate label and promises no number', () => {
  const { opportunities } = findNoBuyPathPages({ rows: [row('/guides/a/', 30)], readHtml: pages({ '/guides/a/': noLink }) });
  assert.ok(opportunities[0].expected_impact.startsWith('Estimate, not a guarantee: '));
  assert.doesNotMatch(opportunities[0].expected_impact, /\d+\s*%|\$\d/);
  assert.ok(opportunities[0].hypothesis.startsWith('Hypothesis: '));
});

test('output is sorted by clicks descending and ids follow that order', () => {
  const { opportunities } = findNoBuyPathPages({
    rows: [row('/low/', 6), row('/high/', 40), row('/mid/', 15)],
    readHtml: pages({ '/low/': noLink, '/high/': noLink, '/mid/': noLink }),
  });
  assert.deepEqual(opportunities.map((o) => o.pages[0]), ['/high/', '/mid/', '/low/']);
  assert.deepEqual(opportunities.map((o) => o.id), ['OPP-ergodesk.shop-1', 'OPP-ergodesk.shop-2', 'OPP-ergodesk.shop-3']);
});

test('parseCsv handles quoted commas and quotes', () => {
  const rows = parseCsv('a,b\n"x, y","say ""hi"""\n');
  assert.deepEqual(rows, [{ a: 'x, y', b: 'say "hi"' }]);
});

test('renderMarkdown separates evidence from hypothesis and lists skipped rows', () => {
  const result = findNoBuyPathPages({ rows: [row('/guides/a/', 12), row('/gone/', 30)], readHtml: pages({ '/guides/a/': noLink }) });
  const md = renderMarkdown('ergodesk.shop', result, '2026-12-02');
  assert.match(md, /### OPP-ergodesk\.shop-1/);
  assert.match(md, /\*\*Evidence:\*\*/);
  assert.match(md, /\*\*Hypothesis:\*\*/);
  assert.match(md, /## Skipped rows/);
  assert.match(md, /built page not found/);
  assert.doesNotMatch(md, /\u2014/);
});
