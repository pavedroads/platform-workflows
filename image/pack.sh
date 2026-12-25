#!/usr/bin/env bash
# At the end of the first job: hands on build/ of each image, and the files of a tool from release/.
# Packed, because GitHub's store of files forgets which file is a program.
# shellcheck source=image/lib.sh
. "$(dirname "$0")/lib.sh"
out=$RUNNER_TEMP/handed-on; mkdir -p "$out/images" "$out/release"
pack() {
  [ -d "$2/build" ] || { echo "::error title=Nothing to put into the image::The build has to leave its files in $2/build/."; return 1; }
  mkdir -p "$out/images/$1" && cp -a "$2/build" "$out/images/$1/"
}
[ "$IMAGES" = "[]" ] || each pack
for file in $(jq -r '.[]' <<< "${FILES:-[]}"); do
  [ -f "release/$file" ] || { echo "::error title=A file is missing::The build has to leave release/$file, because tool.yaml names it."; exit 1; }
  cp "release/$file" "$out/release/"
done
tar -cf "$RUNNER_TEMP/files.tar" -C "$out" .
