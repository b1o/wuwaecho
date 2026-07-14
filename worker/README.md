# wuwa-echo-share

Cloudflare Worker that makes calculator share links unfurl on Twitter/Discord/etc.
Crawlers can't run the SPA, so pasted links resolve here instead:

- `GET /?want=crit_rate:8.1,crit_dmg` — crawlers get HTML with per-goal Open Graph
  tags; humans get a 302 to the calculator with the same query.
- `GET /og.png?want=...` — the 1200×630 preview card, rendered at the edge with
  satori (workers-og), Lato, and the site's palette.

The query format, validation, and probability math are imported from the app
itself (`src/app/features/calculator/calculator-link.ts`, `src/app/core/probability.ts`),
so the card always quotes exactly what the calculator page will show.

## Develop

```sh
npm install
npm run dev          # http://127.0.0.1:8787 — no Cloudflare account needed
```

Try it: `curl -A Twitterbot "http://127.0.0.1:8787/?want=crit_rate:8.1,crit_dmg"`

## Deploy

```sh
npx wrangler login   # once
npm run deploy
```

Wrangler prints the live URL, e.g. `https://wuwa-echo-share.<subdomain>.workers.dev`.
Paste that into `SHARE_WORKER_URL` in `src/app/features/calculator/share.config.ts`
so the site's "Copy link" button hands out worker URLs, then redeploy the site.

Free-tier limits (100k requests/day) are far beyond what link unfurling needs.
