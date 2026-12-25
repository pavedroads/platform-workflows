// The first half of the lock: is the base ours? With a stand-in for the command `gh`, which answers from files and writes down what it was asked.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, it, type TestContext } from "node:test";

const HOME = join(import.meta.dirname, "..", ".."), DIGEST = `sha256:${"b".repeat(64)}`;
const DOCKERFILE = `FROM ghcr.io/pavedroads/images/java-25:2026.12.25@${DIGEST}\nCOPY build/app.jar /app/\nENTRYPOINT ["/usr/bin/java", "-jar", "/app/app.jar"]\n`;
const CARD = "apiVersion: pavedroads.dev/v1\nkind: Image\nname: java-25\nuse: base\nends: 2099-09   # a guess\n";
const proof = (name: string, use: string): string => JSON.stringify([{ verificationResult: { statement: { predicate: { name, use } } } }]);
const GH = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$ANSWERS/asked"
give() { [ -f "$ANSWERS/$1" ] && cat "$ANSWERS/$1" && exit 0; echo "gh: \${2:-Not Found (HTTP 404)}" >&2; exit 1; }
[ -f "$ANSWERS/silent" ] && { echo "gh: Service Unavailable (HTTP 503)" >&2; exit 1; }
case "$*" in
  *contents/Dockerfile?ref=abc123*) give Dockerfile ;;
  *pavedroads/images/contents/*) give card.yaml ;;
  *contents/blocked.yaml*) give blocked.yaml ;;
  "attestation verify"*) give proof "no attestations found" ;;
esac
exit 1
`;

function lock(t: TestContext, change: Record<string, string | undefined> = {}, script = "image/lock.sh") {
  const folder = mkdtempSync(join(tmpdir(), "lock-")), answers = join(folder, "answers"), programs = join(folder, "programs");
  t.after(() => rmSync(folder, { recursive: true }));
  mkdirSync(answers); mkdirSync(programs);
  writeFileSync(join(programs, "gh"), GH); chmodSync(join(programs, "gh"), 0o755);
  for (const [name, text] of Object.entries({ Dockerfile: DOCKERFILE, "card.yaml": CARD, "blocked.yaml": "# nothing\n", proof: proof("java-25", "base"), ...change })) if (text !== undefined) writeFileSync(join(answers, name), text);
  // The image itself is not there, so whoever comes as far as the second half is stopped by the registry, and says something else than here.
  const ran = spawnSync("bash", [join(HOME, script)], {
    cwd: folder, encoding: "utf8",
    env: { PATH: [programs, process.env["PATH"]].join(delimiter), ANSWERS: answers, GITHUB_REPOSITORY: "pavedroads/refunds", GITHUB_SHA: "abc123", FOLDER: ".", NAME: "not an image", DIGEST },
  });
  return { status: ran.status, says: ran.stdout + ran.stderr, asked: existsSync(join(answers, "asked")) ? readFileSync(join(answers, "asked"), "utf8") : "" };
}

describe("first our signature on the base", () => {
  it("goes on with a base of ours, and asked for exactly the workflow that copies, on main", t => {
    const { says, asked } = lock(t);
    assert.match(says, /"ghcr\.io\/pavedroads\/not an image" is not an image of ours/);
    assert.match(asked, new RegExp(`attestation verify oci://ghcr\\.io/pavedroads/images/java-25@${DIGEST} --bundle-from-oci --owner pavedroads --deny-self-hosted-runners --cert-identity https://github\\.com/pavedroads/images/\\.github/workflows/copy\\.yml@refs/heads/main --predicate-type https://pavedroads\\.dev/evidence/copy/v1 `));
  });
  for (const [what, change, says] of [
    ["A strange base under our name", { proof: undefined }, /Our signature is missing on the base java-25@sha256:b/],
    ["a tool of ours under the name of a base", { proof: proof("syft", "tool") }, /but not as the base java-25/],
    ["another base of ours under this name", { proof: proof("debian-13", "base") }, /but not as the base java-25/],
    ["an image that we copied, but not to build on", { proof: proof("java-25", "as-is") }, /but not as the base java-25/],
    ["no statement at all", { proof: "[]" }, /but not as the base java-25/],
    ["a base that left the list", { "card.yaml": undefined }, /java-25 is not on our list \(SEC-10\)/],
    ["a base that is a tool now", { "card.yaml": CARD.replace("use: base", "use: tool") }, /not to build on/],
    ["a base past its end", { "card.yaml": CARD.replace("2099-09", "2026-11") }, /ended in 2026-11/],
    ["a day that Security blocked", { "blocked.yaml": `- ${DIGEST}   # R-1200\n` }, /Security blocked/],
    ["a Dockerfile with a base from the web", { Dockerfile: DOCKERFILE.replace(/^FROM .*/, "FROM node:26") }, /Dockerfile line 1/],
    ["no answer to the question what is blocked", { "blocked.yaml": undefined }, /HTTP 404/],
    ["GitHub does not answer", { silent: "" }, /HTTP 503/],
  ] as [string, Record<string, string | undefined>, RegExp][]) it(`signs nothing: ${what}`, t => {
    const ran = lock(t, change);
    assert.notEqual(ran.status, 0);
    assert.match(ran.says, says);
    assert.ok(!ran.says.includes("not an image of ours"), "it went on to the second half");
  });
  it("does not blame the Dockerfile when GitHub gives no answer", t => assert.ok(!/is not on our list/.test(lock(t, { silent: "" }).says)));
});
