// Manual deploy: lint → tests → build → deploy the Worker. There is no CI; this is
// the whole pipeline. `npm run build` triggers `prebuild`, which stamps the
// build info (scripts/gen-build-info.mjs), so nothing here touches source.
//
// The Worker (worker/) serves the Angular build in dist/ as static assets and
// runs the OG-card endpoints — see worker/README.md.

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: 'inherit' });

run('npm run lint');
run('npm test -- --watch=false');
run('npm run build');

// Stamp <lastmod> into the built sitemap (the source copy stays date-free so
// builds don't dirty the tree). Deploy date ≈ last modification is honest
// enough: content only changes when a deploy ships it.
const sitemap = join(root, 'dist', 'wuwa-echo-sim', 'browser', 'sitemap.xml');
const lastmod = new Date().toISOString().slice(0, 10);
writeFileSync(
  sitemap,
  readFileSync(sitemap, 'utf8').replaceAll('</loc>', `</loc>\n    <lastmod>${lastmod}</lastmod>`),
);

run('npm run deploy', join(root, 'worker'));
