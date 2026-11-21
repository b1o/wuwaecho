# wuwaecho — the site's Worker

One Cloudflare Worker hosts everything at https://wuwaecho.com:

- **The site** — the Angular build (`../dist/wuwa-echo-sim/browser`) served as
  static assets. Each page is prerendered HTML (`calculator/index.html`, …, served
  at `/calculator` without a trailing slash), `/` is a 301 to `/calculator`
  (`public/_redirects`), and any other path gets `public/404.html` with status 404.
  Static requests are free and unmetered.
- **`GET /calculator?want=...`** — runs worker-first: link-preview crawlers
  (Twitter, Discord, …) get HTML with per-goal Open Graph tags so pasted
  calculator links unfurl into a stats card; humans get the app as usual.
- **`GET /og.png?want=...`** — the 1200×630 preview card, rendered at the edge
  with satori (workers-og), Lato, and the site's palette.

The query format, validation, and probability math are imported from the app
itself (`src/app/features/calculator/calculator-link.ts`, `src/app/core/probability.ts`),
so the card always quotes exactly what the calculator page will show. The crawler
rule is `src/app/features/calculator/link-preview-crawler.ts`, so that the app's
test run covers it.

## Develop

```sh
npm run build        # in the repo root — the worker serves dist/
cd worker
npm install
npm run dev          # http://127.0.0.1:8787 — no Cloudflare account needed
```

Try it: `curl -A Twitterbot "http://127.0.0.1:8787/calculator?want=crit_rate:8.1,crit_dmg"`

## Deploy

From the repo root: `npm run deploy`. That runs the tests, stamps the build
info, builds the Angular app into `dist/`, and runs `wrangler deploy` here —
the whole pipeline, no CI (see `scripts/deploy.mjs`).

Worker-only redeploy (dist/ already built): `npm run deploy` in this folder.

The custom domain routes (`wuwaecho.com`, `www.wuwaecho.com`) are declared in
`wrangler.jsonc`; the first deploy after the zone exists in the account creates
the DNS records and certificates automatically. `wrangler` needs Cloudflare
credentials — either `wrangler login` or a `CLOUDFLARE_API_TOKEN` env var
("Edit Cloudflare Workers" scope).
