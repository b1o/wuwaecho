/**
 * Build stamp shown on the About page.
 *
 * The real values live in `build-info.generated.ts`, a gitignored build
 * artifact written by scripts/gen-build-info.mjs (on `postinstall` and every
 * `prebuild`). This committed wrapper owns the type and re-exports it so the
 * import path stays stable; values are empty only if generation was skipped.
 */
import { GENERATED_BUILD_INFO } from './build-info.generated';

export interface BuildInfo {
  /** ISO timestamp of the build; empty if the stamp step didn't run. */
  readonly builtAt: string;
  /** Short commit SHA the build was cut from; empty if unavailable. */
  readonly commit: string;
  /** package.json version at build time. */
  readonly version: string;
  /** Commit count on the branch — a monotonic build number; 0 if unavailable. */
  readonly buildNumber: number;
}

export const BUILD_INFO: BuildInfo = GENERATED_BUILD_INFO;
