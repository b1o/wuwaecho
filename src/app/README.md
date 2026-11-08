# How this app is put together

Read this first. It shows where a feature lives and what it connects to. The product itself is
described in `docs/app-overview.md`, which stays on your machine.

## The layers

```
features/   pages and the parts that only one page uses
shared/     components that two or more features use
ui/         small parts that know nothing about the game
services/   signal stores: state, persistence, running work
core/       pure math and rules. No Angular. All randomness goes through an Rng
data/       game numbers: substat tables, costs, tube tiers
```

An upper layer may import a lower layer, never the reverse. A rule of the game goes in `core/` with
a spec, and a component only shows the result.

## Where each feature starts

| On the page                                  | Start here                                       | Connects to                                     |
| -------------------------------------------- | ------------------------------------------------ | ----------------------------------------------- |
| Calculator, Fresh Echo                       | `features/calculator/calculator-page`            | `GoalStore`, `core/probability`, `core/routes`  |
| Calculator, Data Modify: the two lists       | `features/calculator/modify-slots`               | `GoalStore`, `describeGoal` in `core/goal`      |
| Calculator, Data Modify: the panel           | `features/calculator/modify-detail`              | `core/reroll-estimate`, `rerollHitDistribution` |
| Share link and share card                    | `features/calculator/calculator-link`            | `share-goal`, and `worker/` imports this file   |
| Simulator, Manual: the echo and its slots    | `features/simulator/echo-card`                   | `EchoStore`, `substat-slot`                     |
| Simulator, Manual: tune, max out, undo       | `features/simulator/tune-controls`               | `EchoStore`, `core/echo-engine`                 |
| Simulator, Manual: Data Modify               | `features/simulator/reroll-panel`                | `EchoStore`; the locks are on `echo-card`       |
| Simulator, Manual: "Goal missed" and similar | `features/simulator/simulator-page/echo-verdict` | `goalProgress` in `core/probability`            |
| Simulator, Automation                        | `features/simulator/run-console`                 | `SimRunner`, `core/strategy-estimate`           |
| The tune & scrap rule editor                 | `features/simulator/strategy-builder`            | `core/strategy`                                 |
| The goal rows, on every page                 | `shared/goal-slots`                              | `GoalStore`, `goal-stat-row`, `stat-list`       |
| The big odds                                 | `shared/probability-readout`                     | Each page gives it a result                     |
| The page layout                              | `ui/stage`                                       | Every tool page                                 |
| Guides: one page for each common question    | `features/about/guide-list`, `guide-content`     | `guide-page`, routes, prerender, the sitemap    |
| The menu and top bar                         | `app.ts`, `app.html`                             | `ui/rail` for the moving marker                 |

## The state

- `services/goal-store`: the one goal, shared by all pages and saved. To change the goal, call this.
- `services/echo-store`: the echo on the Manual Simulator, its spend, and undo. Saved.
- `services/sim-runner`: one Automation run, in slices so that the page stays live.
- `services/sim-config`: the developer settings of `?dev`. Saved.

The calculator's kept stats and the simulator's locks are not in a store: each page owns them.

## The math in `core/`

| File                | Answers                                                                     |
| ------------------- | --------------------------------------------------------------------------- |
| `goal`              | What a goal is, and how it reads in words                                   |
| `combinatorics`     | `nCr`, bit counts, and "how many of these chances succeed"                  |
| `probability`       | The chance a goal lands: on a fresh echo, on one in progress, on one reroll |
| `echo-engine`       | Leveling, tuning, and rerolling one echo                                    |
| `bulk-runner`       | Crafting echoes one after another, for runs and simulations                 |
| `strategy`          | Tune & scrap rules and their presets                                        |
| `cost`              | The cost ledger, and how ledgers add                                        |
| `estimate`          | The cost of maxing every echo, refunds, and the luck spread                 |
| `strategy-estimate` | The cost of a tune & scrap strategy                                         |
| `reroll-estimate`   | The Transducers needed to finish a goal by rerolling                        |
| `routes`            | The three routes compared: max, scrap, and Modify                           |
| `format`            | Numbers as text. Templates use the pipes in `ui/format-pipes`               |

`estimate.spec.ts` covers `estimate`, `strategy-estimate`, `reroll-estimate`, and `routes` together,
because its simulations check them against each other. These numbers must not change: 28.6/286
echoes, 226/143 tubes, 1,016/2,570 tuners, the full plan 25P/7A/2M/4B, and 6.29% for both crits plus
at least 1 of 2 stats.

## Styling

One rule: **a component owns the look of its own template, in one `.css` file beside it.** To find
a style, open the `.css` file next to the component you see on the page.

1. **Component CSS.** Every component with a look has `styleUrl: './name.css'`, with the default
   encapsulation. There is no `ViewEncapsulation.None` and no inline `styles`. Use `:host` for the
   host element. The rules reach only the component's own template, so they cannot break another
   component, and another component cannot break them.
2. **Global CSS is `src/styles/` only.** `tokens.css` (colors, shadows, motion, layers, the window
   measures), `base.css` (the scene and plain HTML), `fonts.css`, `buttons.css` and `rail.css` (a
   directive cannot own a stylesheet), and `atoms.css` (classes with no behavior that two or more
   components use). A class that one component uses moves to that component.
