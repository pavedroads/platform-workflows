#!/usr/bin/env bash
# The start of each script here. IMAGES is [{"name": "pave", "folder": "."}], as image/plan.ts prints it.
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

# each FUNCTION: runs it for every image, with its name and its folder. The first one that fails ends the script.
each() {
  local list name folder
  list=$(jq -er '.[] | "\(.name) \(.folder)"' <<< "$IMAGES")
  while read -r -u 3 name folder; do "$1" "$name" "$folder"; done 3<<< "$list"
}

# on_our_list DOCKERFILE FOLDER: the card of its base and what Security blocked, both from main and today. Puts them into FOLDER.
on_our_list() {
  local base name
  base=$(node "$here/../lock/lock.ts" read "$1") || return
  name=$(sed -n 's/^name=//p' <<< "$base")
  node "$here/../lock/ask.ts" "repos/pavedroads/platform-images/contents/$name.yaml" "Dockerfile line 1: $name is not on our list (SEC-10). The list: github.com/pavedroads/platform-images" > "$2/card.yaml" || return
  node "$here/../lock/ask.ts" repos/pavedroads/security-guardrails/contents/blocked.yaml > "$2/blocked.yaml" || return
  node "$here/../lock/lock.ts" list "$1" "$2/card.yaml" "$2/blocked.yaml"
}

# dockerfile FOLDER: the one of this folder, as it stands at the commit of this run. Read from GitHub, so no job before can have changed it.
dockerfile() {
  local folder=${1#.}
  node "$here/../lock/ask.ts" "repos/$GITHUB_REPOSITORY/contents/${folder:+$folder/}Dockerfile?ref=${GITHUB_SHA:?}"
}

# proved ANSWER THING ...: does this thing carry a signature like this? What gh says about it goes into the file ANSWER.
# Ends with 1 when it carries none, and with 2 when nobody answered. A busy minute is no answer, so it asks three times.
proved() {
  local answer=$1 why pause; shift
  why=$(mktemp)
  for pause in 0 "${PAUSE:-5}" "${PAUSE:-15}"; do
    sleep "$pause"
    timeout 45 gh attestation verify "$@" --format json > "$answer" 2> "$why" && return 0
    # What gh 2.102.0 says when there is no signature, one of somebody else, or no such thing. If it ever says it in other words, we sign nothing either.
    if grep -E 'no attestations found|verifying with issuer|MANIFEST_UNKNOWN' "$why" >&2; then return 1; fi
  done
  echo "::error title=Could not be checked, so nothing is signed. Start the run again::Nobody told us who signed $1 ($(grep . "$why" | tail -n 1)). It is not your mistake." >&2
  return 2
}

# signed_as NAME DIGEST: did our build sign both proofs for exactly this commit and branch of this repository? Then CALLED is how the build record calls the repository.
# GitHub's number says that it is this one. Its name can change while we build, or before somebody starts the run again, and a signature keeps the name it was made under.
signed_as() {
  local type answer
  answer=$(mktemp)
  for type in https://spdx.dev/Document/v2.3 https://slsa.dev/provenance/v1; do      # the build record last
    proved "$answer" "oci://ghcr.io/pavedroads/$1@$2" --bundle-from-oci --owner pavedroads --cert-identity "$SIGNER" \
      --source-digest "$GITHUB_SHA" --source-ref "$GITHUB_REF" --deny-self-hosted-runners --predicate-type "$type" || return
    # shellcheck disable=SC2034  # seen.sh hands it on
    CALLED=$(jq -er --arg number "${GITHUB_REPOSITORY_ID:?}" '[.[].verificationResult.signature.certificate | select(.sourceRepositoryIdentifier == $number).sourceRepositoryURI | ltrimstr("https://github.com/")][0]' "$answer") || return 1
  done
}
