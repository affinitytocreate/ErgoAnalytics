# ergo-analytics

One GA4 tracker for all Ergnometry sites. Plain ESM, no dependencies. The scheme and the reasons are in ErgoDesk `docs/analytics/2026-12-02-event-scheme.md`. This file is the contract a site follows to send each event. Versions: v0.2.1 adds everything below (v0.1.0 has only the first four events).

## Install and wire

```json
"ergo-analytics": "github:affinitytocreate/ErgoAnalytics#v0.2.1"
```

```astro
---
import { analyticsEnabled, analyticsInlineScript, gtagSrc, privacyCopy } from 'ergo-analytics';
const on = analyticsEnabled({ prod: import.meta.env.PROD, vercelEnv: process.env.VERCEL_ENV, id: GA_ID });
---
{on && <script is:inline async src={gtagSrc(GA_ID)}></script>}
{on && <script is:inline set:html={analyticsInlineScript(GA_ID)}></script>}
```

- The gate is true only on the Vercel production deploy with a valid `G-` id. A site not built on Vercel passes `nonVercel: true` and its own build flag as `prod`. Ids are trimmed.
- The script runs in `<head>`. It defines `window.ergoTrack(name, params)` and listens for clicks. It never reads link text, input values or form state.
- `window.ergoTrack` exists only when analytics is on. Site code calls it like this, so dev and previews do nothing:

```js
if (typeof window.ergoTrack === 'function') window.ergoTrack('filter_use', { filter_name: 'category', filter_value: 'standing_desk' });
```

## Query hiding (v0.3.0, on by default)

Found on ErgoTread's live site on 2026-11-24: Google's own first page view ignores the `page_location` we pass in the config call and reads the live address, and events after the first also get the live address unless each one repeats a cut `page_location`. So a shared compare link (`?a=...&b=...`) or a filter query would reach Google. The script now:

1. Before the Google config call: if `location.search` is not empty, saves it in `window.__ergoSearch` and removes it from the address bar with `history.replaceState(history.state, '', pathname + hash)`. The fragment is left alone (the tag drops it itself; some sites keep tool state there).
2. After Google's first request (it polls `performance` for a `google-analytics.com/g/collect` entry every 250 ms, and gives up after 10 seconds), puts the query back with `replaceState`, but only if `location.search` is still empty (a site that rewrote its own address is not overwritten), keeping the current fragment.
3. Repeats the cut `page_location` and `page_referrer` on every event (see above).
4. Wraps all of it in `try/catch`; a missing History API never stops the tracker.

Site code contract: in the first seconds after load the address bar has no query. Any site code that reads `location.search` at load (compare prefill, filter preselect from `?category=`, a shared link) must read `window.__ergoSearch ?? location.search` instead. `window.__ergoSearch` is set only when a query was hidden, and it is the original `?...` string. A site that never uses its query can ignore all this.

Opt out with `analyticsInlineScript(id, { hideQuery: false })`. Then nothing is hidden, `__ergoSearch` is never set, and the query is not protected from Google's first page view (the cut `page_location` on every event stays on).

Upgrading from v0.2.x: events now carry two more parameters, `page_location` and `page_referrer`. A site test that compares the whole parameter object of an event needs to allow them.

## What the tracker does to every event

- Drops any event name not in the table below, and any parameter not listed for that event.
- Drops any value that is not a short string (1 to 100 characters, no `@`) or a whole number from 0 to 99999.
- Adds `page_type` itself from `<body data-page-type="...">`. A missing or unknown value is sent as `other`. Do not pass `page_type`.
- Sets `page_location` and `page_referrer` to origin plus path (no query, no fragment) on the config call and on EVERY event. Callers cannot set or override these two values. Google Signals off.
- Hides the query from Google's own first page view (see "Query hiding" below).
- Does not check that your values come from a fixed list. That is the site's job. Never build a value from something a visitor typed or chose in a tool that holds personal or sensitive answers (a Finder answer, a height, an email).

## Page types (`<body data-page-type>`)

`home`, `hub`, `product`, `guide`, `tool`, `compare`, `about`, `legal`, `newsletter`, `not_found`, `other`.

## Click events (no code needed, data attributes only)

| Event | Markup | Parameters sent |
|---|---|---|
| `affiliate_click` | `<a data-link-type="amazon_affiliate" data-placement="..." data-product="slug" data-content="guide-or-list-slug" data-position="3">` | `link_type`, `placement`, `product_id`, `content_id`, `position` (whole number), `page_type` |
| `outbound_click` | any other link to another host. `data-link-type="maker"` marks a maker link, else it is `other` | `link_host`, `link_type`, `page_type` |
| `internal_click` | a same-site link with `data-track-internal` plus `data-link-type` (`guide`, `list`, `product`, `tool`, else `other`), `data-placement`, `data-content` | `link_type`, `placement`, `content_id`, `page_type` |
| `toc_click` | `<a data-toc data-content="guide-slug" href="#section-id">` | `section_id` (the part after `#`), `content_id`, `page_type` |

