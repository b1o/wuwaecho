// ESLint checks the templates for the token rules that Stylelint cannot see, because Stylelint
// reads .css files only. See src/app/README.md, "Styling", rules 8 and 9. Only these rules are
// on: the recommended Angular and TypeScript rule sets are not.
//
// - A template has no px: no Tailwind arbitrary value such as text-[13px], and no px in a
//   static style attribute. Use the scale (text-sm, w-5.5), or a component class.
// - A template sets no motion: no Tailwind motion utility (transition, duration-150, ease-out,
//   delay-75, animate-spin), and no transition or animation in a style. Motion lives in the
//   component's CSS, where it takes the motion tokens of tokens.css.
//
// The .html files and the inline templates of the .ts files get the same rules: the Angular
// processor gives each inline template to the .html block as a file of its own.

import angular from 'angular-eslint';
import betterTailwindcss from 'eslint-plugin-better-tailwindcss';
import { defineConfig } from 'eslint/config';
import { parser as typescriptParser } from 'typescript-eslint';

/** The Tailwind motion utilities, after any variants (lg:, hover:) and with an optional ! */
const MOTION_CLASS =
  '^(?:\\S*:)?!?(?:transition(?:-[\\w-]+)?|duration-\\S+|delay-\\S+|ease-\\S+|animate-\\S+)!?$';
/** A px number inside a Tailwind arbitrary value: the brackets of text-[13px] or p-[2px_4px] */
const ARBITRARY_PX = '\\[[^\\]]*?\\d*\\.?\\d+px[^\\]]*\\]';

const MOTION_MESSAGE =
  'Motion in a template. Put the motion in the component CSS, with the motion tokens of tokens.css.';
const MOTION_STYLE_MESSAGE =
  'Motion in a template. Put the motion in the component CSS; a template may set a --_variable that the CSS reads.';
const PX_MESSAGE = 'px in a template. Use the scale (text-sm, mt-2, w-5.5) or a component class.';

export default defineConfig([
  {
    files: ['src/app/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    languageOptions: { parser: typescriptParser },
    processor: angular.processInlineTemplates,
    rules: {
      // a host binding in the component's metadata, such as '[style.animation-delay.ms]'
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Property[key.value=/^\\[(style\\.(transition|animation)|class\\.(transition|duration-|delay-|ease-|animate-))/]',
          message: MOTION_STYLE_MESSAGE,
        },
      ],
    },
  },
  {
    files: ['src/app/**/*.html'],
    languageOptions: { parser: angular.templateParser },
    plugins: { 'better-tailwindcss': betterTailwindcss },
    settings: { 'better-tailwindcss': { entryPoint: 'src/styles.css' } },
    rules: {
      'better-tailwindcss/no-restricted-classes': [
        'error',
        {
          restrict: [
            { pattern: MOTION_CLASS, message: MOTION_MESSAGE },
            { pattern: ARBITRARY_PX, message: PX_MESSAGE },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          // [style.transition], [style.animation-delay.ms], and the like
          selector: 'BoundAttribute[keySpan.details=/^style\\.(transition|animation)/]',
          message: MOTION_STYLE_MESSAGE,
        },
        {
          selector: 'TextAttribute[name="style"][value=/(transition|animation)/]',
          message: MOTION_STYLE_MESSAGE,
        },
        {
          selector: 'TextAttribute[name="style"][value=/\\d*\\.?\\d+px/]',
          message: PX_MESSAGE,
        },
      ],
    },
  },
]);
