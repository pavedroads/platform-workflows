#!/usr/bin/env bash
# Which images did an earlier try of this run sign already? They are never built twice.
# shellcheck source=image/lib.sh
. "$(dirname "$0")/lib.sh"
ready='{}' todo='[]'
before() {
  local digest end=1
  digest=$(node "$here/../lock/lock.ts" find "ghcr.io/pavedroads/$1" "git-$GITHUB_SHA")
  if [ -n "$digest" ]; then end=0; signed_as "$1" "$digest" || end=$?; fi
  [ "$end" != 2 ] || return 2      # nobody knows, and a second image of one commit would be wrong
  if [ "$end" = 0 ]; then
    echo "$1 was built and signed before: $digest"
    ready=$(jq -c --arg name "$1" --arg digest "$digest" '.[$name] = {digest: $digest, signed: true}' <<< "$ready")
  else
    todo=$(jq -c --arg name "$1" --arg folder "$2" '. + [{name: $name, folder: $folder}]' <<< "$todo")
  fi
}
[ "$IMAGES" = "[]" ] || each before
printf 'ready=%s\ntodo=%s\n' "$ready" "$todo" >> "$GITHUB_OUTPUT"
