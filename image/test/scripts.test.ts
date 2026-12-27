// The scripts around the lock: what is made, what is found again, what a person reads, and which files go to a version.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { CARD, DIGEST, DOCKERFILE, made, place, proof, tar } from "./stand-in.ts";

const NONE = "Error: no attestations found in the OCI registry.\n", BRANCH = "\nError: verifying with issuer \"sigstore.dev\"\n", TIRED = "Error: net/http: TLS handshake timeout\n";
const IMAGES = JSON.stringify([{ name: "product-api-refunds", folder: "." }]);

describe("before.sh: is it signed already?", () => {
  it("A broken run", t => {
    const { status, output, asked } = place(t, { find: DIGEST }).run("image/before.sh", { IMAGES });
    assert.equal(status, 0);
    assert.equal(output, `ready={"product-api-refunds":{"digest":"${DIGEST}","signed":true}}\ntodo=[]\n`);      // so nothing is built, and the draft names the first image
    assert.match(asked, new RegExp(`oci://ghcr.io/pavedroads/product-api-refunds@${DIGEST} .*--source-digest abc123 --source-ref refs/heads/main .*provenance/v1`));
    assert.match(asked, /spdx\.dev\/Document\/v2\.3/);
  });
  it("Started again under a new name", t => {
    const run = place(t, { find: DIGEST, proof: proof("", "", "pavedroads/product-api-coupons") }).run("image/before.sh", { GITHUB_REPOSITORY: "pavedroads/product-api-vouchers", IMAGES: JSON.stringify([{ name: "product-api-coupons", folder: "." }]) });
    assert.equal(run.output, `ready={"product-api-coupons":{"digest":"${DIGEST}","signed":true}}\ntodo=[]\n`, "it was signed as product-api-coupons, and the number says that both are one");
  });
  for (const [what, answers] of [["there is no image yet", {}], ["the image has no signature yet", { find: DIGEST, "no-proof": NONE }], ["a branch of the build signed it", { find: DIGEST, "no-proof": BRANCH }],
    ["another repository of ours signed it", { find: DIGEST, proof: proof("", "", "pavedroads/product-api-payments", "7") }], ["one that has this name now signed it", { find: DIGEST, proof: proof("", "", "pavedroads/product-api-refunds", "7") }]] as [string, Record<string, string>][])
    it(`makes the image when ${what}`, t => assert.equal(place(t, answers).run("image/before.sh", { IMAGES }).output, `ready={}\ntodo=${IMAGES}\n`));
  it("makes no second image when nobody can say whether there is a first one", t => {
    const { status, output, says } = place(t, { find: DIGEST, "no-proof": TIRED }).run("image/before.sh", { IMAGES });
    assert.deepEqual([status, output], [2, ""]);
    assert.match(says, /Could not be checked/);
  });
});

describe("look.sh: what a person reads before anything is built", () => {
  const look = (t: TestContext, dockerfile: string | undefined, answers: Record<string, string | Buffer | undefined> = {}) => {
    const p = place(t, { "images.tgz": tar(t, "images.tgz", { "platform-images-main/java-25.yaml": CARD, "platform-images-main/syft.yaml": CARD.replaceAll("java-25", "syft").replace("use: base", "use: tool") }), ...answers });
    if (dockerfile) p.put("Dockerfile", dockerfile);
    return p.run("image/look.sh", { IMAGES });
  };
  it("lets a right file pass", t => assert.equal(look(t, DOCKERFILE).status, 0));
  it("Owen takes a base from the web", t => {
    const { status, says } = look(t, DOCKERFILE.replace(/^FROM .*/, "FROM eclipse-temurin:25"));
    assert.equal(status, 1);
    assert.match(says, /::error title=Nothing is signed::Dockerfile line 1: write FROM ghcr\.io\/pavedroads\/images\/.*\(SEC-10\)/);
    assert.match(says, /::notice title=The right line today::FROM ghcr\.io\/pavedroads\/images\/java-25:today%0A\n/);      // and not the tool
  });
  it("says it when there is no Dockerfile", t => assert.match(look(t, undefined).says, /::error title=No Dockerfile::/));
  it("shows no other line when nobody answered", t => {
    const { status, says } = look(t, DOCKERFILE, { silent: "gh: Service Unavailable (HTTP 503)\n" });
    assert.equal(status, 2);
    assert.match(says, /Could not be checked/);
    assert.doesNotMatch(says, /The right line today/);
  });
});

