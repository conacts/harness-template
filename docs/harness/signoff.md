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

Every attempt also appends one secret-free local timing record to
`.harness/logs/signoff-timing.jsonl`. The record contains only its schema and
kind, timestamp, commit identity, overall status and duration, and named phase
statuses and durations for preflight, checks, repository readback, publication,
and status readback. It contains no commands, output, environment values,
credentials, branch names, or repository URLs. `pnpm repo:health` reads the
latest valid record and reports its age and phase breakdown without rerunning
the gate. These ignored local measurements are diagnostics, not merge evidence;
the exact-head GitHub status remains authoritative.

The generator process proof writes a separate
`.harness/logs/generator-proof-timing.jsonl` record during `ci:pr`. It records
only the commit, Turbo task hash, duration, and whether the proof executed or
was restored from cache. `pnpm repo:health` displays this outcome alongside the
signoff phase timing without expanding the signoff timing schema.

The `ci:pr` gate includes `pnpm lint:all` and workspace typechecking, so
exact-head signoff always runs the fast standard Oxlint pass, the slower
type-aware project-graph pass, and TypeScript diagnostics for source and test
files. Their warning caps are regression ratchets: existing cleanup can land
incrementally, but a larger warning baseline cannot receive successful
signoff. Test-source typechecking also validates compile-time assertions such
as `@ts-expect-error`; a runtime-only Vitest pass is not equivalent evidence.

Focused tests are rejected independently of the machine environment. Shared
Vitest profiles pin `allowOnly: false`, and lint rejects `.only` test and suite
modifiers before the test runner starts. Do not make either guard conditional
on an ambient `CI` variable.

### Detached Worktrees

Exact-head signoff requires a named branch whose configured push target resolves
to the pushed commit. A detached responder may commit and fast-forward-push a
bounded fix to an existing PR head branch, but it cannot sign that commit while
detached.

Prefer resuming the clean worktree that already owns the PR branch. Fetch and
fast-forward that worktree to the verified remote head, then run
`pnpm signoff:ci` there. If the current worktree must take ownership, first
prove the other worktree is clean and idle, release the branch there, attach
the current worktree to the PR head branch, and verify `HEAD` and `@{push}`
resolve to the same SHA before signoff. Do not mutate a dirty or active sibling
worktree. When neither path is safe, report a pushed partial rather than
claiming readiness. The full resume and publication procedure lives in
[`durable-handoffs.md`](../automation/durable-handoffs.md).

Run targeted checks before signoff when the change owns broader risk. Signoff
records the canonical `ci:pr` result, while the PR and Linear issue record
additional DB, journey, provider, browser, deployment, or security proof.

## Repository Enforcement

A successful status is evidence. It becomes a merge requirement only when the
GitHub repository has a branch ruleset or branch-protection rule that requires
`signoff/ci` on the default branch.

The source repository, `conacts/harness-template`, enforces that requirement
with one repository ruleset named `Require signoff/ci on main`. The ruleset:

- targets `~DEFAULT_BRANCH` and is active;
- contains only the `required_status_checks` rule for `signoff/ci`;
- has no bypass actors; and
- does not require the branch to be current with the base branch before the
  exact-head status can satisfy the rule.

Keep this rule separate from review, admin, restriction, and merge policy so a
status-check change cannot replace those settings. Inventory both repository
rulesets and effective default-branch rules before changing it:

```bash
gh api repos/conacts/harness-template/rulesets
gh api repos/conacts/harness-template/rules/branches/main
gh api repos/conacts/harness-template
```

Verify the active rule by reading the effective branch rules and the exact
commit status. An unsigned head must have no successful `signoff/ci` status; a
signed head must report that context as `success`; a later commit must start
unsigned again.

For a pull request, record the head SHA, merge state, and status contexts in one
machine-readable readback:

```bash
gh pr view <pr-number> --repo conacts/harness-template \
  --json headRefOid,mergeStateStatus,statusCheckRollup
```

Treat the exact-head `signoff/ci` context as the signoff evidence. The aggregate
merge state may also reflect independent review, deployment, or conflict
requirements.

Rollback is removal of this dedicated ruleset, not replacement of the complete
branch-protection document. Resolve the current ruleset ID by its exact name,
capture a restore-ready create payload, validate that payload, and delete only
that ID:

```bash
SIGNOFF_RULESET_ID="$(gh api repos/conacts/harness-template/rulesets \
  --jq '[.[] | select(.name == "Require signoff/ci on main") | .id]
    | if length == 1 then .[0]
      else error("expected exactly one signoff ruleset")
      end')"
SIGNOFF_RULESET_BACKUP="$(mktemp)"
gh api "repos/conacts/harness-template/rulesets/${SIGNOFF_RULESET_ID}" \
  --jq '{name, target, enforcement, bypass_actors, conditions, rules}' \
  > "${SIGNOFF_RULESET_BACKUP}"
jq -e '
  .name == "Require signoff/ci on main" and
  .target == "branch" and
  .enforcement == "active" and
  .bypass_actors == [] and
  .conditions.ref_name.include == ["~DEFAULT_BRANCH"] and
  .conditions.ref_name.exclude == [] and
  (.rules | length == 1) and
  .rules[0].type == "required_status_checks" and
  .rules[0].parameters.strict_required_status_checks_policy == false and
  .rules[0].parameters.required_status_checks == [{"context": "signoff/ci"}]
' "${SIGNOFF_RULESET_BACKUP}" &&
  gh api --method DELETE \
    "repos/conacts/harness-template/rulesets/${SIGNOFF_RULESET_ID}"
```

After rollback, read the rulesets and effective branch rules again. A zero
count confirms that the dedicated rule is absent; stop here when rollback
validation succeeds:

```bash
test "$(gh api repos/conacts/harness-template/rulesets \
  --jq '[.[] | select(.name == "Require signoff/ci on main")] | length')" -eq 0
```

If a later validation fails and you intentionally reverse the rollback, run
this separate recovery block. It first proves the dedicated rule is still
absent, then recreates only that rule from the validated backup:

```bash
test "$(gh api repos/conacts/harness-template/rulesets \
  --jq '[.[] | select(.name == "Require signoff/ci on main")] | length')" -eq 0
gh api --method POST repos/conacts/harness-template/rulesets \
  --input "${SIGNOFF_RULESET_BACKUP}"
```

The backup intentionally contains only the fields accepted when creating the
one dedicated ruleset. Keep it until rollback validation or recreation is
complete. Do not call `gh signoff install` or mutate unrelated rulesets.

Configure that rule through the repository's normal administration path while
preserving existing review, admin, restriction, and required-check settings.
Some private-repository plans do not support the required rule. In that case,
the status remains advisory until the hosting plan or repository visibility
changes; do not weaken other protections to simulate enforcement.

The manual cloud parity workflow runs the same `pnpm ci:pr` command. It is a
diagnostic for another operating system or machine, not a second policy source
and not the normal pull-request gate.

The Lefthook pre-push hook prints the latest local `pnpm repo:health` summary.
That summary is advisory and reads gitignored timing logs; it does not run
checks, benchmark the repository, publish evidence, or replace the explicit
`pnpm signoff:ci` handoff after a push.

## Failure Handoff

All harness signoff commands finish with a secret-free JSON report. Expected
failures return exit code `1` with a stable failure code such as
`dirty-worktree`, `head-not-pushed`, `checks-failed`, or
`signoff-not-successful`.

Do not post a successful handoff when signoff fails. Record the failure code,
run the indicated repair, and repeat the command against the new exact SHA.
