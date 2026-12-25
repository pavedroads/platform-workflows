#!/usr/bin/env bash
# Everything is signed by now. Checks each file with the strict line that stands on the page, puts them at the draft, and writes the request for Pave.
# VERSION is the one that Pave froze. Without it a person started this run: then the draft of this commit gets the files, and nobody asks for a version.
# shellcheck source=image/lib.sh
. "$(dirname "$0")/../image/lib.sh"
program=.pavedroads/draft/draft.ts
for file in release/*; do
  [ -f "$file" ] || continue
  end=0
  proved /dev/null "$file" --repo "$GITHUB_REPOSITORY" --cert-identity "$SIGNER" --source-ref refs/heads/main --source-digest "$GITHUB_SHA" --deny-self-hosted-runners || end=$?
  [ "$end" != 1 ] || echo "::error title=No version::${file#release/} does not carry our signature from main at this commit. The draft stays a draft."
  [ "$end" = 0 ] || exit "$end"
done
mapfile -t images < <(jq -r 'to_entries[] | "ghcr.io/pavedroads/\(.key)@\(.value.digest)"' <<< "$IMAGES")
version=$VERSION
[ -n "$version" ] || version=$(node "$program" refresh "${images[@]}")
if [ -z "$version" ]; then
  echo "Signed. There is no draft for this commit, because a version holds it already." | tee -a "$GITHUB_STEP_SUMMARY"
  exit 0
fi
files=$(node "$program" attach "$version" release "${images[@]}")
echo "Signed, and at the draft $version." | tee -a "$GITHUB_STEP_SUMMARY"
if [ -n "$VERSION" ]; then
  jq -n --arg version "$version" --argjson images "$IMAGES" --argjson files "$files" \
    '{apiVersion: "pavedroads.dev/v1", kind: "Request", ask: "version", version: $version}
     + (if $images == {} then {} else {images: [$images | to_entries[] | {name: .key, digest: .value.digest}]} end)
     + (if $files == [] then {} else {files: $files} end)' > pave-request.json
fi
