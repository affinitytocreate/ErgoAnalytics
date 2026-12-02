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
    addEventListener: (_t, fn) => { onClick = fn; },
  };
  const location = { origin: 'https://ergodesk.shop', host: 'ergodesk.shop', pathname, search: '?a=1', hash: '#b' };
  new Function('window', 'document', 'location', analyticsInlineScript(id))(window, document, location);
  const calls = () => window.dataLayer.map((a) => Array.from(a));
  const events = () => calls().filter((c) => c[0] === 'event');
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
