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

// Write the sitemap from the build's list of prerendered pages. Those are exactly the
// canonical pages (src/app/app.routes.server.ts): "/" is a 301 to /calculator, so it is
// not one of them. A new page, such as a guide, joins the sitemap with no edit here.
// Deploy date ≈ last modification is honest enough: content only changes when a deploy
// ships it.
const dist = join(root, 'dist', 'wuwa-echo-sim');
const { routes } = JSON.parse(readFileSync(join(dist, 'prerendered-routes.json'), 'utf8'));
const lastmod = new Date().toISOString().slice(0, 10);
const urls = Object.keys(routes)
  .sort()
  .map(
    (path) =>
      `  <url>\n    <loc>https://wuwaecho.com${path}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`,
  );
writeFileSync(
  join(dist, 'browser', 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`,
);

run('npm run deploy', join(root, 'worker'));
