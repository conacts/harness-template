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
if [ "${AMBIENT_NODE_MODE:-available}" = "unavailable" ]; then
  exit 127
fi
case "${1:-}" in
  */scripts/repository-health.mjs)
    shift
    printf '%s\n' "$*" >>"$HEALTH_RECORD_LOG"
    exit 0
    ;;
esac
printf '%s\n' "${AMBIENT_NODE_MAJOR:-26}"
EOF

cat >"$fixture_dir/node-24/bin/node" <<'EOF'
#!/bin/sh
case "${1:-}" in
  */scripts/repository-health.mjs)
    shift
    printf '%s\n' "$*" >>"$HEALTH_RECORD_LOG"
    exit 0
    ;;
esac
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

cat >"$fixture_dir/bin/git" <<'EOF'
#!/bin/sh
case "${1:-}" in
  clone)
    printf '%s\n' "$*" >>"$GIT_LOG"
    mkdir -p "$3/.git"
    ;;
  -C)
    if [ "${3:-}" = "rev-parse" ] && [ "${4:-}" = "--is-inside-work-tree" ] && [ -d "$2/.git" ]; then
      printf 'true\n'
      exit 0
    fi
    exit 1
    ;;
  *)
    printf 'unexpected git command: %s\n' "$*" >&2
    exit 1
    ;;
esac
EOF

cat >"$fixture_dir/home/.nvm/nvm.sh" <<'EOF'
: "${CODEX_NVM_NOUNSET_PROBE}"
if [ -n "${NVM_SOURCE_LOG:-}" ]; then
  printf 'sourced\n' >>"$NVM_SOURCE_LOG"
fi
nvm() {
  if [ "${NVM_NODE_MODE:-available}" = "unavailable" ]; then
    return 1
  fi
  export PATH="$SETUP_NODE_24_BIN:$PATH"
}
EOF

chmod +x \
  "$fixture_dir/bin/git" \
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
  ambient_node_major="$2"
  ambient_pnpm_mode="$3"
  nvm_pnpm_mode="$4"
  expected_nvm_source="$5"
  setup_script="${6:-$repository_root/.codex/setup-worktree.sh}"
  case_worktree="$fixture_dir/worktree-$case_name"
  case_log="$fixture_dir/pnpm-$case_name.log"
  git_log="$fixture_dir/git-$case_name.log"
  health_record_log="$fixture_dir/health-$case_name.log"
  nvm_source_log="$fixture_dir/nvm-$case_name.log"
  mkdir -p "$case_worktree"

  (
    cd "$case_worktree"
    env -i \
      AMBIENT_NODE_MAJOR="$ambient_node_major" \
      AMBIENT_PNPM_MODE="$ambient_pnpm_mode" \
      HOME="$fixture_dir/home" \
      GIT_LOG="$git_log" \
      HEALTH_RECORD_LOG="$health_record_log" \
      NVM_DIR="$fixture_dir/home/.nvm" \
      NVM_PNPM_MODE="$nvm_pnpm_mode" \
      NVM_SOURCE_LOG="$nvm_source_log" \
      PATH="$fixture_dir/bin:/usr/bin:/bin" \
      SETUP_LOG="$case_log" \
      SETUP_NODE_24_BIN="$fixture_dir/node-24/bin" \
      sh "$setup_script"
  )

  actual_commands="$(cat "$case_log")"
  if [ "$actual_commands" != "$expected_commands" ]; then
    printf 'Unexpected setup commands for %s:\n%s\n' "$case_name" "$actual_commands" >&2
    exit 1
  fi

  actual_nvm_source="$(test -f "$nvm_source_log" && cat "$nvm_source_log" || true)"
  if [ "$actual_nvm_source" != "$expected_nvm_source" ]; then
    printf 'Unexpected NVM source state for %s: %s\n' "$case_name" "$actual_nvm_source" >&2
    exit 1
  fi

  if ! grep -q '^record-setup --status success ' "$health_record_log"; then
    printf 'Expected a successful setup health record for %s\n' "$case_name" >&2
    exit 1
  fi

  expected_git_command_prefix='clone https://github.com/Effect-TS/effect-smol .repos/effect.tmp.'
  actual_git_command="$(cat "$git_log")"
  case "$actual_git_command" in
    "$expected_git_command_prefix"*) ;;
    *)
      printf 'Unexpected Effect checkout command for %s: %s\n' "$case_name" "$actual_git_command" >&2
      exit 1
      ;;
  esac

  if [ ! -d "$case_worktree/.repos/effect/.git" ]; then
    printf 'Expected a complete Effect checkout for %s\n' "$case_name" >&2
    exit 1
  fi

  (
    cd "$case_worktree"
    env -i \
      AMBIENT_NODE_MAJOR="$ambient_node_major" \
      AMBIENT_PNPM_MODE="$ambient_pnpm_mode" \
      HOME="$fixture_dir/home" \
      GIT_LOG="$git_log" \
      HEALTH_RECORD_LOG="$health_record_log" \
      NVM_DIR="$fixture_dir/home/.nvm" \
      NVM_PNPM_MODE="$nvm_pnpm_mode" \
      NVM_SOURCE_LOG="$nvm_source_log" \
      PATH="$fixture_dir/bin:/usr/bin:/bin" \
      SETUP_LOG="$case_log" \
      SETUP_NODE_24_BIN="$fixture_dir/node-24/bin" \
      sh "$setup_script"
  )

  if [ "$(wc -l <"$git_log" | tr -d ' ')" != "1" ]; then
    printf 'Expected the Effect checkout to be idempotent for %s\n' "$case_name" >&2
    exit 1
  fi
}

