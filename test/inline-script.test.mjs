import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsInlineScript } from '../src/index.mjs';

const id = 'G-TEST123456';

function setup({ pathname = '/desks/x/', pageType = 'product', referrer = '' } = {}) {
  const window = {};
  let onClick;
  const document = {
    referrer,
    body: { dataset: { pageType } },
    addEventListener: (t, fn) => { if (t === 'click') onClick = fn; },
  };
  const location = { origin: 'https://ergodesk.shop', host: 'ergodesk.shop', pathname, search: '?a=1', hash: '#b' };
  new Function('window', 'document', 'location', analyticsInlineScript(id))(window, document, location);
  const calls = () => window.dataLayer.map((a) => Array.from(a));
  // page_location and page_referrer ride on every event (checked in hide-query.test.mjs); drop them here.
  const events = () => calls().filter((c) => c[0] === 'event').map((c) => [c[0], c[1], Object.fromEntries(Object.entries(c[2] || {}).filter(([k]) => k !== 'page_location' && k !== 'page_referrer'))]);
  const click = (anchor) => onClick({ target: { closest: () => anchor } });
  return { window, calls, events, click };
}

const amazon = (extra = {}) => ({
  href: 'https://www.amazon.com/dp/B0X?tag=t-20',
  host: 'www.amazon.com',
  dataset: { linkType: 'amazon_affiliate', placement: 'card', product: 'abc', content: 'g1', position: '3', ...extra },
});

test('page location drops query and fragment', () => {
  const config = setup().calls().find((c) => c[0] === 'config');
  assert.equal(config[2].page_location, 'https://ergodesk.shop/desks/x/');
  assert.equal(config[2].allow_google_signals, false);
  assert.equal(config[2].allow_ad_personalization_signals, false);
});

test('referrer is cut to origin plus path', () => {
  const config = setup({ referrer: 'https://www.google.com/search?q=standing+desk#x' }).calls().find((c) => c[0] === 'config');
  assert.equal(config[2].page_referrer, 'https://www.google.com/search');
});

test('affiliate click carries the whitelisted params', () => {
  const s = setup();
  s.click(amazon());
  assert.equal(s.events().length, 1);
  assert.deepEqual(s.events()[0].slice(1), ['affiliate_click', { link_type: 'amazon_affiliate', placement: 'card', product_id: 'abc', content_id: 'g1', position: 3, page_type: 'product' }]);
});

test('unknown placement becomes unknown and unknown page type becomes other', () => {
  const s = setup({ pageType: 'weird' });
  s.click(amazon({ placement: '12.5 lb' }));
  const p = s.events()[0][2];
  assert.equal(p.placement, 'unknown');
  assert.equal(p.page_type, 'other');
});

test('missing placement is sent as unknown', () => {
  const s = setup();
  s.click(amazon({ placement: undefined }));
  assert.equal(s.events()[0][2].placement, 'unknown');
});

test('value guard drops product_id over 100 chars and values containing @', () => {
  const s = setup();
  s.click(amazon({ product: 'x'.repeat(101), content: 'a@b.com' }));
  const p = s.events()[0][2];
  assert.equal('product_id' in p, false);
  assert.equal('content_id' in p, false);
  assert.equal(p.link_type, 'amazon_affiliate');
});

test('position must be a whole number under 100000', () => {
  const s = setup();
  s.click(amazon({ position: '2.5' }));
  s.click(amazon({ position: '100000' }));
  assert.equal('position' in s.events()[0][2], false);
  assert.equal('position' in s.events()[1][2], false);
});

test('non-whitelisted params and unknown events are dropped', () => {
  const s = setup();
  s.window.ergoTrack('affiliate_click', { email: 'x', placement: 'card' });
  s.window.ergoTrack('made_up_event', { placement: 'card' });
  assert.equal(s.events().length, 1);
  assert.equal('email' in s.events()[0][2], false);
});

test('outbound click sends host only', () => {
  const s = setup();
  s.click({ href: 'https://maker.com/x?q=1', host: 'maker.com', dataset: { linkType: 'maker' } });
  s.click({ href: 'https://other.org/y', host: 'other.org', dataset: {} });
  assert.deepEqual(s.events()[0].slice(1), ['outbound_click', { link_host: 'maker.com', link_type: 'maker', page_type: 'product' }]);
  assert.equal(s.events()[1][2].link_type, 'other');
});

test('same-host, mailto, tel and href-less anchors send nothing', () => {
  const s = setup();
  s.click({ href: 'https://ergodesk.shop/guides/', host: 'ergodesk.shop', dataset: {} });
  s.click({ href: 'mailto:a@b.com', host: '', dataset: {} });
  s.click({ href: 'tel:123', host: '', dataset: {} });
  s.click({ href: '', host: '', dataset: {} });
  s.click(null);
  assert.equal(s.events().length, 0);
});

