// The first half of the lock: is the base ours? With a stand-in for the command `gh`.
import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import { CARD, DIGEST, DOCKERFILE, place, proof } from "./stand-in.ts";

/** The image itself is not there, so whoever comes as far as the second half is stopped by the registry, and says something else than here. */
const lock = (t: TestContext, change: Record<string, string | undefined> = {}) => place(t, change).run("image/lock.sh", { FOLDER: ".", NAME: "not an image", DIGEST });
const NO_WORD = "gh: Service Unavailable (HTTP 503)\n";

describe("first our signature on the base", () => {
  it("goes on with a base of ours, and asked for exactly the workflow that copies, on main", t => {
    const { says, asked } = lock(t);
    assert.match(says, /"ghcr\.io\/pavedroads\/not an image" is not an image of ours/);
    assert.match(asked, new RegExp(`attestation verify oci://ghcr\\.io/pavedroads/images/java-25@${DIGEST} --bundle-from-oci --owner pavedroads --deny-self-hosted-runners --cert-identity https://github\\.com/pavedroads/platform-images/\\.github/workflows/copy\\.yml@refs/heads/main --predicate-type https://pavedroads\\.dev/evidence/copy/v1 `));
  });
  for (const [what, change, says] of [
    ["A strange base under our name", { "no-proof": "Error: no attestations found in the OCI registry.\n" }, /Our signature is missing on the base java-25@sha256:b/],
    ["a base that somebody else signed", { "no-proof": "\nError: verifying with issuer \"sigstore.dev\"\n" }, /Our signature is missing on the base java-25@sha256:b/],
    ["a base that nobody ever pushed", { "no-proof": "Error: failed to fetch remote image: GET https://ghcr.io/v2/x: MANIFEST_UNKNOWN: manifest unknown\n" }, /Our signature is missing on the base java-25@sha256:b/],
    ["a tool of ours under the name of a base", { proof: proof("syft", "tool") }, /but not as the base java-25/],
    ["another base of ours under this name", { proof: proof("debian-13", "base") }, /but not as the base java-25/],
    ["an image that we copied, but not to build on", { proof: proof("java-25", "as-is") }, /but not as the base java-25/],
    ["no statement at all", { proof: "[]" }, /but not as the base java-25/],
    ["a base that left the list", { "card.yaml": undefined }, /Dockerfile line 1: java-25 is not on our list \(SEC-10\)/],
    ["a base that is a tool now", { "card.yaml": CARD.replace("use: base", "use: tool") }, /not to build on/],
    ["a base past its end", { "card.yaml": CARD.replace("2099-09", "2026-11") }, /ended in 2026-11/],
    ["a day that Security blocked", { "blocked.yaml": `- ${DIGEST}   # R-1200\n` }, /Security blocked/],
    ["a Dockerfile with a base from the web", { Dockerfile: DOCKERFILE.replace(/^FROM .*/, "FROM node:26") }, /Dockerfile line 1/],
    ["no list of what is blocked", { "blocked.yaml": undefined }, /GitHub has no repos\/pavedroads\/security-guardrails\/contents\/blocked\.yaml/],
  ] as [string, Record<string, string | undefined>, RegExp][]) it(`signs nothing: ${what}`, t => {
    const ran = lock(t, change);
    assert.equal(ran.status, 1);
    assert.match(ran.says, says);
    assert.ok(!ran.says.includes("not an image of ours"), "it went on to the second half");
  });
});

describe("nobody answers", () => {
  for (const [what, change] of [
    ["GitHub", { silent: NO_WORD }], ["GitHub, because it is asked too much", { silent: "gh: API rate limit exceeded (HTTP 403)\n" }], ["the registry", { "no-proof": "Error: net/http: TLS handshake timeout\n" }],
    ["the list of who may sign", { "no-proof": "error creating Sigstore verifier: no valid Sigstore verifiers could be initialized\n" }],
  ] as [string, Record<string, string>][]) it(`The registry does not answer: ${what}`, t => {
    const { status, says, asked } = lock(t, change);
    assert.equal(status, 2);
    assert.match(says, /::error title=Could not be checked, so nothing is signed\. Start the run again::.*It is not your mistake\./);
    assert.doesNotMatch(says, /is not on our list|signature is missing/);      // nobody is sent to Security for nothing
    const last = asked.trim().split("\n").at(-1)!;
    assert.equal(asked.split("\n").filter(line => line === last).length, 3);
  });
  it("goes on when the third try brings an answer", t => assert.match(lock(t, { busy: "xx" }).says, /not an image of ours/));
});
