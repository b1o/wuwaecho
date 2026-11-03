import {
  DOCUMENT,
  EnvironmentProviders,
  inject,
  provideEnvironmentInitializer,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';

export const SITE_ORIGIN = 'https://wuwaecho.com';

/** Route `data` key holding the page's meta description. */
export const ROUTE_DESCRIPTION = 'description';

/**
 * Canonical URL for a router URL: the path on the canonical origin, query
 * dropped. Params (`?want=…`, `?dev`) prefill the page rather than changing
 * its content, so every variant consolidates onto the bare route — the share
 * worker's bot pages point their canonical at /calculator the same way.
 */
export function canonicalUrlFor(routerUrl: string): string {
  return `${SITE_ORIGIN}${new URL(routerUrl, SITE_ORIGIN).pathname}`;
}

/**
 * Per-route SEO tags. The router's TitleStrategy already handles `<title>`;
 * this keeps the rest of the head in step on every navigation:
 *
 * - `<link rel="canonical">` — index.html ships the homepage canonical; this
 *   rewrites it (including on the initial navigation and through redirects,
 *   so `/` canonicalizes to `/calculator`, the content it renders).
 * - `<meta name="description">` — from the deepest route's data.
 *
 * It also runs in the build-time prerender (app.routes.server.ts), so each
 * page's HTML ships with its own canonical and description.
 */
export function provideRouteSeo(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const doc = inject(DOCUMENT);
    const router = inject(Router);
    const meta = inject(Meta);
    router.events.subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;

      let link = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!link) {
        link = doc.createElement('link');
        link.rel = 'canonical';
        doc.head.appendChild(link);
      }
      link.href = canonicalUrlFor(event.urlAfterRedirects);

      let route = router.routerState.snapshot.root;
      while (route.firstChild) route = route.firstChild;
      const description = route.data[ROUTE_DESCRIPTION];
      if (typeof description === 'string') {
        meta.updateTag({ name: 'description', content: description });
      }
    });
  });
}
