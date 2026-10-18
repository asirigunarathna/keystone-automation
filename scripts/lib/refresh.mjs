/**
 * Client demo refresh per release (#663): the archive rules, kept pure so they are tested directly.
 * The demo repository's branching (docs/demo-releases.md):
 *   main                 the demo of the current Keystone release; changed by pull request only
 *   install/v<x.y.z>     the fresh install of a release, the whole tree replaced; merged into main
 *   feat/<card>-<slug>   work during the release (tests built through the AI-DLC, fixes)
 *   v<x.y.z>             tag: the install merged, the start of the release's demo
 *   archive/v<x.y.z>/<b> tag: each branch's final state when the next release replaces it (main as
 *                        archive/v<x.y.z>/main); every branch but main is then deleted
 */
const SEMVER = /^v(\d+)\.(\d+)\.(\d+)$/;

/** The newest release tag (v<x.y.z>), or null before the first release. */
export function previousRelease(tags) {
  const versions = tags
    .map((t) => t.match(SEMVER))
    .filter(Boolean)
    .map((m) => m.slice(1).map(Number));
  if (!versions.length) return null;
  versions.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
  return versions[0].join('.');
}

/**
 * The archive tag for every branch, main included: archive/v<prev>/<branch with slashes as dashes>.
 * One level for all of them, because a git ref cannot be both a name and a folder (archive/v1 and
 * archive/v1/feat-x cannot coexist). Before the first release the label is initial-<date>, so a
 * repository with history is never replaced unarchived. Only the default branch is kept.
 */
export function archiveTags(
  prev,
  branches,
  defaultBranch = 'main',
  today = new Date().toISOString().slice(0, 10),
) {
  const label = prev ? `v${prev}` : `initial-${today}`;
  return branches.map((b) => ({
    branch: b,
    tag: `archive/${label}/${b.replace(/\//g, '-')}`,
    remove: b !== defaultBranch,
  }));
}

/** The install branch and the release tag for a version. */
export const installBranch = (version) => `install/v${version}`;
export const releaseTag = (version) => `v${version}`;
