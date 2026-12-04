import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsInlineScript } from '../src/index.mjs';

const id = 'G-TEST123456';
const COLLECT = { name: 'https://www.google-analytics.com/g/collect?v=2&tid=G-TEST123456' };

// A stub page: location.search and location.hash change when history.replaceState is called, as in a browser.
function setup({ search = '?a=B0AAA&b=B0BBB', hash = '#s', referrer = '', options, entries = [], noHistory = false } = {}) {
  const order = [];
  const window = {};
  window.dataLayer = [];
  const push = window.dataLayer.push.bind(window.dataLayer);
  window.dataLayer.push = (a) => { if (a[0] === 'config') order.push('config'); return push(a); };
  const location = { origin: 'https://ergodesk.shop', host: 'ergodesk.shop', pathname: '/desks/compare/', search, hash };
  const replaced = [];
  const history = noHistory ? undefined : {
    state: null,
    replaceState(_s, _t, url) {
      order.push('replace');
      replaced.push(url);
      const q = url.indexOf('?');
      const h = url.indexOf('#');
      location.search = q < 0 ? '' : url.slice(q, h < 0 ? undefined : h);
      location.hash = h < 0 ? '' : url.slice(h);
    },
  };
  const performance = { getEntriesByType: () => entries };
  const timers = [];
  const setIntervalStub = (fn) => { timers.push(fn); return timers.length; };
  const cleared = [];
  const clearIntervalStub = (n) => cleared.push(n);
  const document = { referrer, body: { dataset: { pageType: 'compare' } }, addEventListener() {} };
  const args = ['window', 'document', 'location', 'history', 'performance', 'setInterval', 'clearInterval', analyticsInlineScript(id, options)];
  new Function(...args)(window, document, location, history, performance, setIntervalStub, clearIntervalStub);
  const events = () => window.dataLayer.map((a) => Array.from(a)).filter((c) => c[0] === 'event');
  const tick = (n = 1) => { for (let i = 0; i < n; i += 1) timers[0] && timers[0](); };
  return { window, location, replaced, order, timers, cleared, events, tick, entries };
}

test('the query is hidden before the config call and kept in __ergoSearch', () => {
  const s = setup();
  assert.deepEqual(s.order, ['replace', 'config']);
  assert.equal(s.window.__ergoSearch, '?a=B0AAA&b=B0BBB');
  assert.equal(s.location.search, '');
});

test('the fragment stays in the address bar (the Finder keeps its answers there)', () => {
  const s = setup({ hash: '#age=9-10' });
  assert.deepEqual(s.replaced, ['/desks/compare/#age=9-10']);
  assert.equal(s.location.hash, '#age=9-10');
});

test('the query comes back after Google first request, with the current fragment', () => {
  const s = setup({ entries: [COLLECT] });
  assert.equal(s.location.search, '');
  s.location.hash = '#later';
  s.tick();
  assert.equal(s.location.search, '?a=B0AAA&b=B0BBB');
  assert.equal(s.location.hash, '#later');
  assert.equal(s.cleared.length, 1);
});

test('without a collect request the query comes back after 40 polls (10 seconds)', () => {
  const s = setup();
  s.tick(39);
  assert.equal(s.location.search, '');
  s.tick(1);
  assert.equal(s.location.search, '?a=B0AAA&b=B0BBB');
});

test('the query is not restored over an address the site rewrote itself', () => {
  const s = setup({ entries: [COLLECT] });
  s.location.search = '?a=B0AAA';
  s.tick();
  assert.equal(s.location.search, '?a=B0AAA');
});

test('hideQuery false leaves the address alone', () => {
  const s = setup({ options: { hideQuery: false } });
  assert.deepEqual(s.replaced, []);
  assert.equal(s.window.__ergoSearch, undefined);
  assert.equal(s.timers.length, 0);
  assert.equal(s.location.search, '?a=B0AAA&b=B0BBB');
  assert.deepEqual(s.order, ['config']);
});

test('no query means nothing is hidden and no timer runs', () => {
  const s = setup({ search: '' });
  assert.deepEqual(s.replaced, []);
  assert.equal(s.window.__ergoSearch, undefined);
  assert.equal(s.timers.length, 0);
});

test('a missing or failing history API does not stop the tracker', () => {
  const s = setup({ noHistory: true });
  assert.deepEqual(s.order, ['config']);
  s.window.ergoTrack('filter_use', { filter_name: 'sort', filter_value: 'price-asc' });
  assert.equal(s.events().length, 1);
});

test('every event carries a cut page_location and page_referrer', () => {
  const s = setup({ referrer: 'https://www.google.com/search?q=standing+desk#top' });
  s.window.ergoTrack('filter_use', { filter_name: 'sort', filter_value: 'price-asc' });
  s.window.ergoTrack('compare_view', { items_count: 2 });
  s.window.ergoTrack('page_not_found', { link_source: 'direct' });
  const ev = s.events();
  assert.equal(ev.length, 3);
  for (const e of ev) {
    assert.equal(e[2].page_location, 'https://ergodesk.shop/desks/compare/');
    assert.equal(e[2].page_referrer, 'https://www.google.com/search');
    assert.doesNotMatch(`${e[2].page_location}${e[2].page_referrer}`, /[?#]/);
  }
});

test('an empty referrer is sent as an empty page_referrer', () => {
  const s = setup();
  s.window.ergoTrack('compare_view', { items_count: 1 });
  assert.equal(s.events()[0][2].page_referrer, '');
});

test('an event after the query was restored still carries the cut location', () => {
  const s = setup({ entries: [COLLECT] });
  s.tick();
  assert.equal(s.location.search, '?a=B0AAA&b=B0BBB');
  s.window.ergoTrack('filter_use', { filter_name: 'category', filter_value: 'standing_desk' });
  const p = s.events()[0][2];
  assert.equal(p.page_location, 'https://ergodesk.shop/desks/compare/');
  assert.doesNotMatch(JSON.stringify(p), /B0AAA|\?a=/);
});

test('callers cannot override page_location or page_referrer', () => {
  const s = setup({ referrer: 'https://ref.example/x' });
  s.window.ergoTrack('compare_view', { items_count: 2, page_location: 'https://evil/?a=1#b', page_referrer: 'https://evil/?q=1' });
  const p = s.events()[0][2];
  assert.equal(p.page_location, 'https://ergodesk.shop/desks/compare/');
  assert.equal(p.page_referrer, 'https://ref.example/x');
});

test('the config call has the cut location and referrer and no query anywhere in the data layer', () => {
  const s = setup({ referrer: 'https://www.google.com/search?q=desk' });
  const config = s.window.dataLayer.map((a) => Array.from(a)).find((c) => c[0] === 'config');
  assert.equal(config[2].page_location, 'https://ergodesk.shop/desks/compare/');
  assert.equal(config[2].page_referrer, 'https://www.google.com/search');
  assert.doesNotMatch(JSON.stringify(s.window.dataLayer.map((a) => Array.from(a))), /B0AAA|q=desk/);
});

test('the generated script stays free of em dashes and form reads', () => {
  const js = analyticsInlineScript(id);
  assert.doesNotMatch(js, new RegExp(String.fromCharCode(0x2014)));
  assert.doesNotMatch(js, /\.value\b|FormData|\.elements\b/);
});