test('internal click fires only with data-track-internal', () => {
  const s = setup();
  s.click({ href: 'https://ergodesk.shop/guides/', host: 'ergodesk.shop', dataset: { linkType: 'guide', placement: 'hero', content: 'g2' } });
  assert.equal(s.events().length, 0);
  s.click({ href: 'https://ergodesk.shop/guides/', host: 'ergodesk.shop', dataset: { trackInternal: '', linkType: 'guide', placement: 'hero', content: 'g2' } });
  assert.deepEqual(s.events()[0].slice(1), ['internal_click', { link_type: 'guide', placement: 'hero', content_id: 'g2', page_type: 'product' }]);
});

test('click on a child element fires once through closest', () => {
  const s = setup();
  s.click(amazon());
  assert.equal(s.events().length, 1);
});

test('missing gtag does not throw', () => {
  const s = setup();
  delete s.window.gtag;
  assert.doesNotThrow(() => { s.window.ergoTrack('affiliate_click', { placement: 'card' }); s.click(amazon()); });
});

test('page_not_found sends link_source from the whitelist', () => {
  const s = setup();
  s.window.ergoTrack('page_not_found', { link_source: 'direct' });
  assert.deepEqual(s.events()[0].slice(1), ['page_not_found', { link_source: 'direct', page_type: 'product' }]);
});

// ---- v0.2: remaining events, middle click, SVG links, read depth, toc ----

function setupScroll({ height = 4000, view = 1000, body = { pageType: 'guide', content: 'best-desks', readDepth: '' } } = {}) {
  const window = { innerHeight: view, scrollY: 0 };
  const handlers = {};
  window.addEventListener = (t, fn) => { handlers[t] = fn; };
  const document = {
    referrer: '',
    body: { dataset: body },
    documentElement: { scrollHeight: height },
    addEventListener: (t, fn) => { handlers[t] = fn; },
  };
  const location = { origin: 'https://ergodesk.shop', host: 'ergodesk.shop', pathname: '/guides/x/', search: '', hash: '' };
  new Function('window', 'document', 'location', analyticsInlineScript(id))(window, document, location);
  const events = () => window.dataLayer.map((a) => Array.from(a)).filter((c) => c[0] === 'event');
  const scrollTo = (y) => { window.scrollY = y; handlers.scroll && handlers.scroll(); };
  return { events, scrollTo, handlers, window };
}

test('read_depth fires 25, 50, 75, 100 once each, with content id', () => {
  const s = setupScroll();
  s.scrollTo(750);   // (750 + 1000) / 4000 = 43.75 percent
  assert.deepEqual(s.events().map((e) => e[2].percent), [25]);
  s.scrollTo(750);
  assert.equal(s.events().length, 1);
  s.scrollTo(3000);  // 100 percent
  assert.deepEqual(s.events().map((e) => e[2].percent), [25, 50, 75, 100]);
  assert.equal(s.events()[0][1], 'read_depth');
  assert.equal(s.events()[0][2].content_id, 'best-desks');
  s.scrollTo(3000);
  assert.equal(s.events().length, 4);
});

test('read_depth is off unless the body asks for it', () => {
  const s = setupScroll({ body: { pageType: 'home' } });
  assert.equal(s.handlers.scroll, undefined);
});

test('toc click sends section id from the hash and content id', () => {
  const s = setup();
  s.click({ href: 'https://ergodesk.shop/guides/x/#how-we-test', host: 'ergodesk.shop', dataset: { toc: '', content: 'g1' }, getAttribute: (k) => (k === 'href' ? '#how-we-test' : null) });
  assert.deepEqual(s.events()[0].slice(1), ['toc_click', { section_id: 'how-we-test', content_id: 'g1', page_type: 'product' }]);
});

test('tool events pass through the whitelist', () => {
  const s = setup();
  s.window.ergoTrack('filter_use', { filter_name: 'price_band', filter_value: 'under_500', typed: 'secret' });
  s.window.ergoTrack('compare_view', { items_count: 3 });
  s.window.ergoTrack('compare_select', { items_count: 2 });
  s.window.ergoTrack('finder_start', {});
  s.window.ergoTrack('finder_complete', { results_count: 5, excluded_count: 2, age: '7' });
  s.window.ergoTrack('finder_result_click', { position: 1 });
  s.window.ergoTrack('calculator_start', { tool_name: 'fit' });
  s.window.ergoTrack('calculator_complete', { tool_name: 'fit' });
  s.window.ergoTrack('search_use', { results_count: 0, query: 'x' });
  const ev = s.events();
  assert.equal(ev.length, 9);
  assert.deepEqual(ev[0][2], { filter_name: 'price_band', filter_value: 'under_500', page_type: 'product' });
  assert.deepEqual(ev[4][2], { results_count: 5, excluded_count: 2, page_type: 'product' });
  assert.deepEqual(ev[8][2], { results_count: 0, page_type: 'product' });
});

