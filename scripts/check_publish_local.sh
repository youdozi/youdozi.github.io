#!/usr/bin/env bash
set -euo pipefail

if [[ ${1:-} == --help ]]; then
  printf '%s\n' 'Usage: bash scripts/check_publish_local.sh [COMMIT] [-- COMMAND [ARG ...]]'
  exit 0
fi

ref=HEAD
if [[ $# -gt 0 && $1 != -- ]]; then
  ref=$1
  shift
fi
if [[ $# -gt 0 ]]; then
  if [[ $1 != -- || $# -lt 2 ]]; then
    printf '%s\n' 'Expected -- followed by a command. See --help.' >&2
    exit 2
  fi
  shift
fi

repo=$(git rev-parse --show-toplevel)
repo=$(cd -- "$repo" && pwd -P)
commit=$(git rev-parse --verify --end-of-options "${ref}^{commit}")
if git -C "$repo" ls-tree -r "$commit" | awk '$1 == "120000" { links = 1 } END { exit !links }'; then
  printf '%s\n' 'Publication snapshots must not contain tracked symbolic links.' >&2
  exit 2
fi
temp_parent=$(cd -- "${TMPDIR:-/tmp}" && pwd -P)
case "$temp_parent/" in
  "$repo/"*)
    printf '%s\n' 'TMPDIR must be outside the source worktree.' >&2
    exit 2
    ;;
esac

scratch=$(mktemp -d "${temp_parent%/}/youdozi-publish.XXXXXXXX")
cleanup() {
  local status=$?
  trap - EXIT
  printf '\nAllocated KiB before cleanup:\n'
  for directory in site/node_modules site/dist site/public/assets site/.astro tmp; do
    if [[ -e "$scratch/$directory" && ! -L "$scratch/$directory" ]]; then
      du -sk "$scratch/$directory" || true
    fi
  done
  du -sk "$scratch" || true
  rm -rf -- "$scratch" || exit 1
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

mkdir "$scratch/site" "$scratch/tmp"
printf 'Checking committed source %s\n' "$commit"
git -C "$repo" archive "$commit" | tar -xf - -C "$scratch/site"
du -sk "$scratch/site"

while IFS= read -r variable; do
  unset "$variable"
done < <(git rev-parse --local-env-vars)
cd -- "$scratch/site"
export TMPDIR="$scratch/tmp" TMP="$scratch/tmp" TEMP="$scratch/tmp"
export GIT_CEILING_DIRECTORIES="$scratch"
export npm_config_logs_dir="$scratch/tmp/npm-logs"
if [[ $# -gt 0 ]]; then
  "$@"
else
  npm ci --global=false --prefix "$scratch/site" --prefer-offline --no-audit --no-fund
  npm run build
fi
