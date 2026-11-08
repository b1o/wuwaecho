import {
  DOCUMENT,
  EnvironmentProviders,
  inject,
  provideEnvironmentInitializer,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { NavigationEnd, Router, TitleStrategy } from '@angular/router';

export const SITE_ORIGIN = 'https://wuwaecho.com';

/** Route `data` key holding the page's meta description. */
export const ROUTE_DESCRIPTION = 'description';

/** Route `data` key holding the page's {@link ShareImage}. */
export const ROUTE_SHARE_IMAGE = 'shareImage';

/** The image of a link preview: a path on the site, and its alt text. */
export interface ShareImage {
  path: string;
  alt: string;
}

/** The site's own card, for a page with no image of its own. It is 1200×630, like the odds card. */
export const DEFAULT_SHARE_IMAGE: ShareImage = {
  path: '/og1.png',
  alt: 'Wuwa Echo — Wuthering Waves echo simulator and substat calculator',
};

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
 * - The link-preview tags (Open Graph and X): the page's URL, title, description, and
 *   image. index.html ships the home page's values, and every prerendered page starts
 *   from that file, so each page must replace them. The image is the route's
 *   {@link ShareImage}, or {@link DEFAULT_SHARE_IMAGE}.
 *
 * It also runs in the build-time prerender (app.routes.server.ts), so each
 * page's HTML ships with its own canonical, description, and preview tags.
 */
export function provideRouteSeo(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const doc = inject(DOCUMENT);
    const router = inject(Router);
    const meta = inject(Meta);
    const titles = inject(TitleStrategy);
    router.events.subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;

      const url = canonicalUrlFor(event.urlAfterRedirects);
      let link = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!link) {
        link = doc.createElement('link');
        link.rel = 'canonical';
        doc.head.appendChild(link);
      }
      link.href = url;
      meta.updateTag({ property: 'og:url', content: url });

      const title = titles.buildTitle(router.routerState.snapshot);
      if (title) {
        meta.updateTag({ property: 'og:title', content: title });
        meta.updateTag({ name: 'twitter:title', content: title });
      }

      let route = router.routerState.snapshot.root;
      while (route.firstChild) route = route.firstChild;
      const description = route.data[ROUTE_DESCRIPTION];
      if (typeof description === 'string') {
        meta.updateTag({ name: 'description', content: description });
        meta.updateTag({ property: 'og:description', content: description });
        meta.updateTag({ name: 'twitter:description', content: description });
      }

      const image: ShareImage = route.data[ROUTE_SHARE_IMAGE] ?? DEFAULT_SHARE_IMAGE;
      meta.updateTag({ property: 'og:image', content: `${SITE_ORIGIN}${image.path}` });
      meta.updateTag({ property: 'og:image:alt', content: image.alt });
      meta.updateTag({ name: 'twitter:image', content: `${SITE_ORIGIN}${image.path}` });
    });
  });
}
