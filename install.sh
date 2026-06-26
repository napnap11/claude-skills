#!/bin/sh
# install.sh — symlink every skill folder in this repo into ~/.claude/skills/.
# A "skill folder" is any top-level directory containing a SKILL.md; run with
# --help for details.

set -eu

usage() {
  cat <<'EOF'
install.sh — symlink every skill folder in this repo into ~/.claude/skills/

A "skill folder" is any top-level directory here that contains a SKILL.md.
Anything else (.git, loose files, docs) is skipped. Existing links that
already point at this repo are left alone; links or directories that point
somewhere else are skipped unless you pass --force.

Usage:
  ./install.sh           link skills, refuse to clobber foreign targets
  ./install.sh --force   replace targets that point elsewhere
  ./install.sh --help    show this message
EOF
}

FORCE=0
for arg in "$@"; do
  case "$arg" in
    -f|--force) FORCE=1 ;;
    -h|--help) usage; exit 0 ;;
    *)
      echo "install.sh: unknown argument '$arg'" >&2
      usage >&2
      exit 2
      ;;
  esac
done

# Repo root = the directory this script lives in.
SRC_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
DEST_DIR="${HOME}/.claude/skills"

mkdir -p "$DEST_DIR"

echo "Linking skills from $SRC_DIR"
echo "                 into $DEST_DIR"
echo ""

linked=0
replaced=0
skipped=0

for dir in "$SRC_DIR"/*/; do
  src=${dir%/}
  name=${src##*/}

  # Only real skill folders (must carry a SKILL.md). This also filters out
  # .git, docs, and any stray top-level directory.
  [ -f "${dir}SKILL.md" ] || continue

  target="${DEST_DIR}/${name}"

  # Already linked to this repo? Nothing to do.
  if [ -L "$target" ] && [ "$(readlink "$target")" = "$src" ]; then
    printf '  ok       %s (already linked)\n' "$name"
    skipped=$((skipped + 1))
    continue
  fi

  # Something else is in the way.
  if [ -e "$target" ] || [ -L "$target" ]; then
    if [ "$FORCE" -eq 1 ] && [ -L "$target" ]; then
      rm -f "$target"
      ln -s "$src" "$target"
      printf '  replaced %s -> %s\n' "$name" "$src"
      replaced=$((replaced + 1))
    elif [ "$FORCE" -eq 1 ]; then
      printf '  SKIP     %s (a real directory exists here; remove it yourself)\n' "$name" >&2
      skipped=$((skipped + 1))
    else
      printf '  SKIP     %s (exists and points elsewhere; use --force)\n' "$name" >&2
      skipped=$((skipped + 1))
    fi
    continue
  fi

  ln -s "$src" "$target"
  printf '  linked   %s -> %s\n' "$name" "$src"
  linked=$((linked + 1))
done

echo ""
printf 'Done. %d linked, %d replaced, %d skipped.\n' "$linked" "$replaced" "$skipped"
