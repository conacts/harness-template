#!/bin/sh
set -eu

required_node_major=24
repository_root="$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)"
required_pnpm_version="$(
  sed -n 's/^[[:space:]]*"packageManager": "pnpm@\([^"]*\)".*/\1/p' \
    "$repository_root/package.json"
)"
node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"
pnpm_executable="$(command -v pnpm 2>/dev/null || true)"

if [ -z "$required_pnpm_version" ]; then
  echo "Codex worktree setup could not read the pinned pnpm version from package.json." >&2
  exit 1
fi

pnpm_matches_required_version() {
  [ -n "$1" ] &&
    [ -x "$1" ] &&
    [ "$("$1" --version 2>/dev/null || true)" = "$required_pnpm_version" ]
}

if ! pnpm_matches_required_version "$pnpm_executable"; then
  pnpm_executable=""
fi

if [ "$node_major" != "$required_node_major" ]; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"

  if [ -s "$NVM_DIR/nvm.sh" ]; then
    # Codex worktree setup starts outside the interactive shell that may have
    # selected the repository's required Node version.
    # shellcheck source=/dev/null
    set +u
    . "$NVM_DIR/nvm.sh"
    set -u
    if nvm use --silent "$required_node_major" >/dev/null; then
      node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"
    fi
  fi
fi

if [ "$node_major" != "$required_node_major" ]; then
  echo "Codex worktree setup requires Node.js 24.x; found $(node --version 2>/dev/null || echo unavailable)." >&2
  echo "Install Node.js 24.x or make it available through NVM before retrying the worktree." >&2
  exit 1
fi

if [ -z "$pnpm_executable" ]; then
  pnpm_executable="$(command -v pnpm 2>/dev/null || true)"
fi

if ! pnpm_matches_required_version "$pnpm_executable"; then
  echo "Codex worktree setup requires pnpm $required_pnpm_version; install or activate the pinned version before retrying the worktree." >&2
  exit 1
fi

"$pnpm_executable" install --frozen-lockfile
"$pnpm_executable" skills:install
"$pnpm_executable" codex:setup

if [ ! -f .env.local ] && [ -f .env.example ]; then
  cp .env.example .env.local
fi

"$pnpm_executable" runtime:setup
"$pnpm_executable" build
