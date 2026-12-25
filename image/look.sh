#!/usr/bin/env bash
# In the first job, before anything is built: does each Dockerfile stand on one of our bases? A no also shows the lines that are right today.
# shellcheck source=image/lib.sh
. "$(dirname "$0")/lib.sh"

today() {
  local cards name lines=
  cards=$(mktemp -d)
  curl -fsSL --retry 3 https://codeload.github.com/pavedroads/platform-images/tar.gz/refs/heads/main | tar -xz -C "$cards" --strip-components=1 --wildcards 'platform-images-main/*.yaml' || return 0
  for name in $(grep -lE '^use: *base' "$cards"/*.yaml | xargs -rn1 basename | sed 's/\.yaml$//'); do
    lines+=$(node "$here/../lock/lock.ts" today "$name" || true)%0A
  done
  echo "::notice title=The right line today::$lines"
}

look() {
  local seen end=0; seen=$(mktemp -d)
  [ -f "$2/Dockerfile" ] || { echo "::error title=No Dockerfile::$2/Dockerfile is not there, and the image $1 is made from it."; return 1; }
  on_our_list "$2/Dockerfile" "$seen" || end=$?
  [ "$end" != 1 ] || today
  return "$end"
}
[ "$IMAGES" = "[]" ] || each look
