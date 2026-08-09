#!/bin/sh
set -eu

repository_root="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
required_node_version="$(tr -d '[:space:]' < "$repository_root/.nvmrc")"
required_pnpm_version="$(
  sed -n 's/^[[:space:]]*"packageManager": "pnpm@\([^"]*\)".*/\1/p' \
    "$repository_root/package.json"
)"
node_version="$(node --version 2>/dev/null | sed -n 's/^v//p')"
pnpm_executable="$(command -v pnpm 2>/dev/null || true)"

if [ -z "$required_node_version" ]; then
  echo "Codex worktree setup could not read the pinned Node.js version from .nvmrc." >&2
  exit 1
fi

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

if [ "$node_version" != "$required_node_version" ]; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"

  if [ -s "$NVM_DIR/nvm.sh" ]; then
    # Codex worktree setup starts outside the interactive shell that may have
    # selected the repository's required Node version.
    # shellcheck source=/dev/null
    set +u
    . "$NVM_DIR/nvm.sh"
    set -u
    if nvm use --silent "$required_node_version" >/dev/null; then
      node_version="$(node --version 2>/dev/null | sed -n 's/^v//p')"
    fi
  fi
fi

if [ "$node_version" != "$required_node_version" ]; then
  echo "Codex worktree setup requires Node.js v$required_node_version; found $(node --version 2>/dev/null || echo unavailable)." >&2
  echo "Install Node.js v$required_node_version or make it available through NVM before retrying the worktree." >&2
  exit 1
fi

if [ -z "$pnpm_executable" ]; then
  pnpm_executable="$(command -v pnpm 2>/dev/null || true)"
fi

if ! pnpm_matches_required_version "$pnpm_executable"; then
  echo "Codex worktree setup requires pnpm $required_pnpm_version; install or activate the pinned version before retrying the worktree." >&2
  exit 1
fi

now_ms() {
  now_seconds="$(date +%s)"
  printf '%s' "$((now_seconds * 1000))"
}

run_timed_step() {
  current_step="$1"
  shift
  current_step_started_ms="$(now_ms)"
  "$@"
  step_finished_ms="$(now_ms)"
  step_duration_ms="$((step_finished_ms - current_step_started_ms))"
  current_step=""
  current_step_started_ms=""
}

skills_lock_path="$repository_root/skills-lock.json"
skills_lock_snapshot=""

restore_skills_lock() {
  if [ -z "$skills_lock_snapshot" ]; then
    return
  fi

  if ! cmp -s "$skills_lock_snapshot" "$skills_lock_path"; then
    cp -p "$skills_lock_snapshot" "$skills_lock_path"
  fi
  rm -f "$skills_lock_snapshot"
  skills_lock_snapshot=""
}

install_skills_without_lock_drift() {
  skills_lock_snapshot="$(mktemp "${TMPDIR:-/tmp}/harness-skills-lock.XXXXXX")"
  cp -p "$skills_lock_path" "$skills_lock_snapshot"

  skills_install_exit_code=0
  "$pnpm_executable" skills:install || skills_install_exit_code="$?"
  restore_skills_lock
  return "$skills_install_exit_code"
}

checkout_effect_source() {
  effect_repo_dir=".repos/effect"

  if [ -e "$effect_repo_dir/.git" ] && git -C "$effect_repo_dir" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    return
  fi

  mkdir -p .repos

  # A previous direct clone can be interrupted after creating the target
  # directory. This setup owns the ignored reference checkout, so discard only
  # an invalid target before installing a complete clone atomically.
  if [ -e "$effect_repo_dir" ] || [ -L "$effect_repo_dir" ]; then
    rm -rf "$effect_repo_dir"
  fi

  effect_clone_dir="$(mktemp -d "${effect_repo_dir}.tmp.XXXXXX")"
  if ! git clone https://github.com/Effect-TS/effect-smol "$effect_clone_dir"; then
    rm -rf "$effect_clone_dir"
    return 1
  fi

  mv "$effect_clone_dir" "$effect_repo_dir"
}

record_setup_health() {
  setup_exit_code="$?"
  trap - 0

  if ! restore_skills_lock; then
    setup_exit_code="1"
    current_step="skills-lock-restore"
  fi
  setup_finished_ms="$(now_ms)"
  setup_total_ms="$((setup_finished_ms - setup_started_ms))"

  if [ "$setup_exit_code" -eq 0 ]; then
    setup_status="success"
    failed_phase=""
  else
    setup_status="failure"
    failed_phase="$current_step"
  fi

  node "$repository_root/scripts/repository-health.mjs" record-setup \
    --status "$setup_status" \
    --failed-phase "$failed_phase" \
    --total-ms "$setup_total_ms" \
    --install-ms "$install_ms" \
    --skills-install-ms "$skills_install_ms" \
    --effect-source-ms "$effect_source_ms" \
    --codex-setup-ms "$codex_setup_ms" \
    --env-bootstrap-ms "$env_bootstrap_ms" \
    --runtime-setup-ms "$runtime_setup_ms" \
    --build-ms "$build_ms" || true

  exit "$setup_exit_code"
}

setup_started_ms="$(now_ms)"
current_step=""
current_step_started_ms=""
install_ms=""
skills_install_ms=""
effect_source_ms=""
codex_setup_ms=""
env_bootstrap_ms=""
runtime_setup_ms=""
build_ms=""
trap record_setup_health 0

run_timed_step install "$pnpm_executable" install --frozen-lockfile
install_ms="$step_duration_ms"

run_timed_step skills-install install_skills_without_lock_drift
skills_install_ms="$step_duration_ms"

run_timed_step effect-source checkout_effect_source
effect_source_ms="$step_duration_ms"

run_timed_step codex-setup "$pnpm_executable" codex:setup
codex_setup_ms="$step_duration_ms"

run_timed_step env-bootstrap "$pnpm_executable" harness bootstrap-env
env_bootstrap_ms="$step_duration_ms"

run_timed_step runtime-setup "$pnpm_executable" runtime:setup
runtime_setup_ms="$step_duration_ms"

run_timed_step build "$pnpm_executable" build
build_ms="$step_duration_ms"
