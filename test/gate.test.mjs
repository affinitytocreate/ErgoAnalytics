import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsEnabled, gtagSrc, PAGE_TYPES, PLACEMENTS, EVENTS, PARAMS } from '../src/index.mjs';

const id = 'G-TEST123456';

test('gate runs only in production with a valid id', () => {
  assert.equal(analyticsEnabled({ prod: true, vercelEnv: 'production', id }), true);
  for (const bad of [
    { prod: false, vercelEnv: 'production', id },
    { prod: true, vercelEnv: 'preview', id },
    { prod: true, vercelEnv: 'development', id },
    { prod: true, vercelEnv: undefined, id },
    { prod: true, vercelEnv: 'production', id: '' },
    { prod: true, vercelEnv: 'production', id: 'G-' },
    { prod: true, vercelEnv: 'production', id: 'G-ab cd' },
    { prod: true, vercelEnv: 'production', id: '<script>' },
    { prod: true, vercelEnv: 'production', id: undefined },
    {},
  ]) assert.equal(analyticsEnabled(bad), false, JSON.stringify(bad));
});

test('nonVercel gate ignores vercelEnv', () => {
  assert.equal(analyticsEnabled({ prod: true, nonVercel: true, id }), true);
  assert.equal(analyticsEnabled({ prod: false, nonVercel: true, id }), false);
});

test('gtagSrc points at the tag loader', () => {
  assert.equal(gtagSrc(id), 'https://www.googletagmanager.com/gtag/js?id=G-TEST123456');
});

test('tables are consistent', () => {
  for (const params of Object.values(EVENTS)) for (const p of params) assert.ok(PARAMS.includes(p), p);
  assert.ok(PLACEMENTS.includes('unknown'));
  assert.ok(PAGE_TYPES.includes('other'));
  assert.deepEqual(Object.keys(EVENTS).sort(), ['affiliate_click', 'calculator_complete', 'calculator_start', 'compare_select', 'compare_view', 'filter_use', 'finder_complete', 'finder_result_click', 'finder_start', 'internal_click', 'newsletter_confirmed', 'newsletter_form_view', 'newsletter_signup_error', 'newsletter_signup_start', 'newsletter_signup_submit', 'newsletter_unsubscribed', 'outbound_click', 'page_not_found', 'read_depth', 'search_use', 'toc_click']);
});

test('a trailing space or newline in the id is trimmed, not silently off', () => {
  assert.equal(analyticsEnabled({ prod: true, vercelEnv: 'production', id: 'G-TEST123456\n' }), true);
  assert.equal(gtagSrc(' G-TEST123456 '), 'https://www.googletagmanager.com/gtag/js?id=G-TEST123456');
});
