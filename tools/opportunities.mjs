// node tools/opportunities.mjs --csv <pages.csv> --site <host> --dist <distDir> --out <md path>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { findNoBuyPathPages, parseCsv, renderMarkdown } from '../src/opportunity-rules.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
for (const k of ['csv', 'site', 'dist', 'out']) if (!args[k]) { console.error(`missing --${k}`); process.exit(1); }

const rows = parseCsv(readFileSync(args.csv, 'utf8')).filter((r) => r.site === args.site);
const readHtml = (p) => {
  const file = join(args.dist, p, 'index.html');
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
};
const result = findNoBuyPathPages({ rows, readHtml });
writeFileSync(args.out, renderMarkdown(args.site, result, new Date().toISOString().slice(0, 10)));
console.log(`${rows.length} rows for ${args.site}: ${result.opportunities.length} opportunities, ${result.skipped.length} skipped -> ${args.out}`);
