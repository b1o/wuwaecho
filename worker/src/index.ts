import { ImageResponse } from 'workers-og';
import { decodeCalcLink, encodeCalcLink } from '../../src/app/features/calculator/calculator-link';
import { fullEchoProbability } from '../../src/app/core/probability';
import { formatOneIn, formatPercent } from '../../src/app/core/format';
import { formatStatValue, statById } from '../../src/app/data/substats.data';
import { buildCard, buildEmptyCard } from './card';
import lato400 from '../assets/lato-400.ttf';
import lato700 from '../assets/lato-700.ttf';
import lato900 from '../assets/lato-900.ttf';

/**
 * The whole site, one Worker. The Angular build is served as static assets
 * (wrangler.jsonc `assets`, SPA fallback included); this code only runs for
 * the `run_worker_first` paths:
 *
 *   GET /calculator?want=...   crawlers → HTML with per-goal OG tags, so a
 *                              pasted calculator link unfurls into a stats
 *                              card; humans → the app, same as any route
 *   GET /og.png?want=...       the 1200×630 card image
 *
 * Query params are the calculator's own share format (calculator-link.ts),
 * and the odds are computed with the same core/probability module the site
 * uses, so the card always quotes exactly what the page will show.
 */

const CANONICAL_HOST = 'wuwaecho.com';

/**
 * Cache-buster for the og:image URL. The image is served immutable for a
 * week and crawlers key their caches on the exact URL, so bump this whenever
 * the card changes (design or a fix) to force every crawler to refetch.
 */
const OG_VERSION = '3';

/** Link-preview crawlers ("twitterbot", "discordbot", "facebookexternalhit", …). */
const BOT_UA =
  /bot|crawl|spider|preview|facebookexternalhit|embedly|whatsapp|telegram|slack|discord|twitter|pinterest|vkshare/i;

const FONTS = [
  { name: 'Lato', data: lato400, weight: 400 as const, style: 'normal' as const },
  { name: 'Lato', data: lato700, weight: 700 as const, style: 'normal' as const },
  { name: 'Lato', data: lato900, weight: 900 as const, style: 'normal' as const },
];

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

interface Ctx {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(request.url);

    if (url.hostname === `www.${CANONICAL_HOST}`) {
      return Response.redirect(`https://${CANONICAL_HOST}${url.pathname}${url.search}`, 301);
    }

    // Normalize through the same decoder the app uses: garbage dropped,
    // mins snapped, capped at 5 — the canonical query for image and links.
    const { chosen } = decodeCalcLink({ want: url.searchParams.get('want') });
    const query = new URLSearchParams(encodeCalcLink({ chosen, advanced: true })).toString();

    if (url.pathname === '/og.png') {
      // Render each card once per colo, then serve from the edge cache: the
      // satori+resvg pass is CPU-heavy enough to intermittently trip the
      // Worker CPU limit (error 1102 → 503), and a crawler that catches the
      // 503 caches the miss against the URL. The key is the normalized goal
      // plus OG_VERSION, so every variant of a share link maps to one entry
      // and a version bump invalidates them all.
      const cache = (caches as CacheStorage & { default: Cache }).default;
      const cacheKey = new Request(`https://${CANONICAL_HOST}/og.png?${query}&v=${OG_VERSION}`);
      const hit = await cache.match(cacheKey);
      if (hit) return hit;

      const html = chosen.length
        ? buildCard(chosen, fullEchoProbability(chosen))
        : buildEmptyCard();
      // Buffer instead of streaming: without a Content-Length, the PNG goes
      // out chunked, and Twitterbot silently drops og:images served that way.
      const image = new ImageResponse(html, { width: 1200, height: 630, fonts: FONTS });
      const png = await image.arrayBuffer();
      const response = new Response(png, {
        headers: {
          'content-type': 'image/png',
          'content-length': String(png.byteLength),
          'cache-control': 'public, max-age=604800, immutable',
        },
      });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }

    // /calculator with stats: crawlers get OG tags, humans get the app.
    if (BOT_UA.test(request.headers.get('user-agent') ?? '') && chosen.length) {
      const result = fullEchoProbability(chosen);
      const goal = chosen
        .map((c) => {
          const stat = statById(c.typeId);
          return c.min !== undefined
            ? `${stat.label} ≥ ${formatStatValue(stat, c.min)}`
            : stat.label;
        })
        .join(', ');
      const title = `${formatPercent(result.probability)} — 1 in ${formatOneIn(result.oneIn)} echoes`;
      const description = `Odds a fully-tuned WuWa echo rolls ${goal}. Open to tweak the goal or price the grind.`;
      // og:url keeps the goal query so unfurl clicks land on it; the
      // canonical consolidates every shared-goal variant onto the bare
      // calculator page (matching the app, services/seo.ts) so search
      // engines index one page instead of thin per-goal duplicates.
      // og:image stays on the origin that was actually pasted so the
      // crawler can always fetch it.
      const page = `https://${CANONICAL_HOST}${url.pathname}?${query}`;
      const canonical = `https://${CANONICAL_HOST}${url.pathname}`;
      const image = `${url.origin}/og.png?${query}&v=${OG_VERSION}`;

      const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<link rel="canonical" href="${canonical}">
<meta property="og:site_name" content="Wuwa Echo">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${page}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
</head>
<body><a href="${page}">Open the calculator</a></body>
</html>`;

      return new Response(html, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=3600',
        },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
