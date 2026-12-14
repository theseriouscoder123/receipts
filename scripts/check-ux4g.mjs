#!/usr/bin/env node
/**
 * UX4G compliance gate. Runs before every build and fails it if:
 *  1. Source uses a ux4g-* class that does not exist in the installed UX4G stylesheet.
 *  2. app.css hard-codes a colour (hex/rgb/hsl) or a px font size instead of a UX4G token.
 *  3. A view renders more than one <h1> (UX4G typography: one h1 per page).
 *  4. A TSX file uses an inline style attribute (styling must come from UX4G classes/tokens).
 *  5. Any Hindi or Marathi translation key is missing.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';

const root = new URL('..', import.meta.url).pathname;
const require = createRequire(import.meta.url);
const cssPath = require.resolve('ux4g-web-components/styles.css', { paths: [root] });
const css = readFileSync(cssPath, 'utf8');
const known = new Set([...css.matchAll(/\.(ux4g-[A-Za-z0-9_-]+)/g)].map((m) => m[1]));
const tokens = new Set([...css.matchAll(/(--ux4g-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
const version = JSON.parse(readFileSync(join(cssPath, '../../package.json'), 'utf8')).version;

const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|css)$/.test(f) && !/\.test\./.test(f)) files.push(p);
  }
};
walk(join(root, 'src'));

const errors = [];
let used = 0;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const rel = relative(root, f);
  const code = src.replace(/'ux4g-web-components[^']*'/g, '').replace(/@layer [^{]*\{/g, '{');
  for (const m of code.matchAll(/(--)?\bux4g-[A-Za-z0-9_-]+/g)) {
    used++;
    const name = m[0].replace(/-$/, '');
    if (name.startsWith('--')) {
      if (!tokens.has(name)) errors.push(`${rel}: unknown UX4G token "${name}"`);
    } else if (!known.has(name)) errors.push(`${rel}: unknown UX4G class "${name}"`);
  }
  if (f.endsWith('theme.css')) {
    const body = src.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const line of body.split('\n')) {
      if (/#[0-9a-fA-F]{3,8}\b/.test(line) && !/^\s*--ux4g-color-(primary|neutral)-\d+:\s*#[0-9a-fA-F]{6};\s*$/.test(line))
        errors.push(`${rel}: theme may only override --ux4g-color-primary/neutral primitives: "${line.trim()}"`);
    }
  } else if (f.endsWith('.css')) {
    const body = src.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of body.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g)) errors.push(`${rel}: hard-coded colour "${m[0]}" (use a --ux4g-* token)`);
    for (const m of body.matchAll(/font-size:\s*[0-9.]+px/g)) errors.push(`${rel}: px font size "${m[0]}" (use a --ux4g-fs-* token)`);
  }
  if (f.endsWith('.tsx')) {
    if (/\sstyle=\{/.test(src)) errors.push(`${rel}: inline style attribute (use UX4G classes/tokens)`);
    if (rel.startsWith('src/views/')) {
      const h1 = (src.match(/<h1[\s>]/g) || []).length + (src.includes('<PageHeader') ? 1 : 0);
      if (h1 !== 1) errors.push(`${rel}: ${h1} h1 elements (UX4G: exactly one per page)`);
    }
  }
}

const i18n = readFileSync(join(root, 'src/i18n.ts'), 'utf8');
const block = (name) => {
  const m = i18n.match(new RegExp(`const ${name}: Dict = \\{([\\s\\S]*?)\\n\\};`));
  return new Set([...(m?.[1] ?? '').matchAll(/'([a-zA-Z0-9.\-]+)':/g)].map((x) => x[1]));
};
const en = block('en');
for (const lang of ['hi', 'mr']) {
  const d = block(lang);
  for (const k of en) if (!d.has(k)) errors.push(`i18n: "${k}" missing in ${lang}`);
}

if (errors.length) {
  console.error(`UX4G check FAILED (${errors.length}):\n  ` + errors.join('\n  '));
  process.exit(1);
}
console.log(`UX4G check passed: ${used} class uses, all present in ux4g-web-components@${version} (${known.size} classes, ${tokens.size} tokens); tokens only; one h1 per view; ${en.size} strings × 3 languages.`);
