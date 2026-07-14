// Manual deploy: tests → build → deploy the Worker. There is no CI; this is
// the whole pipeline. `npm run build` triggers `prebuild`, which stamps the
// build info (scripts/gen-build-info.mjs), so nothing here touches source.
//
// The Worker (worker/) serves the Angular build in dist/ as static assets and
// runs the OG-card endpoints — see worker/README.md.

import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: 'inherit' });

run('npm test -- --watch=false');
run('npm run build');
run('npm run deploy', join(root, 'worker'));
