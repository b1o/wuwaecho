// The token rules that Stylelint cannot see (it reads .css files only). See src/app/README.md,
// "Styling", rules 8 and 9. Run with `npm run lint`; it exits 1 and lists each problem.
//
// 1. A template has no px: no Tailwind value such as text-[13px] or w-[22px], and no px in a
//    static style attribute. Use the scale (text-sm, w-5.5), or a component class whose CSS
//    states its reason next to the value.
// 2. A component stylesheet that calls --spacing() starts with @reference 'tailwindcss'.
//    Without it Tailwind does not compile the file, the call stays raw, and the browser
//    drops the whole declaration with no error.
// 3. A template sets no motion: no Tailwind motion utility (transition, duration-150,
//    ease-out, delay-75, animate-spin) and no transition or animation in a style, static or
//    bound. Motion lives in the component's CSS, where it takes the motion tokens.

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const app = join(root, 'src', 'app');

/** A px number inside a Tailwind arbitrary value: the brackets of text-[13px] or p-[2px_4px]. */
const ARBITRARY_PX = /[\w:!-]*\[[^\]\s'"`]*?\d*\.?\d+px[^\]\s'"`]*\]/g;
/** A px number in a static style attribute. Bound styles ([style.x.px]) come from script. */
const STYLE_ATTR_PX = /\sstyle="[^"]*?\d*\.?\d+px[^"]*"/g;

/** A static class list, or one class bound by [class.name]. */
const CLASS_LIST = /\sclass="([^"]*)"/g;
const CLASS_BINDING = /\[class\.([^\]=\s]+)\]/g;
/** A Tailwind motion utility, once its variants (lg:, hover:) and its ! are removed. */
const MOTION_UTILITY = /^(transition(-[\w-]+)?|duration-.+|delay-.+|ease-.+|animate-.+)$/;
/** Motion in a style: a static style attribute, or a binding such as [style.animation-delay.ms]. */
const MOTION_STYLE =
  /\sstyle="[^"]*\b(transition|animation)[^"]*"|\[style\.(transition|animation)[\w.-]*\]/g;

const files = readdirSync(app, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));

const problems = [];

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

for (const file of files) {
  const isTemplate = file.endsWith('.html') || (file.endsWith('.ts') && !file.endsWith('.spec.ts'));
  const isStyle = file.endsWith('.css');
  if (!isTemplate && !isStyle) continue;
  const text = readFileSync(file, 'utf8');
  const where = relative(root, file).replaceAll('\\', '/');

  if (isTemplate) {
    for (const pattern of [ARBITRARY_PX, STYLE_ATTR_PX]) {
      for (const match of text.matchAll(pattern)) {
        problems.push(
          `${where}:${lineOf(text, match.index)}  px in a template: "${match[0].trim()}". ` +
            'Use the scale (text-sm, mt-2, w-5.5) or a component class.',
        );
      }
    }

    const motionClasses = [
      ...[...text.matchAll(CLASS_LIST)].flatMap((match) =>
        match[1].split(/\s+/).map((name) => ({ name, index: match.index })),
      ),
      ...[...text.matchAll(CLASS_BINDING)].map((match) => ({ name: match[1], index: match.index })),
    ].filter(({ name }) => MOTION_UTILITY.test(name.split(':').pop().replaceAll('!', '')));
    for (const { name, index } of motionClasses) {
      problems.push(
        `${where}:${lineOf(text, index)}  motion in a template: "${name}". ` +
          'Put the motion in the component CSS, with the motion tokens of tokens.css.',
      );
    }
    for (const match of text.matchAll(MOTION_STYLE)) {
      problems.push(
        `${where}:${lineOf(text, match.index)}  motion in a template: "${match[0].trim()}". ` +
          'Put the motion in the component CSS; a template may set a --_variable that it reads.',
      );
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
  console.error(`\n✖ ${problems.length} token problem(s)`);
  process.exit(1);
}
console.log(
  'Tokens: no px and no motion in templates, and every --spacing() file has its @reference.',
);
