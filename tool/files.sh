#!/usr/bin/env bash
# Fills release/ with exactly the files that tool.yaml names at this commit. FILES is their list, IMAGES the digests of the images.
# A tool that makes neither gets one file: everything in its repository at this commit, packed by us. So each version has something that anybody can check.
set -euo pipefail
mkdir release
if [ "$FILES" != "[]" ]; then
  mkdir handed && tar -xf files.tar -C handed --no-same-owner --no-same-permissions
  for file in $(jq -r '.[]' <<< "$FILES"); do
    [ -f "handed/release/$file" ] && [ ! -L "handed/release/$file" ] || { echo "::error title=No version::$file is missing, and tool.yaml names it. The draft stays a draft."; exit 1; }
    cp "handed/release/$file" release/
  done
elif [ "$IMAGES" = "{}" ]; then
  name=${GITHUB_REPOSITORY#*/}
  git -C theirs archive --format=tar.gz --prefix="$name/" --output="$PWD/release/$name.tgz" "$GITHUB_SHA"
fi
if [ -n "$(command ls release)" ]; then echo any=true; else echo any=false; fi >> "$GITHUB_OUTPUT"
(cd release && sha256sum -- * 2> /dev/null) || true
