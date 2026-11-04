// The size rules that Stylelint cannot see (it reads .css files only). See src/app/README.md,
// "Styling", rule 8. Run with `npm run lint`; it exits 1 and lists each problem.
//
// 1. A template has no px: no Tailwind value such as text-[13px] or w-[22px], and no px in a
//    static style attribute. Use the scale (text-sm, w-5.5), or a component class whose CSS
//    states its reason next to the value.
// 2. A component stylesheet that calls --spacing() starts with @reference 'tailwindcss'.
//    Without it Tailwind does not compile the file, the call stays raw, and the browser
//    drops the whole declaration with no error.

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const app = join(root, 'src', 'app');

/** A px number inside a Tailwind arbitrary value: the brackets of text-[13px] or p-[2px_4px]. */
const ARBITRARY_PX = /[\w:!-]*\[[^\]\s'"`]*?\d*\.?\d+px[^\]\s'"`]*\]/g;
/** A px number in a static style attribute. Bound styles ([style.x.px]) come from script. */
const STYLE_ATTR_PX = /\sstyle="[^"]*?\d*\.?\d+px[^"]*"/g;

const files = readdirSync(app, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));

const problems = [];

for (const file of files) {
  const isTemplate = file.endsWith('.html') || (file.endsWith('.ts') && !file.endsWith('.spec.ts'));
  const isStyle = file.endsWith('.css');
  if (!isTemplate && !isStyle) continue;
  const text = readFileSync(file, 'utf8');
  const where = relative(root, file).replaceAll('\\', '/');

  if (isTemplate) {
    for (const pattern of [ARBITRARY_PX, STYLE_ATTR_PX]) {
      for (const match of text.matchAll(pattern)) {
        const line = text.slice(0, match.index).split('\n').length;
        problems.push(
          `${where}:${line}  px in a template: "${match[0].trim()}". ` +
            'Use the scale (text-sm, mt-2, w-5.5) or a component class.',
        );
      }
    }
  }

  if (isStyle && text.includes('--spacing(') && !/@reference\s+['"]tailwindcss['"]/.test(text)) {
    problems.push(
      `${where}:1  uses --spacing() without "@reference 'tailwindcss';" at the top, ` +
        'so the call is not compiled and the browser drops it.',
    );
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n✖ ${problems.length} size problem(s)`);
  process.exit(1);
}
console.log('Sizes: no px in templates, and every --spacing() file has its @reference.');
