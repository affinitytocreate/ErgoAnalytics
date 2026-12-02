import { PAGE_TYPES, PLACEMENTS, EVENTS } from './tables.mjs';

const INTERNAL_TYPES = ['guide', 'list', 'product', 'tool', 'other'];

/**
 * The inline script for the production deploy. Click tracking reads data attributes and the link
 * address only. It never reads link text, input values or form state.
 */
export function analyticsInlineScript(id) {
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
    "window.gtag('js', new Date());",
    `window.gtag('config', ${JSON.stringify(id)}, { page_location: location.origin + location.pathname, page_referrer: cut(document.referrer), allow_google_signals: false, allow_ad_personalization_signals: false });`,
    'window.ergoTrack = function (name, params) {',
    '  try {',
    '    var allowed = EVENTS[name];',
    '    if (!allowed || typeof window.gtag !== "function") return;',
    '    var pt = document.body && document.body.dataset ? document.body.dataset.pageType : "";',
    '    var src = params || {};',
    '    src.page_type = PAGE_TYPES.indexOf(pt) >= 0 ? pt : "other";',
    '    var out = {};',
    '    allowed.forEach(function (k) { if (ok(src[k])) out[k] = src[k]; });',
    '    window.gtag("event", name, out);',
    '  } catch (e) {}',
    '};',
    'function placementOf(d) { return PLACEMENTS.indexOf(d.placement) >= 0 ? d.placement : "unknown"; }',
    'function whole(s) { return /^[0-9]{1,5}$/.test(s || "") ? Number(s) : undefined; }',
    "document.addEventListener('click', function (e) {",
    '  try {',
    '    var a = e.target && e.target.closest ? e.target.closest("a") : null;',
    '    if (!a) return;',
    '    var d = a.dataset || {};',
    '    var href = a.href || "";',
    '    if (d.linkType === "amazon_affiliate") {',
    '      window.ergoTrack("affiliate_click", { link_type: "amazon_affiliate", placement: placementOf(d), product_id: d.product, content_id: d.content, position: whole(d.position) });',
    '    } else if (d.trackInternal !== undefined) {',
    '      window.ergoTrack("internal_click", { link_type: INTERNAL_TYPES.indexOf(d.linkType) >= 0 ? d.linkType : "other", placement: placementOf(d), content_id: d.content });',
    '    } else if (href.indexOf("http") === 0 && a.host && a.host !== location.host) {',
    '      window.ergoTrack("outbound_click", { link_host: a.host, link_type: d.linkType === "maker" ? "maker" : "other" });',
    '    }',
    '  } catch (err) {}',
    '});',
    '} catch (e) {}',
  ].join('\n');
}
