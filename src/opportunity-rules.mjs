// Deterministic rule: pages that earn search clicks but show no Amazon buy path in the built HTML.
// Evidence is quoted from the inputs. The hypothesis and impact are labelled as such, never promised.
const MIN_CLICKS = 5;
const MEDIUM_CLICKS = 20;

export function parseCsv(text) {
  const records = [];
  let row = [], field = '', quoted = false;
  const endField = () => { row.push(field); field = ''; };
  const endRow = () => { endField(); if (row.some((f) => f !== '')) records.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') endField();
    else if (c === '\n') endRow();
    else if (c !== '\r') field += c;
  }
  if (field !== '' || row.length) endRow();
  const [head, ...rest] = records;
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const hasBuyPath = (html) => /data-link-type="amazon_affiliate"/.test(html) || /rel="[^"]*\bsponsored\b[^"]*"/.test(html);

export function findNoBuyPathPages({ rows, readHtml }) {
  const flagged = [];
  const skipped = [];
  for (const r of rows) {
    if (r.clicks_90d === '' || r.impressions_90d === '') { skipped.push({ path: r.path, reason: 'missing impressions or clicks' }); continue; }
    const clicks = Number(r.clicks_90d);
    if (!(clicks >= MIN_CLICKS)) continue;
    const html = readHtml(r.path);
    if (html === null) { skipped.push({ path: r.path, reason: 'built page not found' }); continue; }
    if (hasBuyPath(html)) continue;
    flagged.push({ r, clicks });
  }
  flagged.sort((a, b) => b.clicks - a.clicks);
  const opportunities = flagged.map(({ r, clicks }, i) => ({
    id: `OPP-${r.site}-${i + 1}`,
    site: r.site,
    pages: [r.path],
    problem: 'The page is found in search and read, but offers no Amazon link.',
    evidence: [`${clicks} search clicks and ${r.impressions_90d} impressions in the last 90 days (Search Console, ${r.page_type} page).`, 'The built page has no Amazon affiliate link.'],
    hypothesis: 'Hypothesis: visitors who want to buy leave without a clear next step, so a relevant desk link would capture some of them.',
    proposed_change: 'Add one relevant, labelled Amazon link where the page already recommends or names a product.',
    expected_impact: `Estimate, not a guarantee: more affiliate clicks from a page that already gets ${clicks} search clicks per 90 days; the size is unknown until we measure it.`,
    confidence: clicks >= MEDIUM_CLICKS ? 'medium' : 'low',
    effort: 'low',
    risks: 'A link that does not fit the page lowers trust; affiliate wording must stay unchanged.',
    primary_metric: 'affiliate_click per 100 sessions on the page',
    guardrails: 'Page layout shift, read time where available, affiliate disclosure unchanged.',
    status: 'proposed',
  }));
  return { opportunities, skipped };
}

export function renderMarkdown(site, { opportunities, skipped }, date) {
  const lines = [`# Opportunities for ${site}`, '', `Generated ${date} from Search Console counts and the built site. Impact figures are estimates, not guarantees.`, ''];
  if (!opportunities.length) lines.push('No page matched the rule.', '');
  for (const o of opportunities) {
    lines.push(`### ${o.id}`, '', `**Pages:** ${o.pages.join(', ')}`, `**Problem:** ${o.problem}`, '', '**Evidence:**', ...o.evidence.map((e) => `- ${e}`), '', `**Hypothesis:** ${o.hypothesis.replace(/^Hypothesis: /, '')}`, `**Proposed change:** ${o.proposed_change}`, `**Expected impact:** ${o.expected_impact}`, `**Confidence:** ${o.confidence}`, `**Effort:** ${o.effort}`, `**Risks:** ${o.risks}`, `**Primary metric:** ${o.primary_metric}`, `**Guardrails:** ${o.guardrails}`, `**Status:** ${o.status}`, '');
  }
  lines.push('## Skipped rows', '');
  if (!skipped.length) lines.push('None.');
  else lines.push('| Path | Reason |', '|---|---|', ...skipped.map((s) => `| ${s.path} | ${s.reason} |`));
  return lines.join('\n') + '\n';
}
