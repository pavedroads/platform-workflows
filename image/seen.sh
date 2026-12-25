#!/usr/bin/env bash
# After the signature: looks at both proofs as a stranger would, and whether everybody can read the image.
# shellcheck source=image/lib.sh
. "$(dirname "$0")/lib.sh"
end=0
signed_as "$NAME" "$DIGEST" || end=$?
[ "$end" != 1 ] || echo "::error title=Not signed as it should be. Start the run again::Our own signature does not stand at ghcr.io/pavedroads/$NAME@$DIGEST. When it says the same again, tell Platform."
[ "$end" = 0 ] || exit "$end"
node "$here/../lock/lock.ts" public "ghcr.io/pavedroads/$NAME" "$DIGEST"
echo "repository=$CALLED" >> "$GITHUB_OUTPUT"
echo "Signed: \`ghcr.io/pavedroads/$NAME@$DIGEST\`" >> "$GITHUB_STEP_SUMMARY"
