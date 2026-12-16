---
name: release-ci
description: GitHub workflows, SHA pinning, Dependabot and auto-merge, beta releases, runners, and required checks before merge in this repo. Use for any .github/workflows change or release question.
---

# Release and CI in this repo

## Workflows at a glance

- `tests.yaml` (push/PR to main): checkout, uv, Ruff, Node card tests, pytest. The push gate.
- `pr-validation.yml` (PRs to main): Ruff, Ty, towncrier changelog check.
- `hassfest.yml`, `hacs.yml`: validators on push and PR.
- `release-beta.yml`: publishes a prerelease on pushes to main touching `custom_components/**`, `changelog.d/**`, `pyproject.toml`, `uv.lock`, or itself. No manual dispatch.
- `dependabot-auto-merge.yml`: approves and enables squash auto-merge for Dependabot patch/minor PRs only.

Required checks before any merge: Ruff, Ty, Changelog fragment, Tests, hassfest, HACS. The assisting agent merges after they pass, one task per PR.

## Pinning policy

- Every third-party action is pinned to a full commit SHA with the version as a trailing comment, for example `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`.
- Resolve a release tag to a commit with `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`.
- `astral-sh/setup-uv` stopped publishing floating major tags after v7. Always pin a release SHA for it. Dependabot's github-actions updater knows how to bump pinned SHAs and comments together.
- Floating refs like `@main`/`@master` are not acceptable, including for `hacs/action` (pin its latest release tag) and `home-assistant/actions/hassfest` (pin the master head commit).

## Runners

- `ubuntu-slim` for pure-Python and Node jobs (tests, ruff, ty, changelog).
- `ubuntu-latest` stays for Docker-based actions (HACS, hassfest) and for the beta release, which shells out to `gh` and `zip`.

## Beta versioning

- The beta tag rolls the patch of the latest stable tag and appends `-beta.<date>.<run number>`.
- With no stable tag in the repo, fall back to the `pyproject.toml` version. An empty base once produced `v.1-beta...` tags where `.9` sorted above `.11`; never reintroduce an empty-base path.
- The workflow rewrites the manifest version only in the build tree copy that goes into `huckleberry.zip`; `main` keeps its static manifest version.
- Stable releases are manual milestones. There is currently no stable release on this fork; installs track betas, and the README/docs should keep saying so where relevant.

## Dependabot and auto-merge guardrails

- Config: `.github/dependabot.yml`, weekly, github-actions and uv ecosystems, max 5 open PRs each.
- Auto-merge only for `version-update:semver-major`-excluded updates. Majors always wait for manual review.
- Auto-merge needs the repository setting "Allow auto-merge" enabled; the workflow cannot enable it.
- The auto-merge workflow runs on `ubuntu-latest` because it shells out to `gh`. Keep the actor condition on `dependabot[bot]` exact; never widen it to all PR authors.

## Before merging anything

Run the full local gate, then let CI confirm:

```sh
uv run ruff check .
uv run ty check
uv run pytest -q
uv run towncrier check --compare-with origin/main
npm run test:cards
```

Towncrier fragments: `breaking`, `feature`, `fix`, `misc` in `changelog.d/`. Use a `misc` fragment containing `# Skip changelog` for non-user-facing changes (CI, docs, chores).
