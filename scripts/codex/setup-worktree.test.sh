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
printf 'nvm pnpm shadow should not be invoked\n' >&2
exit 1
EOF

cat >"$fixture_dir/bin/pnpm" <<'EOF'
#!/bin/sh
printf '%s\n' "$*" >>"$SETUP_LOG"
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

(
  cd "$fixture_dir/worktree"
  env -i \
    HOME="$fixture_dir/home" \
    NVM_DIR="$fixture_dir/home/.nvm" \
    PATH="$fixture_dir/bin:/usr/bin:/bin" \
    SETUP_LOG="$fixture_dir/pnpm.log" \
    SETUP_NODE_24_BIN="$fixture_dir/node-24/bin" \
    sh "$repository_root/scripts/codex/setup-worktree.sh"
)

expected_commands='install --frozen-lockfile
skills:install
codex:setup
runtime:setup
build'
actual_commands="$(cat "$fixture_dir/pnpm.log")"

if [ "$actual_commands" != "$expected_commands" ]; then
  printf 'Unexpected setup commands:\n%s\n' "$actual_commands" >&2
  exit 1
fi

printf 'setup-worktree nvm environment regression passed\n'