test('newsletter events carry site, placement and error type only', () => {
  const s = setup();
  s.window.ergoTrack('newsletter_form_view', { site: 'ergodesk', placement: 'inline', email: 'a@b.com' });
  s.window.ergoTrack('newsletter_signup_error', { site: 'ergodesk', placement: 'popup', error_type: 'bot_check' });
  s.window.ergoTrack('newsletter_confirmed', { site: 'ergodesk' });
  s.window.ergoTrack('newsletter_unsubscribed', { site: 'ergodesk' });
  s.window.ergoTrack('newsletter_signup_start', { site: 'ergodesk', placement: 'inline' });
  s.window.ergoTrack('newsletter_signup_submit', { site: 'ergodesk', placement: 'inline' });
  const ev = s.events();
  assert.equal(ev.length, 6);
  assert.deepEqual(ev[0][2], { site: 'ergodesk', placement: 'inline', page_type: 'product' });
  assert.deepEqual(ev[1][2], { site: 'ergodesk', placement: 'popup', error_type: 'bot_check', page_type: 'product' });
});

test('middle click is counted through auxclick', () => {
  const s = setup();
  const handlers = [];
  const window = {};
  const document = { referrer: '', body: { dataset: { pageType: 'product' } }, addEventListener: (t, fn) => handlers.push([t, fn]) };
  new Function('window', 'document', 'location', analyticsInlineScript(id))(window, document, { origin: 'https://ergodesk.shop', host: 'ergodesk.shop', pathname: '/', search: '', hash: '' });
  const aux = handlers.find((h) => h[0] === 'auxclick');
  assert.ok(aux);
  aux[1]({ button: 1, target: { closest: () => amazon() } });
  aux[1]({ button: 2, target: { closest: () => amazon() } });
  const n = window.dataLayer.filter((a) => a[0] === 'event').length;
  assert.equal(n, 1);
});

test('SVG links (href is an object) still resolve', () => {
  const s = setup();
  s.click({ href: { baseVal: 'https://www.amazon.com/dp/B0X' }, dataset: { linkType: 'amazon_affiliate', placement: 'hero' }, getAttribute: () => null });
  assert.equal(s.events()[0][1], 'affiliate_click');
  s.click({ href: { baseVal: 'https://maker.com/x' }, dataset: {}, getAttribute: () => null });
  assert.deepEqual(s.events()[1].slice(1), ['outbound_click', { link_host: 'maker.com', link_type: 'other', page_type: 'product' }]);
});

test('an id with surrounding spaces still works', () => {
  const window = {};
  const document = { referrer: '', body: { dataset: {} }, addEventListener() {} };
  new Function('window', 'document', 'location', analyticsInlineScript(` ${id}\n`))(window, document, { origin: 'https://x.shop', host: 'x.shop', pathname: '/', search: '', hash: '' });
  assert.equal(window.dataLayer.find((a) => a[0] === 'config')[1], id);
});

test('read_depth works when the script runs in <head>, before the body exists', () => {
  const window = { innerHeight: 1000, scrollY: 0 };
  const handlers = {};
  window.addEventListener = (type, fn) => { handlers[type] = fn; };
  const document = {
    referrer: '',
    body: null,
    documentElement: { scrollHeight: 4000 },
    readyState: 'loading',
    addEventListener: (type, fn) => { handlers[type] = fn; },
  };
  const location = { origin: 'https://ergoplay.store', host: 'ergoplay.store', pathname: '/guides/x/', search: '', hash: '' };
  new Function('window', 'document', 'location', analyticsInlineScript(id))(window, document, location);
  document.body = { dataset: { pageType: 'guide', content: 'x', readDepth: '' } };
  handlers.DOMContentLoaded();
  window.scrollY = 3000;
  handlers.scroll();
  const ev = window.dataLayer.map((a) => Array.from(a)).filter((c) => c[0] === 'event');
  assert.deepEqual(ev.map((e) => e[2].percent), [25, 50, 75, 100]);
  assert.equal(ev[0][2].content_id, 'x');
  assert.equal(ev[0][2].page_type, 'guide');
});
