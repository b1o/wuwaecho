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
 * Share endpoint for the calculator. Crawlers can't run the SPA, so this
 * worker is what a pasted link resolves to:
 *
 *   GET /?want=crit_rate:8.1,crit_dmg   crawler → HTML with per-goal OG tags
 *                                       human   → 302 to the calculator
 *   GET /og.png?want=...                the 1200×630 card image
 *
 * Query params are the calculator's own share format (calculator-link.ts),
 * and the odds are computed with the same core/probability module the site
 * uses, so the card always quotes exactly what the page will show.
 */

const SITE = 'https://b1o.github.io/wuwa-echo-sim/';

/** Link-preview crawlers ("twitterbot", "discordbot", "facebookexternalhit", …). */
const BOT_UA =
  /bot|crawl|spider|preview|facebookexternalhit|embedly|whatsapp|telegram|slack|discord|twitter|pinterest|vkshare/i;

const FONTS = [
  { name: 'Lato', data: lato400, weight: 400 as const, style: 'normal' as const },
  { name: 'Lato', data: lato700, weight: 700 as const, style: 'normal' as const },
  { name: 'Lato', data: lato900, weight: 900 as const, style: 'normal' as const },
];

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Normalize through the same decoder the app uses: garbage dropped,
    // mins snapped, capped at 5 — the canonical query for image and links.
    const { chosen } = decodeCalcLink({ want: url.searchParams.get('want') });
    const query = new URLSearchParams(encodeCalcLink({ chosen, advanced: true })).toString();

    if (url.pathname === '/og.png') {
      const html = chosen.length
        ? buildCard(chosen, fullEchoProbability(chosen))
        : buildEmptyCard();
      const image = new ImageResponse(html, { width: 1200, height: 630, fonts: FONTS });
      return new Response(image.body, {
        headers: {
          'content-type': 'image/png',
          'cache-control': 'public, max-age=604800, immutable',
        },
      });
    }

    const target = chosen.length ? `${SITE}calculator?${query}` : SITE;

    if (!BOT_UA.test(request.headers.get('user-agent') ?? '')) {
      return Response.redirect(target, 302);
    }

    const result = fullEchoProbability(chosen);
    const goal = chosen
      .map((c) => {
        const stat = statById(c.typeId);
        return c.min !== undefined ? `${stat.label} ≥ ${formatStatValue(stat, c.min)}` : stat.label;
      })
      .join(', ');
    const title = chosen.length
      ? `${formatPercent(result.probability)} — 1 in ${formatOneIn(result.oneIn)} echoes`
      : 'Echo Terminal — WuWa Echo Simulator & Substat Calculator';
    const description = chosen.length
      ? `Odds a fully-tuned WuWa echo rolls ${goal}. Open to tweak the goal or price the grind.`
      : 'Set a substat goal, compare crafting methods, and see the true cost.';
    const image = `${url.origin}/og.png${query ? `?${query}` : ''}`;

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta property="og:site_name" content="Echo Terminal">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url.origin}${url.pathname}${query ? `?${query}` : ''}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta http-equiv="refresh" content="0;url=${target}">
</head>
<body><a href="${target}">Open the calculator</a></body>
</html>`;

    return new Response(html, {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=3600',
      },
    });
  },
};
