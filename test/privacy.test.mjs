import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { privacyCopy } from '../src/index.mjs';

test('privacy copy names what we count when analytics is on', () => {
  const t = privacyCopy('G-TEST123456');
  for (const s of ['Google Analytics 4', 'Amazon', 'how far down our guides', 'tools and filters', 'email signup', 'never your email']) assert.ok(t.includes(s), s);
});

test('privacy copy says analytics is off without a valid id', () => {
  for (const bad of [undefined, '', 'nope']) assert.equal(privacyCopy(bad), 'We do not use analytics on this site.');
});

test('tracker source never reads inputs or link text', () => {
  const src = readFileSync(new URL('../src/inline-script.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /\.value\b|\.elements\b|FormData|innerText|textContent/);
});

test('no em dash in the copy', () => {
  assert.doesNotMatch(privacyCopy('G-TEST123456'), /\u2014/);
});

const V021 = 'We use Google Analytics 4 to count page views, clicks on Amazon and other outside links, how far down our guides people read, use of our tools and filters, and the steps of our email signup. Google sets a cookie to tell visitors apart and receives your IP address and browser details to produce those counts, under Google\'s own privacy policy. We never send anything you type or choose on this site, and never your email address.';

test('default features give exactly the v0.2.1 text', () => {
  assert.equal(privacyCopy('G-TEST123456'), V021);
  assert.equal(privacyCopy('G-TEST123456', {}), V021);
  assert.equal(privacyCopy('G-TEST123456', { features: ['clicks', 'readDepth', 'tools', 'newsletter'] }), V021);
});

test('a feature subset names only those features and nothing about email', () => {
  const t = privacyCopy('G-TEST123456', { features: ['clicks', 'readDepth', 'tools'] });
  assert.match(t, /count page views, clicks on Amazon and other outside links, how far down our guides people read, and use of our tools and filters\./);
  assert.doesNotMatch(t, /email|signup/i);
  assert.match(t, /Google Analytics 4/);
  assert.match(t, /never send anything you type or choose on this site\./);
});

test('clicks is always on, and each other feature appears only when named', () => {
  assert.match(privacyCopy('G-TEST123456', { features: [] }), /count page views and clicks on Amazon and other outside links\./);
  const only = (f) => privacyCopy('G-TEST123456', { features: [f] });
  assert.match(only('readDepth'), /how far down our guides people read/);
  assert.doesNotMatch(only('readDepth'), /tools and filters|signup/);
  assert.match(only('tools'), /use of our tools and filters/);
  assert.doesNotMatch(only('tools'), /how far down|signup/);
  assert.match(only('newsletter'), /the steps of our email signup/);
  assert.match(only('newsletter'), /never your email address/);
  assert.doesNotMatch(only('newsletter'), /how far down|tools and filters/);
});

test('unknown feature names throw, even with analytics off', () => {
  assert.throws(() => privacyCopy('G-TEST123456', { features: ['clicks', 'cookies'] }), /unknown feature/i);
  assert.throws(() => privacyCopy('', { features: ['nope'] }), /unknown feature/i);
});

test('analytics off still says so whatever the features', () => {
  assert.equal(privacyCopy('nope', { features: ['clicks'] }), 'We do not use analytics on this site.');
});

test('no em dash in any feature combination', () => {
  for (const f of [[], ['readDepth'], ['tools'], ['newsletter'], ['clicks', 'readDepth', 'tools']]) assert.doesNotMatch(privacyCopy('G-TEST123456', { features: f }), /\u2014/);
});
