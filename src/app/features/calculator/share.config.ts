/**
 * Base URL of the deployed share worker (see worker/README.md), e.g.
 * `https://wuwa-echo-share.<your-subdomain>.workers.dev`.
 *
 * When set, "Copy link" copies a worker URL instead of this site's: pasted
 * into Twitter/Discord, that URL serves a per-goal preview card to crawlers
 * and 302-redirects humans straight back to the calculator. While null, the
 * button copies the plain site URL (no preview image, still restores state).
 */
export const SHARE_WORKER_URL: string | null =
  'https://wuwa-echo-share.example.workers.dev';
