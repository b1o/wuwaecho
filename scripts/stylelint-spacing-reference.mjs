// A Stylelint rule that no published rule covers: a component stylesheet that calls --spacing()
// has `@reference 'tailwindcss';`. Without it, Tailwind does not compile the file, the call
// stays raw, and the browser drops the whole declaration with no error. See src/app/README.md,
// "Styling", rule 8. .stylelintrc.json turns it on for src/app only: the global sheets in
// src/styles are compiled as part of src/styles.css, which imports Tailwind itself.

import stylelint from 'stylelint';

const {
  createPlugin,
  utils: { report, ruleMessages },
} = stylelint;

const ruleName = 'local/spacing-needs-reference';
const messages = ruleMessages(ruleName, {
  rejected:
    '--spacing() without "@reference \'tailwindcss\';" at the top of the file: the call is not compiled, and the browser drops the declaration',
});

const TAILWIND = /^['"]tailwindcss['"]$/;

/** @type {import('stylelint').Rule} */
const rule = (enabled) => (root, result) => {
  if (!enabled) return;
  let referenced = false;
  root.walkAtRules('reference', (atRule) => {
    if (TAILWIND.test(atRule.params.trim())) referenced = true;
  });
  if (referenced) return;
  // the first call is enough: one line at the top fixes every call in the file
  root.walkDecls((decl) => {
    if (!decl.value.includes('--spacing(')) return;
    report({ ruleName, result, node: decl, message: messages.rejected, word: '--spacing(' });
    return false;
  });
};
rule.ruleName = ruleName;
rule.messages = messages;

export default createPlugin(ruleName, rule);
