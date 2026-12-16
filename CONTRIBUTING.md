# Contributing

Use Node.js 24+ and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm pack
```

`pnpm pack` builds the CLI. To try the package outside the checkout, run
`npx --yes --package=/absolute/path/to/package.tgz token-track --version`.
Pin direct dependencies exactly.

- **Collection:** `src/collect.ts` normalizes local records. Keep cache and
  deduplication rules there. `src/usage.ts` groups counts by local date, model and tool.
- **Display:** `src/dashboard.ts` lays out the terminal. Check UI changes in a
  narrow pane and a wide terminal. `src/cli.ts` handles keys and JSON output.
- **Tests:** use synthetic records only. Never post logs, prompts, account
  details, credentials or private screenshots. Test new formats for double counting.

## Commits and releases

Use [Conventional Commits](https://www.conventionalcommits.org/) for commits
and PR titles. PRs squash into `main` using the title. Examples:

- `fix(codex): count cached input once` → patch
- `feat: add a harness` → minor
- `feat(json)!: rename a public field` → major; explain the migration in the PR

`docs`, `refactor`, `test`, `build`, `ci`, `style` and `chore` alone do not
normally trigger a release. CI checks the title, tests on Node 24 and 26,
and runs the packed CLI against temporary sessions.

After CI passes on main, Release Please proposes a version and changelog
when needed. Review and squash-merge the release PR to publish. If GitHub
doesn't start CI for a bot PR, run **CI → Run workflow** on the PR branch.
The release workflow builds native binaries with Bun, tests them and
uploads archives, the npm tarball and checksums to GitHub Releases.

Maintainers: for the first release or recovery, run `gh workflow run release.yml
--ref vX.Y.Z` on a tested tag matching `package.json`. Existing assets are not
overwritten. npm automation is opt-in: publish the first package manually,
configure npm trusted publishing for this repository and `release.yml`, then
set the repository variable `NPM_PUBLISH=true`. Do not add an npm token.
