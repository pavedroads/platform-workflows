#!/usr/bin/env bash
# The start of each script here. IMAGES is [{"name": "pave", "folder": "."}], as image/plan.ts prints it.
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
raw=(-H 'Accept: application/vnd.github.raw+json')

# each FUNCTION: runs it for every image, with its name and its folder. The first one that fails ends the script.
each() {
  local list name folder
  list=$(jq -er '.[] | "\(.name) \(.folder)"' <<< "$IMAGES")
  while read -r -u 3 name folder; do "$1" "$name" "$folder"; done 3<<< "$list"
}

# on_our_list DOCKERFILE FOLDER: the card of its base and what Security blocked, both from main and today. Puts them into FOLDER.
on_our_list() {
  local base name
  base=$(node "$here/../lock/lock.ts" read "$1") || return 1
  name=$(sed -n 's/^name=//p' <<< "$base")
  if ! gh api "repos/pavedroads/images/contents/$name.yaml" "${raw[@]}" > "$2/card.yaml" 2> "$2/why"; then
    if grep -q 'HTTP 404' "$2/why"; then echo "::error title=Nothing is signed::Dockerfile line 1: $name is not on our list (SEC-10). The list: github.com/pavedroads/images"
    else echo "::error title=Could not be checked, so nothing is signed. Start the run again::GitHub did not give us the card of $name"; fi
    return 1
  fi
  gh api repos/pavedroads/guardrails/contents/blocked.yaml "${raw[@]}" > "$2/blocked.yaml" || return 1
  node "$here/../lock/lock.ts" list "$1" "$2/card.yaml" "$2/blocked.yaml"
}

# dockerfile FOLDER: the one of this folder, as it stands at the commit of this run. Read from GitHub, so no job before can have changed it.
dockerfile() {
  local folder=${1#.}
  gh api "repos/$GITHUB_REPOSITORY/contents/${folder:+$folder/}Dockerfile?ref=${GITHUB_SHA:?}" "${raw[@]}"
}

# signed_as NAME DIGEST: did our build sign both proofs for exactly this commit and branch?
signed_as() {
  local type
  for type in https://slsa.dev/provenance/v1 https://spdx.dev/Document/v2.3; do
    gh attestation verify "oci://ghcr.io/pavedroads/$1@$2" --bundle-from-oci --repo "$GITHUB_REPOSITORY" --cert-identity "$SIGNER" \
      --source-digest "$GITHUB_SHA" --source-ref "$GITHUB_REF" --deny-self-hosted-runners --predicate-type "$type" > /dev/null || return 1
  done
}
