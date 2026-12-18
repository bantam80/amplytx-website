// Rewrites internal links in the site's source to the trailing-slash form the site is served at
// (/pricing -> /pricing/, /contact?topic=demo -> /contact/?topic=demo, /pricing#trial -> /pricing/#trial).
// Cloudflare Pages answers /pricing with a 308 to /pricing/, and astro.config.mjs sets
// trailingSlash: 'always', so a link without the slash costs a redirect (and 404s in astro dev).
//
//   node scripts/normalize-links.mjs          rewrite the files in place and list the changes
//   node scripts/normalize-links.mjs --check  change nothing; exit 1 if any link needs the slash
//
// Safe to rerun at any time, for example after a rebase brings in new pages. tests/links.test.mjs
// runs the same check on the source and also checks the built pages in dist/.
//
// What counts as an internal link, in .astro/.ts/.js/.md/.mdx files under SCOPE:
//   - href="/x" and href='/x' attributes (also inside HTML held in a JS string);
//   - string and template literals inside an href={...} expression;
//   - the value of an href:, path: or mainEntityOfPage: property (crumbs, data objects);
//   - string and template literals on the right of an assignment to a name ending in Href
//     (const invoiceHref = ok ? '/buy/invoice' : '/contact?topic=quote';), up to ; or end of line;
//   - any whole literal that is an absolute amplytx.com URL with a path ('https://amplytx.com/x',
//     `${site.url}/x`).
// Files under SKIP (src/pages/buy/) are not read or changed.
// Left alone: paths ending in '/', file paths (a last segment with an extension), /api/ and
// /cdn-cgi/ paths, protocol-relative URLs, and the bare site URL (site.url has no slash on purpose).
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCOPE = ['src/pages', 'src/components', 'src/layouts', 'src/data', 'src/config.ts'];
// The buying pages belong to the pay-by-invoice and quote work (src/pages/buy/*): never rewritten here.
export const SKIP = ['src/pages/buy/'];
const SOURCE = /\.(astro|ts|js|mjs|md|mdx)$/;
const SITE = /^(\$\{site\.url\}|https:\/\/amplytx\.com)(\/.*)$/;

/** The trailing-slash form of an internal URL, or null when it is fine as it is (or not internal). */
export function slashUrl(value) {
  let prefix = '';
  let v = value;
  const m = v.match(SITE);
  if (m) [, prefix, v] = m;
  else if (!v.startsWith('/') || v.startsWith('//')) return null;
  const cut = v.search(/[?#]/);
  const path = cut < 0 ? v : v.slice(0, cut);
  const rest = cut < 0 ? '' : v.slice(cut);
  if (path === '' || path.endsWith('/')) return null;
  if (/^\/(api|cdn-cgi)(\/|$)/.test(path)) return null;
  const last = path.slice(path.lastIndexOf('/') + 1);
  if (/\.[a-z0-9]+$/i.test(last)) return null;
  return `${prefix}${path}/${rest}`;
}

const LITERAL = /(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g;
const fixLiterals = (code, changes) =>
  code.replace(LITERAL, (whole, q, v) => {
    const fixed = slashUrl(v);
    if (fixed === null) return whole;
    changes.push([v, fixed]);
    return `${q}${fixed}${q}`;
  });

/** Normalizes one file's text. Returns { text, changes: [[from, to], ...] }. */
export function normalize(text) {
  const changes = [];
  let out = '';
  // 1. href={ ... } expressions: rewrite the literals inside, up to the matching brace.
  for (let i = 0; i < text.length; ) {
    const at = text.indexOf('href={', i);
    if (at < 0) { out += text.slice(i); break; }
    const start = at + 'href={'.length;
    let depth = 1, j = start;
    for (; j < text.length && depth > 0; j++) {
      if (text[j] === '{') depth++;
      else if (text[j] === '}') depth--;
    }
    out += text.slice(i, start) + fixLiterals(text.slice(start, j - 1), changes) + '}';
    i = j;
  }
  let t = out;
  // 2. href="..." / href='...' attributes.
  t = t.replace(/\bhref=(["'])([^"'\n]*)\1/g, (whole, q, v) => {
    const fixed = slashUrl(v);
    if (fixed === null) return whole;
    changes.push([v, fixed]);
    return `href=${q}${fixed}${q}`;
  });
  // 3. href:, path:, mainEntityOfPage: properties.
  t = t.replace(/\b(href|path|mainEntityOfPage)(\s*:\s*)(["'`])((?:(?!\3)[^\\\n]|\\.)*)\3/g, (whole, key, sep, q, v) => {
    const fixed = slashUrl(v);
    if (fixed === null) return whole;
    changes.push([v, fixed]);
    return `${key}${sep}${q}${fixed}${q}`;
  });
  // 4. Assignments to a variable named ...Href.
  t = t.replace(/\b(\w+Href\s*=\s*)([^;\n]*)/g, (whole, lhs, expr) => lhs + fixLiterals(expr, changes));
  // 5. Whole literals that are absolute site URLs with a path.
  t = t.replace(/(["'`])((?:\$\{site\.url\}|https:\/\/amplytx\.com)\/(?:(?!\1)[^\\\n\s])*)\1/g, (whole, q, v) => {
    const fixed = slashUrl(v);
    if (fixed === null) return whole;
    changes.push([v, fixed]);
    return `${q}${fixed}${q}`;
  });
  return { text: t, changes };
}

/** Every source file in SCOPE, relative to the repo root. */
export function sourceFiles(root = '.') {
  const files = [];
  const walk = (p) => {
    const full = join(root, p);
    if (!existsSync(full) || SKIP.some((s) => `${p.replaceAll('\\', '/')}/`.startsWith(s))) return;
    if (statSync(full).isDirectory()) for (const f of readdirSync(full)) walk(join(p, f));
    else if (SOURCE.test(p)) files.push(p.replaceAll('\\', '/'));
  };
  SCOPE.forEach(walk);
  return files;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  let total = 0;
  for (const f of sourceFiles()) {
    const before = readFileSync(f, 'utf8');
    const { text, changes } = normalize(before);
    if (!changes.length) continue;
    total += changes.length;
    for (const [a, b] of changes) console.log(`${relative('.', f)}: ${a} -> ${b}`);
    if (!check) writeFileSync(f, text);
  }
  console.log(total ? `${total} link(s) ${check ? 'need' : 'given'} the trailing slash.` : 'All internal links end in a slash.');
  if (check && total) process.exit(1);
}
