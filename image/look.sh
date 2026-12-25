#!/usr/bin/env bash
# In the first job, before anything is built: does each Dockerfile stand on one of our bases?
# shellcheck source=image/lib.sh
. "$(dirname "$0")/lib.sh"
look() {
  local seen; seen=$(mktemp -d)
  [ -f "$2/Dockerfile" ] || { echo "::error title=No Dockerfile::$2/Dockerfile is not there, and the image $1 is made from it."; return 1; }
  on_our_list "$2/Dockerfile" "$seen"
}
[ "$IMAGES" = "[]" ] || each look