3. **Tailwind utilities in a template are for layout and text only**: `flex`, `gap-*`, `mt-*`,
   `text-xs`, `text-ink-dim`. They stay out of skins. Component CSS has no layer, so it wins over
   utilities and atoms. Do not set the same property in both.
4. **A parent places a child, and never styles inside it.** A parent may set margin or flex on a
   child's host, through a class or a utility in its own template. To change how the child looks,
   add an input or a public `--variable` to the child. A component sets no outer margin of its own.
5. **Breakpoints.** The viewport decides one thing only: which layout the app uses, at Tailwind's
   `lg`. Write it as `@variant lg { ... }`, with `@reference 'tailwindcss';` at the top of the file,
   and never write the number by hand. Only the shell, the stage, the odds, the stat list, and
   the tool heading do this. Every other responsive rule is a `@container` query on the component's
   own width, so it works in any column. There is one exception: `route-list` uses `max-sm`, because
   its phone layout does not follow from its width (the panel is narrower at 1024 than on a phone).
6. **The window inside the page.** `.shell-main` zooms the page on a large window, so `vh` and `vw`
   are wrong there. Use `--window-height` and `--window-width` from `tokens.css`. They are correct
   at any zoom, so that a component needs no knowledge of the zoom.
7. **Names and values.** A public variable has a plain name and a `var()` fallback at the point of
   use. A private variable starts with `--_`. Name each value that depends on another element.
   Take z-indexes from `--z-*`.
8. **Sizes come from the tokens in `tokens.css`, not from numbers.**
   - Space and element sizes: `--spacing(n)` with `n` on a half step, so all of them sit on a 2px
     grid. It is the same step as `mt-2` or `gap-3` in a template. A file that uses it starts with
     `@reference 'tailwindcss';`, or the function stays raw in the output.
   - Font sizes: `var(--text-2xs)` to `var(--text-3xl)` in CSS, and `text-2xs` to `text-3xl` in a
     template. These are the only sizes: the scale replaces Tailwind's, so there is no
     `text-[13px]`. Only the odds' fluid display sizes are outside it, named in their component.
   - Named measures: `--touch-target`, `--hairline`, the `--stage-*` widths, the `--radius-*`
     shapes, and the window measures (`--shell-max-width`, `--design-window-*`).
   - px only where it is the honest unit: strokes (borders, rings, outlines and their offsets),
     shadows, filters, and container-query thresholds, where CSS allows no `var()`.
   - `npm run lint` enforces this, and the deploy runs it first. Stylelint rejects any other px
     in CSS. A real exception gets a disable comment with its reason, and a comment without a
     reason fails too:
     `/* stylelint-disable-next-line unit-disallowed-list -- <why px> */`.
     ESLint (`eslint.config.mjs`) rejects px in templates: a Tailwind arbitrary value such as
     `text-[13px]`, and px in a static `style`. A small Stylelint plugin
     (`scripts/stylelint-spacing-reference.mjs`) rejects a component stylesheet that calls
     `--spacing()` without its `@reference`.
9. **Motion comes from the motion tokens in `tokens.css`, not from numbers.**
   - A change takes the duration of its role. `--duration-feedback` (150ms): a control answers
     the pointer or the keyboard, or a small part beside it appears, fades, or turns.
     `--duration-move` (250ms): a surface or a value travels across the page, such as the phone
     sheet or a meter's fill. `--duration-reveal` (500ms): a result that the player waits for
     arrives, such as a substat that a tune reveals.
   - Items that enter together start `--delay-stagger` apart. A template sets the item's place
     in a private variable (`[style.--_reveal-order]`), and the CSS multiplies it.
   - Easings: `--ease-standard` for every change, and `--ease-reveal` (an overshoot) for a
     reveal only.
   - Motion answers what the player does. A work area has no motion that loops or starts by
     itself. A layout change is instant.
   - The reduced-motion rule in `base.css` cuts every duration. The rail ball in `ui/rail.ts`
     takes no token: a spring moves it, and the script skips the flight under reduced motion.
   - Motion lives in component CSS. A template has no motion utility (`transition`,
     `duration-*`, `ease-*`, `delay-*`, `animate-*`) and no bound `transition` or `animation`
     style. `npm run lint` enforces this: Stylelint rejects a raw time or easing in a
     `transition*` or `animation*` property (only `0s` is free, for an instant step), and
     ESLint rejects motion in templates, inline templates, and host bindings. A new role needs
     a new token and a reason in `tokens.css`.
10. **The linters.** `npm run lint` runs Stylelint on `src/**/*.css` and ESLint on `src/app`.
    ESLint reads Angular templates through `angular-eslint`, and it checks Tailwind classes with
    `eslint-plugin-better-tailwindcss` (`no-restricted-classes`). It sees static `class`,
    `[class]`, `[ngClass]`, and `[class.name]`. Style bindings go through the core rule
    `no-restricted-syntax`. Only these token rules are on: the recommended Angular and
    TypeScript rule sets are a separate decision.

All the CSS features in use (native nesting, `:has()`, container queries, `@starting-style`,
`@property`, `color-mix()`, subgrid) work in all current browsers. The build also flattens nesting.
