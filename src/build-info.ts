/**
 * Build stamp shown on the About page.
 *
 * This checked-in version is the local-dev placeholder. The deploy workflow
 * (.github/workflows/deploy.yml, "Stamp build info" step) overwrites it just
 * before `ng build`, so the published site carries the real date and commit.
 */
export interface BuildInfo {
  /** ISO timestamp of the deploy build; empty locally. */
  readonly builtAt: string;
  /** Short commit SHA the build was cut from; empty locally. */
  readonly commit: string;
}

export const BUILD_INFO: BuildInfo = {
  builtAt: '',
  commit: '',
};
