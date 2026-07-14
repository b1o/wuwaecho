import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SITE_ORIGIN, canonicalUrlFor, provideRouteSeo } from './seo';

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

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'calculator', children: [], data: { description: 'calc goes brr' } },
          { path: 'simulator', children: [] },
        ]),
        provideRouteSeo(),
      ],
    });
  });

  afterEach(() => {
    const head = TestBed.inject(DOCUMENT).head;
    head.querySelector('link[rel="canonical"]')?.remove();
    head.querySelector('meta[name="description"]')?.remove();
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
});
