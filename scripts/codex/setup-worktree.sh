#!/bin/sh
set -eu

# Codex can load this setup command from the source checkout before creating a
# worktree at a newer revision. Keep the previous entrypoint so that transition
# can still delegate to the tracked setup script at its current location.
repository_root="$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)"
exec "$repository_root/.codex/setup-worktree.sh" "$@"
