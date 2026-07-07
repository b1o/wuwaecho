# Echo Terminal — WuWa Echo Simulator & Calculator

A fan-made, WuWa-styled web app for modelling **Wuthering Waves echo crafting**, driven by the
official echo substat probabilities. Two modes:

- **Simulator** — a game-like echo-crafting screen. Feed XP tubes to level an echo, unlock tuning at
  each +5 milestone, and reveal substats using the real probabilities. UX helpers remove the game's
  repetitive clicking: *feed to next milestone*, one-click *level & tune to max*, bulk tube input,
  undo/reset, a live session-cost readout, and a *target build* overlay that highlights the substats
  you're hunting and shows your live odds of hitting them.
- **Calculator** — pick up to 5 desired substats and get the probability a fully-tuned (+25) echo
  rolls all of them. Toggle **value thresholds** to also require minimum rolls per stat.

Built with **Angular 22** (standalone, signals, zoneless, `inject()`, new control flow) and
**Tailwind CSS v4**.

## The model

**Probabilities are exact**, transcribed from the official
[Echo Probabilities sheet](https://docs.google.com/spreadsheets/d/e/2PACX-1vRpu-3t2Sjx0DmBv0lAKFQIHWIw91Gf_uA3gKMQ389ES53X3mpsnO7SzTvEG_J7CJodoJE8ifNWPNoR/pubhtml):

- 13 substat types, drawn **without replacement** into 5 slots — so a specific not-yet-present stat
  has a `1/(13 − n)` chance to be the next reveal (7.69 → 11.11 %).
- Each rolled stat draws a value from its own distribution (see `src/app/data/substats.data.ts`).
- Calculator odds are closed-form: `P(types) = C(13−k, 5−k) / C(13, 5)`, multiplied by each stat's
  value-threshold probability. (5 stats → 1/1287 ≈ 0.078 %; 1 stat → 5/13 ≈ 38.5 %.)

**Economy** (EXP-per-level curves for 2★–5★, Sealed Tube EXP/shell costs, the flat 2,000-shell tune
fee) is transcribed from the WuWa wiki and isolated in `src/app/data/economy.config.ts` — edit it
there in one place if the game rebalances.

## Project layout

```
src/app/
  core/        # pure, framework-free logic
    models.ts        probability.ts   rng.ts
    echo-engine.ts   format.ts        (+ .spec.ts unit tests)
  data/        # substats.data.ts (probabilities), economy.config.ts (costs)
  services/    # echo-store.ts — signal store for the simulator (+ spec)
  shared/      # reusable UI: stat-badge, substat-picker, probability-readout, roll-threshold-select
  features/
    calculator/  # calculator-page
    simulator/   # simulator-page + echo-card, substat-slot, xp-feeder, tune-panel
```

`core/probability.ts` and `data/substats.data.ts` are shared by both modes, so the calculator and
the simulator can never disagree.

## Develop

```bash
npm start        # ng serve → http://localhost:4200/
npm test         # ng test  → Vitest unit tests (engine + store)
npm run build    # production build to dist/
```

## Notes

Fan project. Not affiliated with or endorsed by Kuro Games. Probability data from the community
"Echo Probabilities (Official)" sheet; economy figures from the Wuthering Waves Wiki.