describe("make.sh: the image", () => {
  const make = (t: TestContext, { pushed = DIGEST, parts = 2 } = {}) => {
    const p = place(t, made(t, pushed, parts));
    writeFileSync(join(p.work, "files.tar"), tar(t, "files.tar", { "images/product-api-refunds/build/app.jar": "a program" }));
    return p.run("image/make.sh", { IMAGES, READY: "{}" });
  };
  it("is made from a build file of our own, and handed on as not signed", t => {
    const { status, output, built, asked } = make(t);
    assert.deepEqual([status, output], [0, `images={"product-api-refunds":{"digest":"${DIGEST}","signed":false}}\n`]);
    assert.match(built, /^FROM .*\nCOPY \["build\/app\.jar", "\/app\/"\]\nENTRYPOINT \["\/usr\/bin\/java","-jar","\/app\/app\.jar"\]\n$/);
    assert.match(asked, /docker buildx build files\/images\/product-api-refunds .*--no-cache .*name=ghcr\.io\/pavedroads\/product-api-refunds:git-abc123,push=true/);
  });
  it("is not handed on when the registry got another one", t => assert.deepEqual([make(t, { pushed: `sha256:${"c".repeat(64)}` }).status, make(t, { pushed: `sha256:${"c".repeat(64)}` }).output], [1, ""]));
  it("is not handed on without a list of its parts", t => assert.notEqual(make(t, { parts: 1 }).status, 0));
});

describe("seen.sh: after the signature", () => {
  const seen = (t: TestContext, answers = {}) => place(t, answers).run("image/seen.sh", { NAME: "product-api-refunds", DIGEST });
  it("names the image in the summary of the run", t => assert.equal(seen(t).summary, `Signed: \`ghcr.io/pavedroads/product-api-refunds@${DIGEST}\`\n`));
  it("hands on how the signature calls the repository, whatever its name is by now", t => assert.equal(place(t, { proof: proof("", "", "pavedroads/product-api-coupons") }).run("image/seen.sh", { GITHUB_REPOSITORY: "pavedroads/product-api-vouchers", NAME: "product-api-coupons", DIGEST }).output, "repository=pavedroads/product-api-coupons\n"));
  it("is red when another repository of ours signed it", t => {
    const { status, output, says } = seen(t, { proof: proof("", "", "pavedroads/product-api-refunds", "7") });
    assert.deepEqual([status, output], [1, ""]);
    assert.match(says, /Our own signature does not stand at/);
  });
  it("is red when the signature is not there, or nobody can say", t => {
    const missing = seen(t, { "no-proof": NONE }), silent = seen(t, { "no-proof": TIRED });
    assert.deepEqual([missing.status, missing.summary, silent.status, silent.summary], [1, "", 2, ""]);
    assert.match(missing.says, /Our own signature does not stand at ghcr\.io\/pavedroads\/product-api-refunds/);
    assert.match(silent.says, /Could not be checked/);
  });
});

describe("release.sh: the files of a version", () => {
  const release = (t: TestContext, { version = "", ...answers }: Record<string, string> = {}) => {
    const p = place(t, { "draft-refresh": "v1.0.2\n", "draft-attach": '[{"name":"pave-linux-x64.gz","sha256":"1"}]', proof: proof("", "", "pavedroads/platform-cli"), ...answers });
    p.put("release/pave-linux-x64.gz", "one");
    return p.run("tool/release.sh", { IMAGES: `{"people":{"digest":"${DIGEST}","signed":true}}`, VERSION: version, GITHUB_REPOSITORY: "pavedroads/platform-cli" });
  };
  it("Pave can't start", t => {
    const { status, request, summary, asked } = release(t);
    assert.deepEqual([status, request, summary], [0, "", "Signed, and at the draft v1.0.2.\n"]);      // signed, and nobody asks for a version
    assert.match(asked, new RegExp(`draft attach v1\\.0\\.2 release ghcr\\.io/pavedroads/people@${DIGEST}`));
  });
  it("asks for the version that Pave named, with every digest", t => assert.deepEqual(JSON.parse(release(t, { version: "v1.0.2" }).request),
    { apiVersion: "pavedroads.dev/v1", kind: "Request", ask: "version", version: "v1.0.2", images: [{ name: "people", digest: DIGEST }], files: [{ name: "pave-linux-x64.gz", sha256: "1" }] }));
  it("Signed from a branch", t => {
    const { status, asked, request } = release(t, { version: "v1.0.2", "no-proof": BRANCH });
    assert.deepEqual([status, request], [1, ""]);
    // The strict line, as it stands on the page: a published version of our build, main of this tool, and this commit.
    assert.match(asked, /attestation verify release\/pave-linux-x64\.gz --repo pavedroads\/platform-cli --cert-identity \S+@refs\/tags\/v1\.2\.0 --source-ref refs\/heads\/main --source-digest abc123 --deny-self-hosted-runners/);
    assert.ok(!asked.includes("draft attach"), "it came to the draft");
  });
  it("says that a version holds this commit already", t => assert.match(release(t, { "draft-refresh": "\n" }).summary, /a version holds it already/));
});
