#!/usr/bin/env sh
set -eu

REPO_URL="${WINDRISE_AGY_SUITE_REPO:-https://github.com/WindriseAI/windrise-agy-suite.git}"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js >= 20.0.0 is required." >&2
  exit 1
fi

SCRIPT_DIR=""
case "$0" in
  */*)
    if [ -f "$0" ]; then
      SCRIPT_DIR="$(CDPATH= cd -P "$(dirname "$0")" 2>/dev/null && pwd -P)" || SCRIPT_DIR=""
    fi
    ;;
esac

if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/plugin.json" ] && [ -f "$SCRIPT_DIR/scripts/install.mjs" ]; then
  exec node "$SCRIPT_DIR/scripts/install.mjs" "$@"
fi

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/windrise-doc-lens.XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM
git clone --depth 1 -- "$REPO_URL" "$TMP_DIR/repo"
exec node "$TMP_DIR/repo/packages/doc-lens/scripts/install.mjs" "$@"
