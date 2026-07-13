# Local CI Signoff

This repository uses local verification plus a commit status as its pull-request
handoff model. The goal is one check definition, one safety boundary, and one
piece of evidence tied to the exact pushed commit.

## Sources Of Truth

Keep the contract in these executable owners:

| Concern | Owner |
| --- | --- |
| Fast pull-request checks | The root `ci:pr` script in `package.json`. |
| Signoff preflight, pinned extension, and publication order | `packages/harness/src/signoff.ts`. |
| Exact commit evidence | The GitHub commit status named `signoff/ci`. |
| Optional cloud parity | The manually triggered `.github/workflows/ci.yml`. |
| Targeted DB, e2e, provider, or browser proof | The Linear issue and pull-request verification record. |

Docs should link to these owners instead of copying the command internals or
maintaining counts by hand.

## Setup

Install the reviewed `basecamp/gh-signoff` revision explicitly:

```bash
pnpm signoff:setup
pnpm signoff:setup --check
```

Setup pins commit
`e8bec4839cf7e01727fd5d53fd66d6f401f4105e`, which reports gh-signoff version
`0.2.1`. The extension is not installed from `pnpm install`, `prepare`, or a git
hook because it changes machine-global GitHub CLI state.

Inspection treats `gh extension list` metadata as the trust boundary. The
harness verifies the repository and pinned revision there before it invokes any
`gh signoff` subcommand, so a command from another repository or an unreviewed
revision is reported without executing that extension.

When the same `basecamp/gh-signoff` extension is installed at another revision,
setup removes it and performs a fresh pinned install because GitHub CLI upgrade
paths may ignore `--pin`. Setup refuses to replace a `gh signoff` command owned
by any other repository.

The harness never invokes `gh signoff install` or `gh signoff uninstall`. Those
commands mutate branch protection and can replace unrelated repository policy.

## Pull-Request Handoff

The branch must be committed and pushed before local CI can sign it:

```bash
git push --set-upstream origin HEAD
pnpm signoff:ci
pnpm signoff:status
```

`pnpm signoff:ci` performs this sequence:

1. verify the reviewed extension revision and GitHub CLI authentication;
2. refuse a detached HEAD, the repository default branch, a dirty worktree, a
   missing push branch, or a pushed SHA different from `HEAD`;
3. run the root `pnpm ci:pr` command;
4. verify the branch, worktree, `HEAD`, and pushed SHA did not change during the
   checks;
5. publish `signoff/ci` through `gh signoff ci`;
6. read the GitHub status back and require `success` for the checked SHA.

There is no force or skip-check path. A later commit does not inherit the prior
status; push it and run `pnpm signoff:ci` again.

Run targeted checks before signoff when the change owns broader risk. Signoff
records the canonical `ci:pr` result, while the PR and Linear issue record
additional DB, journey, provider, browser, deployment, or security proof.

## Repository Enforcement

A successful status is evidence. It becomes a merge requirement only when the
GitHub repository has a branch ruleset or branch-protection rule that requires
`signoff/ci` on the default branch.

Configure that rule through the repository's normal administration path while
preserving existing review, admin, restriction, and required-check settings.
Some private-repository plans do not support the required rule. In that case,
the status remains advisory until the hosting plan or repository visibility
changes; do not weaken other protections to simulate enforcement.

The manual cloud parity workflow runs the same `pnpm ci:pr` command. It is a
diagnostic for another operating system or machine, not a second policy source
and not the normal pull-request gate.

## Failure Handoff

All harness signoff commands finish with a secret-free JSON report. Expected
failures return exit code `1` with a stable failure code such as
`dirty-worktree`, `head-not-pushed`, `checks-failed`, or
`signoff-not-successful`.

Do not post a successful handoff when signoff fails. Record the failure code,
run the indicated repair, and repeat the command against the new exact SHA.