Allowed `data-placement` values: `finder`, `card`, `buy_box`, `sticky`, `table`, `guide_inline`, `list_item`, `hero`, `compare`, `quick_pick`, `inline`, `popup`. Anything else (or missing) is sent as `unknown`.
Middle clicks are counted. Same-host links, `mailto:` and `tel:` links send nothing unless marked `data-track-internal`. Order of checks on one link: amazon_affiliate, then `data-toc`, then `data-track-internal`, then outbound.
Never put a price, a tag or an ASIN query in these attributes. `data-product` is our own slug.

## read_depth (attributes only)

- On `<body>`: `data-read-depth` (presence is enough) and `data-content="slug"`. Add them only to guide, list and review pages.
- Fires `read_depth` with `percent` 25, 50, 75, 100 and `content_id`, each once per page view, from the scroll position (viewport bottom over page height).
- Needs a scroll event: a page that fits on one screen sends nothing.

## Tool events (call `ergoTrack`)

| Event | When to call | Parameters |
|---|---|---|
| `filter_use` | a visitor changes a filter or sort on a catalog | `filter_name` (short fixed name, for example `category`, `price_band`, `sort`, `adjustable`), `filter_value` (a value from the control's fixed options, never free text) |
| `compare_select` | a product is added to or removed from a compare tool | `items_count` (number selected after the change) |
| `compare_view` | a comparison is shown | `items_count` |
| `calculator_start` | first interaction with a calculator, once per page view | `tool_name` (fixed snake_case name, for example `fit_calculator`, `room_fit`, `desk_checker`) |
| `calculator_complete` | the calculator shows a result | `tool_name` |
| `finder_start` | first answer in a Finder or quiz, once per page view | none |
| `finder_complete` | the Finder shows results | `results_count`, `excluded_count` (counts only, never an answer) |
| `finder_result_click` | a result link is clicked, if separate from the Amazon click | `position` |
| `search_use` | site search is used | `results_count` (never the words) |

For calculators and Finders send nothing that comes from the input: no height, no age, no budget, no platform, no result list.
Compare tools that keep the chosen products in the address: send `items_count` only, never slugs. The query is kept out of Google's view by the query hiding below; read the chosen products from `window.__ergoSearch ?? location.search`.

## Newsletter events (call `ergoTrack`, after the mailing launch)

| Event | When | Parameters |
|---|---|---|
| `newsletter_form_view` | the form is at least half visible, once per page view | `site`, `placement` (`inline` or `popup`) |
| `newsletter_signup_start` | first focus in the email field | `site`, `placement` |
| `newsletter_signup_submit` | form submitted | `site`, `placement` |
| `newsletter_signup_error` | the form returns an error | `site`, `placement`, `error_type` (`invalid`, `bot_check`, `server`, `rate_limit`) |
| `newsletter_confirmed` | the `/subscribed/` page loads | `site` |
| `newsletter_unsubscribed` | the `/unsubscribed/` page loads | `site` |

`site` is the site's short name, for example `ergodesk`. Never send the email or any value derived from it.

## 404

`ergoTrack('page_not_found', { link_source })` with `link_source` of `internal`, `external` or `direct`, from the referrer host only (see ErgoPlay `src/pages/404.astro`).

## Privacy copy

`privacyCopy(id, { features })` returns the one analytics paragraph for the privacy page, or "We do not use analytics on this site." for a missing or bad id.

`features` is a subset of `['clicks', 'readDepth', 'tools', 'newsletter']` (exported as `PRIVACY_FEATURES`). The default is all four, which gives the v0.2.0 and v0.2.1 text exactly. Name only what the site really sends:

| Feature | Adds to the sentence | Sent by |
|---|---|---|
| `clicks` (always on) | page views, clicks on Amazon and other outside links | `affiliate_click`, `outbound_click`, `internal_click` |
| `readDepth` | how far down our guides people read | `read_depth`, `toc_click` |
| `tools` | use of our tools and filters | `filter_use`, `compare_*`, `calculator_*`, `finder_*`, `search_use` |
| `newsletter` | the steps of our email signup, and "never your email address" | the `newsletter_*` events |

Without `newsletter` the copy has no mention of email or signup. An unknown feature name throws, even when analytics is off, so a typo fails the build. Example for a site with guides, filters and tools but no signup form: `privacyCopy(GA_ID, { features: ['clicks', 'readDepth', 'tools'] })`. A site on an older version must not claim newer tracking: use the version it pins (v0.1.0 has no `features` option and its copy names only clicks).

## Custom dimensions to register per GA4 property (event scope)

`page_type`, `link_type`, `placement`, `product_id`, `content_id`, `section_id`, `filter_name`, `filter_value`, `tool_name`, `link_host`, `link_source`, `percent`, and at newsletter launch `site` and `error_type`. Optional custom metrics: `position`, `results_count`. Also in GA4: turn off enhanced measurement for form interactions, site search, history-change page views and outbound clicks.

## Tests

`npm test` (Node 22 test runner). The tests run the generated script in a stub window.