run_partial_effect_checkout_case() {
  case_worktree="$fixture_dir/worktree-partial-effect"
  case_log="$fixture_dir/pnpm-partial-effect.log"
  git_log="$fixture_dir/git-partial-effect.log"
  health_record_log="$fixture_dir/health-partial-effect.log"
  mkdir -p "$case_worktree/.repos/effect"
  : >"$case_worktree/.repos/effect/partial-clone"

  (
    cd "$case_worktree"
    env -i \
      AMBIENT_NODE_MAJOR="24" \
      AMBIENT_PNPM_MODE="working" \
      GIT_LOG="$git_log" \
      HEALTH_RECORD_LOG="$health_record_log" \
      HOME="$fixture_dir/home" \
      NVM_DIR="$fixture_dir/home/.nvm" \
      PATH="$fixture_dir/bin:/usr/bin:/bin" \
      SETUP_LOG="$case_log" \
      SETUP_NODE_24_BIN="$fixture_dir/node-24/bin" \
      sh "$repository_root/.codex/setup-worktree.sh"
  )

  if [ ! -d "$case_worktree/.repos/effect/.git" ]; then
    printf 'Expected setup to replace a partial Effect checkout\n' >&2
    exit 1
  fi

  if [ -e "$case_worktree/.repos/effect/partial-clone" ]; then
    printf 'Expected setup to discard the partial Effect checkout\n' >&2
    exit 1
  fi

  if [ "$(wc -l <"$git_log" | tr -d ' ')" != "1" ]; then
    printf 'Expected one Effect checkout attempt for a partial directory\n' >&2
    exit 1
  fi
}

run_node_unavailable_case() {
  case_worktree="$fixture_dir/worktree-node-unavailable"
  case_log="$fixture_dir/pnpm-node-unavailable.log"
  case_output="$fixture_dir/node-unavailable.output"
  mkdir -p "$case_worktree"

  if (
    cd "$case_worktree"
    env -i \
      AMBIENT_NODE_MODE="unavailable" \
      AMBIENT_PNPM_MODE="working" \
      HOME="$fixture_dir/home" \
      NVM_DIR="$fixture_dir/home/.nvm" \
      NVM_NODE_MODE="unavailable" \
      PATH="$fixture_dir/bin:/usr/bin:/bin" \
      SETUP_LOG="$case_log" \
      SETUP_NODE_24_BIN="$fixture_dir/node-24/bin" \
      sh "$repository_root/.codex/setup-worktree.sh"
  ) >"$case_output" 2>&1; then
    printf 'Expected setup to fail when Node.js 24 is unavailable\n' >&2
    exit 1
  fi

  if ! grep -q 'requires Node.js 24.x' "$case_output"; then
    printf 'Expected the unavailable Node.js diagnostic\n' >&2
    exit 1
  fi

  if [ -s "$case_log" ]; then
    printf 'Setup mutated pnpm state before rejecting unavailable Node.js 24\n' >&2
    exit 1
  fi
}

run_setup_case "direct-node24" "24" "working" "broken" ""
run_setup_case "ambient-pnpm" "26" "working" "broken" "sourced"
run_setup_case "nvm-pnpm" "26" "broken" "working" "sourced"
run_setup_case "wrong-version-pnpm" "26" "wrong-version" "working" "sourced"
run_setup_case "legacy-entrypoint" "24" "working" "broken" "" \
  "$repository_root/scripts/codex/setup-worktree.sh"
run_partial_effect_checkout_case
run_node_unavailable_case

printf 'setup-worktree Node and pnpm selection regressions passed\n'
