#!/bin/sh

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
cd "$SCRIPT_DIR" || exit 1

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
    NVM_CANDIDATES=""
    for dir in "$HOME/.nvm/versions/node"/*/bin; do
      if [ -x "$dir/node" ]; then
        NVM_CANDIDATES="$dir
$NVM_CANDIDATES"
      fi
    done
    OLD_IFS="$IFS"
    IFS='
'
    for dir in $NVM_CANDIDATES; do
      if [ -n "$dir" ] && [ -x "$dir/node" ] && node_is_ge_20 "$dir/node"; then
        IFS="$OLD_IFS"
        PATH="$dir:$PATH"
        export PATH
        printf '%s\n' "$dir/node"
        return 0
      fi
    done
    IFS="$OLD_IFS"
  fi

  return 1
}

pause_before_exit() {
  printf '\nPress Enter to close this window...'
  read -r _
}

NODE_BIN="$(find_node_ge_20 || true)"
if [ -z "$NODE_BIN" ]; then
  echo "Windrise AGY Suite requires Node.js >= 20.0.0."
  echo ""
  if command -v node >/dev/null 2>&1; then
    echo "Detected Node.js: $(node -v 2>/dev/null || echo unknown) at $(command -v node)"
  else
    echo "Node.js was not found in PATH, /opt/homebrew/bin, /usr/local/bin, or ~/.nvm."
  fi
  echo ""
  echo "Install or upgrade Node.js:"
  echo "  brew install node"
  echo "or download LTS from: https://nodejs.org/"
  pause_before_exit
  exit 1
fi

"$NODE_BIN" "$SCRIPT_DIR/bin/windrise-agy.mjs" ui "$@"
STATUS=$?
if [ "$STATUS" -ne 0 ]; then
  echo ""
  echo "Windrise AGY Suite exited with status $STATUS."
  pause_before_exit
  exit "$STATUS"
fi
