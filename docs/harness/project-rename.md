# Project Rename

Use the harness rename command instead of a repository-wide search and replace:

```bash
pnpm rename "Acme Platform" --dry-run
pnpm rename "Acme Platform"
pnpm rename "Acme Platform" --check
```

The root command delegates to `pnpm harness rename` so the lower-level harness
surface remains available to scripts and integrations.

The input is normalized to a lowercase hyphenated slug. `Acme Platform`, for
example, becomes slug `acme-platform`, display name `Acme Platform`, and snake
name `acme_platform`. Names must contain a letter or number and normalize to at
most 48 characters.

## Modes

| Mode | Writes | Exit behavior |
| --- | --- | --- |
| `--dry-run` | No | Succeeds when the plan has no unresolved paths. |
| default | Yes | Writes the complete plan only when no unresolved paths exist. |
| `--check` | No | Emits `ok: false` and fails while changes remain or when paths are unresolved. |

`--check` and `--dry-run` are mutually exclusive. Repeating the default command
with the same normalized project name produces an empty `changed` list.
Targets may extend the current identity, such as `harness-template-next`. The
planner preserves target forms that already exist and tracks intentional output
ranges from each identity replacement, so those overlaps do not hide old
identity occurrences that remain elsewhere in the resulting text.

## JSON Contract

The command prints one JSON object containing:

- `from` and `to`: normalized slug, display, and snake identities;
- `mode`: `write`, `dry-run`, or `check`;
- `changed`: tracked files and replacement counts;
- `skipped`: tracked paths intentionally preserved, currently historical
  `conacts/harness-template` repository references, symbolic links, malformed
  UTF-8 files, and any non-text match;
- `unresolved`: old identity tokens or missing core identity targets that stop
  a write;
- `ignored`: runtime and secret patterns that are outside the command boundary;
- `ok`: whether the plan is complete and safe to apply.

The operator can parse stdout directly with `pnpm --silent rename ...`.
No secret values or ignored-file contents are included.

## Rename Boundary

The command derives its file set from `git ls-files`. It uses `lstat` before
reading and again before writing, never follows tracked symbolic links, and
skips files that are not valid UTF-8 instead of decoding them lossily. It
updates project identity in the root package, harness config, logger defaults,
Vercel fallback names, Codex display metadata, product display defaults, tests,
generated OpenAPI metadata, registry metadata, and tracked documentation examples.

It intentionally does not:

- rename the `@repo/*` workspace scope;
- rename the checkout directory or Git remote;
- rename external Vercel projects or other provider resources;
- read or write `.env.local`, `.harness/`, `.codex/.env.local`, `.repos/`, or
  other ignored runtime state;
- change preserved historical `conacts/harness-template` issue and registry
  addresses.

After writing, review the diff and run:

```bash
pnpm runtime:setup
pnpm workspace:check
pnpm typecheck
pnpm build
pnpm rename "Acme Platform" --check
```

The disposable `pnpm rename:check` fixture performs this sequence with a test
identity, exercises the root alias and check-mode JSON/exit contract, accepts a
zero-result Git scan, keeps its Turbo cache inside the disposable checkout, and
verifies ignored runtime state remains unchanged.

## Disposable Dependency Closure

The disposable fixture never copies `node_modules` or ignored runtime state
from the source checkout. It first installs the frozen lockfile with pnpm's
strict offline mode. A complete store therefore keeps the proof network-free.

When that attempt fails specifically because pnpm reports
`ERR_PNPM_NO_OFFLINE_TARBALL`, the check records the closure gap, performs one
explicit `pnpm fetch` inside the disposable fixture, and retries the strict
offline install once. That bounded preparation may read missing packages from
the configured registry; it does not reuse parent-checkout modules or production
credentials. Other install failures are not retried or misclassified as rename
failures.

The final JSON reports `dependencyPreparation` as `offline-store` or
`registry-repair`. Failure messages name either dependency preparation or the
later rename-contract operation, so agents can repair the correct boundary.
