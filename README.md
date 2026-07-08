# Echo Terminal — WuWa Echo Simulator & Calculator

A fan-made, WuWa-styled web app for modelling **Wuthering Waves echo crafting**, driven by the
official echo substat probabilities. Two modes:

- **Simulator** — a game-like echo-crafting screen. Feed XP tubes to level an echo, unlock tuning at
  each +5 milestone, and reveal substats using the real probabilities. One morphing button drives the
  whole loop (_Level to +N_ ↔ _Tune substat_), with one-click _Max out_, undo/reset, manual tube
  feeding, a live session cost in tubes, and a _target build_ overlay that highlights the substats
  you're hunting and shows your live odds of hitting them.
- **Calculator** — pick up to 5 desired substats and get the probability a fully-tuned (+25) echo
  rolls all of them. Toggle **value thresholds** to also require minimum rolls per stat.

Built with **Angular 22** (standalone, signals, zoneless, `inject()`, new control flow) and
**Tailwind CSS v4**.

## The model

**Probabilities are exact**, transcribed from Kuro's official
[probability disclosure](https://wutheringwaves.kurogames.com/p/language_ko/product_info.html):

- 13 substat types, drawn **without replacement** into 5 slots — so a specific not-yet-present stat
  has a `1/(13 − n)` chance to be the next reveal (7.69 → 11.11 %).
- Each rolled stat draws a value from its own distribution (see `src/app/data/substats.data.ts`).
- Calculator odds are closed-form: `P(types) = C(13−k, 5−k) / C(13, 5)`, multiplied by each stat's
  value-threshold probability. (5 stats → 1/1287 ≈ 0.078 %; 1 stat → 5/13 ≈ 38.5 %.)

**Economy** (EXP-per-level curves for 2★–5★, Sealed Tube EXP values, the flat 2,000-shell tune fee)
is verified against the game's own data files
([Dimbreath/WutheringData](https://github.com/Dimbreath/WutheringData), `ConfigDB/PhantomLevel.json`)
and isolated in `src/app/data/economy.config.ts` — edit it there in one place if the game rebalances.
Leveling feeds **discrete tubes** like the game: leftover XP carries into the next level, and the
unavoidable overshoot at +25 is wasted.

## Project layout

```
src/app/
  core/        # pure, framework-free logic
    models.ts        probability.ts   rng.ts
    echo-engine.ts   format.ts        (+ .spec.ts unit tests)
  data/        # substats.data.ts (probabilities), economy.config.ts (costs)
  services/    # echo-store.ts — signal store for the simulator (+ spec)
  ui/          # design-system atoms: ww-button, ww-stat-row, ww-meter (skins in styles.css)
  shared/      # reusable UI: stat-badge, substat-picker, probability-readout, roll-threshold-select
  features/
    calculator/  # calculator-page
    simulator/   # simulator-page + echo-card, substat-slot, xp-feeder
```

`core/probability.ts` and `data/substats.data.ts` are shared by both modes, so the calculator and
the simulator can never disagree.

## Develop

```bash
npm start        # ng serve → http://localhost:4200/
npm test         # ng test  → Vitest unit tests (engine + store)
npm run build    # production build to dist/
```

## Deploy

Pushing to `master` deploys to **GitHub Pages** via `.github/workflows/deploy.yml`: tests run, the
app builds with `--base-href /<repo>/`, and `index.html` is copied to `404.html` so deep links
survive Pages' static 404 handling. One-time setup: repo **Settings → Pages → Source: GitHub
Actions**.

## Notes

Fan project. Not affiliated with or endorsed by Kuro Games. Probability data from Kuro's official
probability disclosure; economy figures from the game's data files.
