#!/bin/sh
set -eu

repository_root="$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)"
fixture_dir="$(mktemp -d)"
trap 'rm -rf "$fixture_dir"' EXIT HUP INT TERM

mkdir -p \
  "$fixture_dir/bin" \
  "$fixture_dir/home/.nvm" \
  "$fixture_dir/node-24/bin" \
  "$fixture_dir/worktree"

cat >"$fixture_dir/bin/node" <<'EOF'
#!/bin/sh
printf '26\n'
EOF

cat >"$fixture_dir/node-24/bin/node" <<'EOF'
#!/bin/sh
printf '24\n'
EOF

cat >"$fixture_dir/node-24/bin/pnpm" <<'EOF'
#!/bin/sh
if [ "${NVM_PNPM_MODE:-broken}" = "working" ]; then
  if [ "${1:-}" = "--version" ]; then
    printf '10.33.4\n'
    exit 0
  fi
  printf '%s\n' "$*" >>"$SETUP_LOG"
  exit 0
fi
printf 'nvm pnpm shadow should not be invoked\n' >&2
exit 1
EOF

cat >"$fixture_dir/bin/pnpm" <<'EOF'
#!/bin/sh
if [ "${1:-}" = "--version" ] && [ "${AMBIENT_PNPM_MODE:-working}" = "wrong-version" ]; then
  printf '8.15.9\n'
  exit 0
fi
if [ "${AMBIENT_PNPM_MODE:-working}" = "working" ]; then
  if [ "${1:-}" = "--version" ]; then
    printf '10.33.4\n'
    exit 0
  fi
  printf '%s\n' "$*" >>"$SETUP_LOG"
  exit 0
fi
printf 'ambient pnpm is unusable\n' >&2
exit 1
EOF

cat >"$fixture_dir/home/.nvm/nvm.sh" <<'EOF'
: "${CODEX_NVM_NOUNSET_PROBE}"
nvm() {
  export PATH="$SETUP_NODE_24_BIN:$PATH"
}
EOF

chmod +x \
  "$fixture_dir/bin/node" \
  "$fixture_dir/bin/pnpm" \
  "$fixture_dir/node-24/bin/node" \
  "$fixture_dir/node-24/bin/pnpm"

expected_commands='install --frozen-lockfile
skills:install
codex:setup
runtime:setup
build'

run_setup_case() {
  case_name="$1"
  ambient_pnpm_mode="$2"
  nvm_pnpm_mode="$3"
  case_worktree="$fixture_dir/worktree-$case_name"
  case_log="$fixture_dir/pnpm-$case_name.log"
  mkdir -p "$case_worktree"

  (
    cd "$case_worktree"
    env -i \
      AMBIENT_PNPM_MODE="$ambient_pnpm_mode" \
      HOME="$fixture_dir/home" \
      NVM_DIR="$fixture_dir/home/.nvm" \
      NVM_PNPM_MODE="$nvm_pnpm_mode" \
      PATH="$fixture_dir/bin:/usr/bin:/bin" \
      SETUP_LOG="$case_log" \
      SETUP_NODE_24_BIN="$fixture_dir/node-24/bin" \
      sh "$repository_root/scripts/codex/setup-worktree.sh"
  )

  actual_commands="$(cat "$case_log")"
  if [ "$actual_commands" != "$expected_commands" ]; then
    printf 'Unexpected setup commands for %s:\n%s\n' "$case_name" "$actual_commands" >&2
    exit 1
  fi
}

run_setup_case "ambient-pnpm" "working" "broken"
run_setup_case "nvm-pnpm" "broken" "working"
run_setup_case "wrong-version-pnpm" "wrong-version" "working"

printf 'setup-worktree pnpm selection regressions passed\n'
