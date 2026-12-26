#!/bin/sh
set -eu

DEFAULT_REPO="https://github.com/WindriseAI/windrise-agy-suite.git"
REPO_URL="${WINDRISE_AGY_REPO:-${AGY_BOOST_REPO:-$DEFAULT_REPO}}"
MIRROR_RAW="${WINDRISE_AGY_MIRROR:-${AGY_BOOST_MIRROR:-}}"

normalize_mirror() {
  raw="$1"
  if [ -z "$raw" ]; then
    printf ''
    return 0
  fi
  case "$raw" in
    http://*|https://*) ;;
    *)
      echo "Error: WINDRISE_AGY_MIRROR must start with http:// or https:// (got: $raw)" >&2
      exit 1
      ;;
  esac
  while [ "${raw%/}" != "$raw" ]; do
    raw="${raw%/}"
  done
  printf '%s/' "$raw"
}

rewrite_github_url() {
  url="$1"
  prefix="$2"
  if [ -z "$prefix" ]; then
    printf '%s' "$url"
    return 0
  fi
  case "$url" in
    "$prefix"*)
      printf '%s' "$url"
      ;;
    https://github.com/*|http://github.com/*)
      printf '%s%s' "$prefix" "$url"
      ;;
    *)
      printf '%s' "$url"
      ;;
  esac
}

node_is_ge_20() {
  "$1" -e "const v = parseInt((process.versions.node || '0').split('.')[0], 10); process.exit(v >= 20 ? 0 : 1);" >/dev/null 2>&1
}

find_node_ge_20() {
  if command -v node >/dev/null 2>&1; then
    CURRENT_NODE="$(command -v node)"
    if node_is_ge_20 "$CURRENT_NODE"; then
      printf '%s\n' "$CURRENT_NODE"
      return 0
    fi
  fi

  for dir in /opt/homebrew/bin /usr/local/bin /opt/local/bin "$HOME/.volta/bin" "$HOME/.fnm/aliases/default/bin"; do
    if [ -x "$dir/node" ] && node_is_ge_20 "$dir/node"; then
      PATH="$dir:$PATH"
      export PATH
      printf '%s\n' "$dir/node"
      return 0
    fi
  done

  if [ -d "$HOME/.nvm/versions/node" ]; then
    for dir in "$HOME/.nvm/versions/node"/*/bin; do
      if [ -x "$dir/node" ] && node_is_ge_20 "$dir/node"; then
        PATH="$dir:$PATH"
        export PATH
        printf '%s\n' "$dir/node"
        return 0
      fi
    done
  fi

  return 1
}

NODE_BIN="$(find_node_ge_20 || true)"
if [ -z "$NODE_BIN" ]; then
  echo "Error: Node.js >= 20.0.0 is required for Windrise AGY Suite." >&2
  echo "Install Node.js:" >&2
  echo "  macOS:  brew install node" >&2
  echo "  Ubuntu: curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs" >&2
  exit 1
fi

LOCAL_REPO=""
if [ -f "$PWD/bin/windrise-agy.mjs" ] && [ -f "$PWD/package.json" ]; then
  LOCAL_REPO="$PWD"
elif [ -n "${0:-}" ] && [ -f "$0" ]; then
  SELF_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
  if [ -f "$SELF_DIR/bin/windrise-agy.mjs" ] && [ -f "$SELF_DIR/package.json" ]; then
    LOCAL_REPO="$SELF_DIR"
  fi
fi

MIRROR_PREFIX="$(normalize_mirror "$MIRROR_RAW")"

if [ -n "$LOCAL_REPO" ] && [ -z "${WINDRISE_AGY_REPO:-}" ] && [ -z "${AGY_BOOST_REPO:-}" ]; then
  TARGET_REPO="$LOCAL_REPO"
else
  if ! command -v git >/dev/null 2>&1; then
    echo "Error: git is required to clone Windrise AGY Suite." >&2
    echo "Install git:" >&2
    echo "  macOS:  xcode-select --install  (or: brew install git)" >&2
    echo "  Ubuntu: sudo apt-get update && sudo apt-get install -y git" >&2
    exit 1
  fi

  CLONE_URL="$(rewrite_github_url "$REPO_URL" "$MIRROR_PREFIX")"
  TARGET_REPO="$HOME/.gemini/windrise-agy/repo"
  mkdir -p "$(dirname "$TARGET_REPO")"

  if [ -d "$TARGET_REPO/.git" ]; then
    echo "Updating Windrise AGY Suite in $TARGET_REPO..."
    git -C "$TARGET_REPO" pull --ff-only -- "$CLONE_URL"
  else
    echo "Cloning Windrise AGY Suite from $CLONE_URL into $TARGET_REPO..."
    git clone --depth 1 -- "$CLONE_URL" "$TARGET_REPO"
  fi
fi

HAS_MIRROR_FLAG=0
for arg in "$@"; do
  case "$arg" in
    --mirror|--mirror=*)
      HAS_MIRROR_FLAG=1
      ;;
  esac
done

SUBCMD="${1:-}"
if [ -n "$MIRROR_PREFIX" ] && [ "$HAS_MIRROR_FLAG" -eq 0 ]; then
  case "$SUBCMD" in
    install|update)
      exec "$NODE_BIN" "$TARGET_REPO/bin/windrise-agy.mjs" "$@" --mirror "$MIRROR_PREFIX"
      ;;
  esac
fi

exec "$NODE_BIN" "$TARGET_REPO/bin/windrise-agy.mjs" "$@"
