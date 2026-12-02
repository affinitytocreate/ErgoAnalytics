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
