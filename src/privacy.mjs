import { analyticsEnabled } from './gate.mjs';

// One paragraph for every privacy page, so the wording and the code cannot drift apart.
export function privacyCopy(id) {
  if (!analyticsEnabled({ prod: true, nonVercel: true, id })) return 'We do not use analytics on this site.';
  return 'We use Google Analytics 4 to count page views and clicks on Amazon and other outside links. Google sets a cookie to tell visitors apart and receives your IP address and browser details to produce those counts, under Google\'s own privacy policy. We never send anything you type or choose on this site, and never your email address.';
}
