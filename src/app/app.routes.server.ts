import { RenderMode, ServerRoute } from '@angular/ssr';
import { GUIDES, guidePath } from './features/about/guide-list';

/**
 * The pages are rendered to HTML at build time, so crawlers that run no
 * JavaScript (search engines, AI fetchers) read the real text, title, and
 * canonical of each page. The browser then hydrates that HTML.
 *
 * Everything else stays client-side. A prerendered redirect would only be a
 * `<meta http-equiv="refresh">` page, so `/` → `/calculator` is a real 301 in
 * public/_redirects, and unknown paths get public/404.html with a 404 status
 * (worker/wrangler.jsonc `not_found_handling`).
 */
export const serverRoutes: ServerRoute[] = [
  { path: 'calculator', renderMode: RenderMode.Prerender },
  { path: 'simulator', renderMode: RenderMode.Prerender },
  { path: 'about', renderMode: RenderMode.Prerender },
  ...GUIDES.map(
    (g): ServerRoute => ({ path: guidePath(g.slug).slice(1), renderMode: RenderMode.Prerender }),
  ),
  { path: '**', renderMode: RenderMode.Client },
];
