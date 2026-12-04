import { cleanId } from './gate.mjs';
import { PAGE_TYPES, PLACEMENTS, EVENTS } from './tables.mjs';

const INTERNAL_TYPES = ['guide', 'list', 'product', 'tool', 'other'];

/**
 * The inline script for the production deploy. Click tracking reads data attributes and the link
 * address only. It never reads link text, input values or form state.
 */
export function analyticsInlineScript(rawId, { hideQuery = true } = {}) {
  const id = cleanId(rawId);
  return [
    'try {',
    `var EVENTS = ${JSON.stringify(EVENTS)};`,
    `var PAGE_TYPES = ${JSON.stringify(PAGE_TYPES)};`,
    `var PLACEMENTS = ${JSON.stringify(PLACEMENTS)};`,
    `var INTERNAL_TYPES = ${JSON.stringify(INTERNAL_TYPES)};`,
    'function cut(u) { try { var x = new URL(u); return x.origin + x.pathname; } catch (e) { return ""; } }',
    'function ok(v) {',
    '  if (typeof v === "number") return isFinite(v) && Math.floor(v) === v && v >= 0 && v < 100000;',
    '  return typeof v === "string" && v !== "" && v.length <= 100 && v.indexOf("@") < 0;',
    '}',
    'window.dataLayer = window.dataLayer || [];',
    'window.gtag = function () { window.dataLayer.push(arguments); };',
    // Google's own first page view ignores the page_location we pass and reads the live address, so a
    // query that holds a visitor's choices (a shared compare link, a filter) would reach Google. The query
    // is taken out of the address bar before the tag runs, kept in window.__ergoSearch for the site's own
    // code, and put back after Google's first request (or 10 seconds). The fragment is left alone: the
    // tag drops it itself and some sites keep tool state there.
    'var referrer = cut(document.referrer);',
    ...(hideQuery ? [
      'var hiddenQuery = "";',
      'try {',
      '  if (location.search) {',
      '    hiddenQuery = location.search;',
      '    window.__ergoSearch = hiddenQuery;',
      '    history.replaceState(history.state, "", location.pathname + location.hash);',
      '  }',
      '} catch (e) {}',
    ] : []),
    "window.gtag('js', new Date());",
    `window.gtag('config', ${JSON.stringify(id)}, { page_location: location.origin + location.pathname, page_referrer: referrer, allow_google_signals: false, allow_ad_personalization_signals: false });`,
    ...(hideQuery ? [
      'if (hiddenQuery) {',
      '  var tries = 0;',
      '  var timer = setInterval(function () {',
      '    tries += 1;',
      '    var sent = false;',
      '    try { sent = performance.getEntriesByType("resource").some(function (e) { return e.name.indexOf("google-analytics.com/g/collect") > -1; }); } catch (e) {}',
      '    if (!sent && tries < 40) return;',
      '    clearInterval(timer);',
      '    try { if (!location.search) history.replaceState(history.state, "", location.pathname + hiddenQuery + location.hash); } catch (e) {}',
      '  }, 250);',
      '}',
    ] : []),
    // Every event repeats the cut address and referrer: without them Google stamps events after the first
    // with the live address. Callers cannot set these two values.
    'window.ergoTrack = function (name, params) {',
    '  try {',
    '    var allowed = EVENTS[name];',
    '    if (!allowed || typeof window.gtag !== "function") return;',
    '    var pt = document.body && document.body.dataset ? document.body.dataset.pageType : "";',
    '    var src = params || {};',
    '    src.page_type = PAGE_TYPES.indexOf(pt) >= 0 ? pt : "other";',
    '    var out = {};',
    '    allowed.forEach(function (k) { if (ok(src[k])) out[k] = src[k]; });',
    '    out.page_location = location.origin + location.pathname;',
    '    out.page_referrer = referrer;',
    '    window.gtag("event", name, out);',
    '  } catch (e) {}',
    '};',
    'function placementOf(d) { return PLACEMENTS.indexOf(d.placement) >= 0 ? d.placement : "unknown"; }',
    'function whole(s) { return /^[0-9]{1,5}$/.test(s || "") ? Number(s) : undefined; }',
    // SVG links have an object for href: read its baseVal.
    'function hrefOf(a) {',
    '  var h = a.href;',
    '  if (h && typeof h === "object") h = h.baseVal;',
    '  return typeof h === "string" ? h : "";',
    '}',
    'function hostOf(a, href) {',
    '  if (typeof a.host === "string" && a.host) return a.host;',
    '  try { return new URL(href, location.href).host; } catch (e) { return ""; }',
    '}',
    'function onLink(e) {',
    '  try {',
    '    var a = e.target && e.target.closest ? e.target.closest("a") : null;',
    '    if (!a) return;',
    '    var d = a.dataset || {};',
    '    var href = hrefOf(a);',
    '    var host = hostOf(a, href);',
    '    if (d.linkType === "amazon_affiliate") {',
    '      window.ergoTrack("affiliate_click", { link_type: "amazon_affiliate", placement: placementOf(d), product_id: d.product, content_id: d.content, position: whole(d.position) });',
    '    } else if (d.toc !== undefined) {',
    '      var raw = typeof a.getAttribute === "function" ? a.getAttribute("href") : "";',
    '      var sec = typeof raw === "string" && raw.charAt(0) === "#" ? raw.slice(1) : "";',
    '      window.ergoTrack("toc_click", { section_id: sec, content_id: d.content });',
    '    } else if (d.trackInternal !== undefined) {',
    '      window.ergoTrack("internal_click", { link_type: INTERNAL_TYPES.indexOf(d.linkType) >= 0 ? d.linkType : "other", placement: placementOf(d), content_id: d.content });',
    '    } else if (href.indexOf("http") === 0 && host && host !== location.host) {',
    '      window.ergoTrack("outbound_click", { link_host: host, link_type: d.linkType === "maker" ? "maker" : "other" });',
    '    }',
    '  } catch (err) {}',
    '}',
    "document.addEventListener('click', onLink);",
    // Middle click opens a new tab and fires auxclick, not click.
    "document.addEventListener('auxclick', function (e) { if (e.button === 1) onLink(e); });",
    // Read depth: only on pages whose body has data-read-depth. The script runs in <head>, where the body
    // does not exist yet, so the setup waits for DOMContentLoaded when it has to.
    'function setupDepth() {',
    '  var body = document.body;',
    '  if (!body || !body.dataset || body.dataset.readDepth === undefined || typeof window.addEventListener !== "function") return;',
    '  var seen = {};',
    '  window.addEventListener("scroll", function () {',
    '    try {',
    '      var h = document.documentElement.scrollHeight || 1;',
    '      var pct = ((window.scrollY || 0) + (window.innerHeight || 0)) / h * 100;',
    '      [25, 50, 75, 100].forEach(function (m) {',
    '        if (pct >= m && !seen[m]) { seen[m] = true; window.ergoTrack("read_depth", { percent: m, content_id: body.dataset.content }); }',
    '      });',
    '    } catch (err) {}',
    '  }, { passive: true });',
    '}',
    'if (document.body) setupDepth(); else document.addEventListener("DOMContentLoaded", setupDepth);',
    '} catch (e) {}',
  ].join('\n');
}
