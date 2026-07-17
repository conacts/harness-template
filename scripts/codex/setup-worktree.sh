#!/bin/sh
set -eu

required_node_major=24
node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"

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

pnpm install --frozen-lockfile
pnpm skills:install
pnpm codex:setup

if [ ! -f .env.local ] && [ -f .env.example ]; then
  cp .env.example .env.local
fi

pnpm runtime:setup
pnpm build
