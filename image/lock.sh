#!/usr/bin/env bash
# The lock (SEC-10). It believes no job before: it reads the Dockerfile at the commit, the base and the image in the registry itself.
# shellcheck source=image/lib.sh
. "$(dirname "$0")/lib.sh"
mkdir -p seen
dockerfile "$FOLDER" > seen/Dockerfile
node "$here/../lock/lock.ts" read seen/Dockerfile > seen/base
on_our_list seen/Dockerfile seen
name=$(sed -n 's/^name=//p' seen/base) digest=$(sed -n 's/^digest=//p' seen/base)
end=0
proved seen/copy.json "oci://ghcr.io/pavedroads/images/$name@$digest" --bundle-from-oci --owner pavedroads --deny-self-hosted-runners \
  --cert-identity https://github.com/pavedroads/platform-images/.github/workflows/copy.yml@refs/heads/main \
  --predicate-type https://pavedroads.dev/evidence/copy/v1 || end=$?
[ "$end" != 1 ] || echo "::error title=Nothing is signed::Our signature is missing on the base $name@$digest (SEC-10)"
[ "$end" = 0 ] || exit "$end"
jq -e --arg name "$name" 'any(.[]; .verificationResult.statement.predicate | .name == $name and .use == "base")' seen/copy.json > /dev/null ||
  { echo "::error title=Nothing is signed::Our copy workflow made this image, but not as the base $name (SEC-10)"; exit 1; }
node "$here/../lock/lock.ts" compare seen/Dockerfile "ghcr.io/pavedroads/$NAME" "$DIGEST"
