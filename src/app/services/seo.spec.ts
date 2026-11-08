import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import {
  DEFAULT_SHARE_IMAGE,
  ROUTE_SHARE_IMAGE,
  SITE_ORIGIN,
  canonicalUrlFor,
  provideRouteSeo,
} from './seo';

describe('canonicalUrlFor', () => {
  it('points a route at itself on the canonical origin', () => {
    expect(canonicalUrlFor('/simulator')).toBe(`${SITE_ORIGIN}/simulator`);
    expect(canonicalUrlFor('/about')).toBe(`${SITE_ORIGIN}/about`);
  });

  it('drops every query — params prefill the page, they are not its identity', () => {
    expect(canonicalUrlFor('/simulator?dev')).toBe(`${SITE_ORIGIN}/simulator`);
    expect(canonicalUrlFor('/calculator?want=crit_rate,crit_dmg')).toBe(
      `${SITE_ORIGIN}/calculator`,
    );
  });
});

describe('provideRouteSeo', () => {
  function canonicalHref(doc: Document): string | undefined {
    return doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
  }
  function description(doc: Document): string | undefined {
    return doc.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content;
  }
  /** The content of a `property` meta tag (Open Graph) or a `name` one (X). */
  function tag(doc: Document, key: string): string | undefined {
    const attr = key.startsWith('og:') ? 'property' : 'name';
    return doc.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)?.content;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'calculator',
            title: 'Calc',
            children: [],
            data: { description: 'calc goes brr' },
          },
          { path: 'simulator', children: [] },
          {
            path: 'guides/odds',
            title: 'Odds guide',
            children: [],
            data: {
              description: 'the odds',
              [ROUTE_SHARE_IMAGE]: { path: '/og.png?want=crit_rate', alt: 'Odds card' },
            },
          },
        ]),
        provideRouteSeo(),
      ],
    });
  });

  afterEach(() => {
    const head = TestBed.inject(DOCUMENT).head;
    head.querySelector('link[rel="canonical"]')?.remove();
    head.querySelectorAll('meta[name], meta[property]').forEach((m) => m.remove());
  });

  it('writes canonical and description on navigation and rewrites on the next one', async () => {
    const router = TestBed.inject(Router);
    const doc = TestBed.inject(DOCUMENT);

    await router.navigateByUrl('/calculator?want=crit_rate,crit_dmg');
    expect(canonicalHref(doc)).toBe(`${SITE_ORIGIN}/calculator`);
    expect(description(doc)).toBe('calc goes brr');

    await router.navigateByUrl('/simulator?dev');
    expect(canonicalHref(doc)).toBe(`${SITE_ORIGIN}/simulator`);
    expect(doc.head.querySelectorAll('link[rel="canonical"]').length).toBe(1);
    // no description on the route: the previous one is left in place rather than blanked
    expect(description(doc)).toBe('calc goes brr');
  });

  it("writes each page's preview tags: its URL, title, description, and image", async () => {
    const router = TestBed.inject(Router);
    const doc = TestBed.inject(DOCUMENT);

    await router.navigateByUrl('/guides/odds');
    expect(tag(doc, 'og:url')).toBe(`${SITE_ORIGIN}/guides/odds`);
    expect(tag(doc, 'og:title')).toBe('Odds guide');
    expect(tag(doc, 'twitter:title')).toBe('Odds guide');
    expect(tag(doc, 'og:description')).toBe('the odds');
    expect(tag(doc, 'twitter:description')).toBe('the odds');
    expect(tag(doc, 'og:image')).toBe(`${SITE_ORIGIN}/og.png?want=crit_rate`);
    expect(tag(doc, 'twitter:image')).toBe(`${SITE_ORIGIN}/og.png?want=crit_rate`);
    expect(tag(doc, 'og:image:alt')).toBe('Odds card');

    // a page with no image of its own gets the site's card, not the last page's
    await router.navigateByUrl('/calculator?want=crit_rate');
    expect(tag(doc, 'og:url')).toBe(`${SITE_ORIGIN}/calculator`);
    expect(tag(doc, 'og:title')).toBe('Calc');
    expect(tag(doc, 'og:image')).toBe(`${SITE_ORIGIN}${DEFAULT_SHARE_IMAGE.path}`);
    expect(tag(doc, 'og:image:alt')).toBe(DEFAULT_SHARE_IMAGE.alt);
  });
});
