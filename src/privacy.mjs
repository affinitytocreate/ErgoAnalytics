import { analyticsEnabled } from './gate.mjs';

// What a site may say it counts. "clicks" is always on: every site counts page views and link clicks.
// A site names only the features it really sends, so the page never claims more than the code does.
export const PRIVACY_FEATURES = ['clicks', 'readDepth', 'tools', 'newsletter'];

const PHRASES = {
  readDepth: 'how far down our guides people read',
  tools: 'use of our tools and filters',
  newsletter: 'the steps of our email signup',
};

function list(items) {
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

// One paragraph for every privacy page, so the wording and the code cannot drift apart.
// features: a subset of PRIVACY_FEATURES, default all of them (the v0.2.1 text). Unknown names throw.
export function privacyCopy(id, { features = PRIVACY_FEATURES } = {}) {
  for (const f of features) {
    if (!PRIVACY_FEATURES.includes(f)) throw new Error(`privacyCopy: unknown feature "${f}"; use ${PRIVACY_FEATURES.join(', ')}`);
  }
  if (!analyticsEnabled({ prod: true, nonVercel: true, id })) return 'We do not use analytics on this site.';
  const has = (f) => features.includes(f);
  const extras = ['readDepth', 'tools', 'newsletter'].filter(has).map((f) => PHRASES[f]);
  // With no extras the sentence is "page views and clicks ..."; with extras the original list is kept.
  const counted = extras.length === 0
    ? 'page views and clicks on Amazon and other outside links'
    : list(['page views', 'clicks on Amazon and other outside links', ...extras]);
  const never = has('newsletter')
    ? 'We never send anything you type or choose on this site, and never your email address.'
    : 'We never send anything you type or choose on this site.';
  return `We use Google Analytics 4 to count ${counted}. Google sets a cookie to tell visitors apart and receives your IP address and browser details to produce those counts, under Google's own privacy policy. ${never}`;
}
