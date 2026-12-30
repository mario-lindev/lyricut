#!/usr/bin/env bash
# Install lyricut for Claude Code, Codex, or both, from this one folder.
#   ./install.sh            both
#   ./install.sh claude     Claude Code only
#   ./install.sh codex      Codex only
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
TARGET="${1:-both}"
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills"
CODEX_DIR="$HOME/.agents/skills"

case "$TARGET" in
  both) dirs=("$CLAUDE_DIR" "$CODEX_DIR") ;;
  claude) dirs=("$CLAUDE_DIR") ;;
  codex) dirs=("$CODEX_DIR") ;;
  *) echo "usage: ./install.sh [both|claude|codex]" >&2; exit 2 ;;
esac

[ "$(uname)" = Darwin ] || { echo "lyricut needs macOS (it uses Apple Vision for cutouts)." >&2; exit 1; }
missing=()
for c in node npm ffmpeg uv swiftc; do command -v "$c" >/dev/null || missing+=("$c"); done
[ -d "/Applications/Google Chrome.app" ] || [ -d "$HOME/Applications/Google Chrome.app" ] || missing+=("Google Chrome")
if [ ${#missing[@]} -gt 0 ]; then
  echo "Missing:$(printf ' [%s]' "${missing[@]}")" >&2
  echo "Try: brew install node ffmpeg uv; brew install --cask google-chrome; xcode-select --install" >&2
  exit 1
fi

# Check every destination before changing anything, so an install is never half done.
for d in "${dirs[@]}"; do
  dest="$d/lyricut"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    if [ "$(cd "$dest" 2>/dev/null && pwd -P)" != "$SRC" ]; then
      echo "$dest already exists and is not this copy. Move it away, then run this again." >&2
      exit 1
    fi
  fi
done

echo "Setting up the renderer..."
(cd "$SRC/engine" && npm ci --silent --no-audit --no-fund && swiftc -O matte.swift -o matte)

for d in "${dirs[@]}"; do
  dest="$d/lyricut"
  mkdir -p "$d"
  [ -e "$dest" ] || ln -s "$SRC" "$dest"
  echo "Installed: $dest"
done
echo "Done. Claude Code: /lyricut   Codex: \$lyricut   (start a new session if it isn't listed)"
[ "$SRC" = "$CLAUDE_DIR/lyricut" ] || echo "Keep this folder where it is; the apps link to it: $SRC"
