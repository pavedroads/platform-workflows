#!/usr/bin/env bash
# After the signature: looks at both proofs as a stranger would, and whether everybody can read the image.
# shellcheck source=image/lib.sh
. "$(dirname "$0")/lib.sh"
signed_as "$NAME" "$DIGEST"
node "$here/../lock/lock.ts" public "ghcr.io/pavedroads/$NAME" "$DIGEST"
echo "Signed: \`ghcr.io/pavedroads/$NAME@$DIGEST\`" >> "$GITHUB_STEP_SUMMARY"
