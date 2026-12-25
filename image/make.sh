#!/usr/bin/env bash
# Makes each image from files.tar and a build file of our own, pushes it, and lists its parts in parts/<name>.json.
# shellcheck source=image/lib.sh
. "$(dirname "$0")/lib.sh"
# BuildKit 0.35.2 and Syft 1.58.0, by the digests of their makers. Both stand on our list in `platform-images` as tools.
buildkit=ghcr.io/pavedroads/images/buildkit@sha256:806a47f64ca083ba5729962932a9a5221cce2caf09948e20e671161835091f0c
syft=ghcr.io/pavedroads/images/syft@sha256:1be4f32a53fdf0e20751603b88a26853044648089a017cc5cad7f5778a9fda03
made=$READY
mkdir -p files parts work
tar -xf files.tar -C files --no-same-owner
docker buildx create --name ours --driver docker-container --driver-opt "image=$buildkit" --use --bootstrap
make() {
  local image=ghcr.io/pavedroads/$1 work=work/$1 digest in_file
  mkdir "$work"
  dockerfile "$2" > "$work/theirs"
  node "$here/../lock/lock.ts" write "$work/theirs" > "$work/Dockerfile"
  echo "::group::$1"; cat "$work/Dockerfile"
  docker buildx build "files/images/$1" --file "$work/Dockerfile" --platform linux/amd64 --pull --no-cache \
    --provenance=false --sbom=false --metadata-file "$work/metadata.json" \
    --output "type=image,name=$image:git-$GITHUB_SHA,push=true,oci-mediatypes=true" \
    --output "type=oci,dest=$work/image.tar"
  digest=$(jq -er '."containerimage.digest"' "$work/metadata.json")
  in_file=$(tar -xOf "$work/image.tar" index.json | jq -er '.manifests[0].digest')
  [ "$digest" = "$in_file" ] || { echo "::error::pushed $digest, but the file holds $in_file"; return 1; }
  docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /tmp:size=4g \
    --env SYFT_CHECK_FOR_APP_UPDATE=false --volume "$PWD/$work/image.tar:/image.tar:ro" \
    "$syft" scan oci-archive:/image.tar --output spdx-json@2.3 > "parts/$1.json"
  jq -e '.packages | length > 1' "parts/$1.json"
  made=$(jq -c --arg name "$1" --arg digest "$digest" '.[$name] = {digest: $digest, signed: false}' <<< "$made")
  echo "::endgroup::"; echo "$image@$digest"
}
each make
echo "images=$made" >> "$GITHUB_OUTPUT"
