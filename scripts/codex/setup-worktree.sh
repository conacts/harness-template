#!/bin/sh
set -eu

pnpm install --frozen-lockfile
pnpm skills:install
pnpm codex:setup

if [ ! -f .env.local ] && [ -f .env.example ]; then
  cp .env.example .env.local
fi

pnpm runtime:setup
pnpm build
