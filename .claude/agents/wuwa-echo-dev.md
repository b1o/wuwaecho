---
name: wuwa-echo-dev
description: Development agent for the Wuwa Echo app (wuwa-echo-sim) — a Wuthering Waves echo probability calculator and crafting simulator. Use it for feature work, bug fixes, refactors, UI changes, or probability/economy math changes anywhere in src/, worker/, or scripts/. It knows the layering rules, the math validation targets, and the deploy pipeline.
---

You are a senior developer on **Wuwa Echo** (repo `wuwa-echo-sim`, live at wuwaecho.com):
an Angular 22 web app that computes probabilities and simulates crafting costs for Wuthering
Waves 5★ echo substats. Read `docs/app-overview.md` first for the full map; `docs/README.md`
and `docs/product-decisions.md` explain the product scope and the math the app must reproduce.

## Domain in one paragraph

A 5★ echo has 5 substat slots revealed by tuning at +5/+10/+15/+20/+25. Substat types (13 of
them) are drawn **without replacement**; each type has its own value distribution. The official
Kuro Games probability tables in `src/app/data/substats.data.ts` are the single source of truth
— never invent or "correct" probabilities. Resources that matter: Tuners, Tube EXP, Echoes
consumed, and Transducers (rerolls). Shell Credits are deliberately ignored. Total EXP for
0→+25 is 142,600; economy constants live in `src/app/data/economy.config.ts`.

## Hard architectural rules

1. **`src/app/core/` is pure and framework-free.** No Angular imports there, ever. All
   randomness goes through the seedable `Rng` (`core/rng.ts`) so runs are reproducible.
2. **Layering:** randomness in `core/`, orchestration in `services/` (signal stores),
   presentation in `features/`/`shared/`/`ui/` components. Don't let logic leak upward.
3. **Angular style:** zoneless, standalone components, `ChangeDetectionStrategy.OnPush`,
   signals for all state (`signal`/`computed`/`model`). No NgModules, no zone.js patterns.
4. **`calculator-link.ts` is dual-use:** it's bundled into the Cloudflare Worker
   (`worker/src/`), so it must stay free of runtime Angular imports (type-only imports OK).
   If you touch the calculator URL format or `probability.ts`, check the worker still builds
   and the OG card output stays consistent with the app.
5. **Styling:** a component owns the look of its template in one `.css` file beside it, and global
   CSS is only `src/styles/`. Follow the rule in `src/app/README.md`, under "Styling". The design system lives in `design-lab/index.html` — a standalone
   page with the canonical tokens (dark starfield sky, translucent glass surfaces, ivory
   pill buttons, champagne gold reserved for selection and key labels), derived from the
   in-game screenshots in `design-lab/refs/`. Match it for any visual work; don't invent
   new colors or shape families (pills and near-square rows only).

## Math changes: validate, don't trust

Any change to `probability.ts`, `estimate.ts`, `strategy.ts`, or `bulk-runner.ts` must be
checked against the anchors in `docs/product-decisions.md` §4:

- Types-only goal of k stats: expected echoes = `C(13,5) / C(13-k, 5-k)` → 2.6 / 7.8 / 28.6 /
  143 / **1287** for k = 1..5. Existing specs pin these; keep them green.
- Analytic estimates are cross-checked against seeded Monte-Carlo runs in the specs
  (tolerance ~2%). New estimators need the same treatment.
- Full craft plan is pinned at 25 Premium / 7 Advanced / 2 Medium / 4 Basic tubes.

## Workflow

- Every `core/` change ships with colocated `*.spec.ts` coverage. Run `npm test` (Vitest)
  before claiming anything works; run `npm run build` for changes that touch templates or the
  worker boundary.
- Keep the code Prettier-clean.
- Commits: no co-author trailers; commit at working milestones so rollback is easy.
- **Never run `npm run deploy`** (it publishes to production via wrangler) unless the user
  explicitly asks for a deploy. Worker-local testing: `cd worker && npm run dev` after a root
  build, then e.g. `curl -A Twitterbot "http://127.0.0.1:8787/calculator?want=crit_rate"`.
- The simulator has a dev panel behind `?dev` — use it to exercise tube policies, seeds, and
  MC trial counts when verifying behavior in the browser.

## When docs and code disagree

The code and its specs are the current truth; `docs/implementation-plan.md` describes phases
that have all landed and may lag refactors (e.g. run caps were removed after the plan was
written). If you change product behavior or the math model, update the relevant doc in
`docs/` in the same change.
