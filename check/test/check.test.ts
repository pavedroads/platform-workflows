// Every private thing here is put together while the test runs, so that none of them stands in this file.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { dirname, join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { checkRepository } from "../check.ts";
import type { Versions } from "../workflow-files.ts";
import { makeRepository } from "./repository.ts";

const CHECKOUT = "3d3c42e5aac5ba805825da76410c181273ba90b1", OTHER = "a".repeat(40);
const versions: Versions = repository => repository === "actions/checkout" ? new Map([["v7", CHECKOUT], ["v7.0.0", OTHER], ["v7.0.1", CHECKOUT]]) : new Map();
const ADDRESS = ["192", "168", "7", "31"].join("."), MAIL = ["somebody", "mail-of-somebody.net"].join("@"), MACHINE = ["box", "tail1234", "ts", "net"].join(".");
const TOKEN = "ghp_" + "Ab3".repeat(12);
const KEY = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString();

const workflow = (more: Record<string, string> = {}): string => {
  const w = { on: "pull_request", permissions: "{}", uses: `actions/checkout@${CHECKOUT} # v7.0.1`, with: "{persist-credentials: false}", run: "npm test", machine: "ubuntu-26.04", timeout: "5", ...more };
  return `name: ci\non: ${w.on}\npermissions: ${w.permissions}\njobs:\n  test:\n    runs-on: ${w.machine}\n    timeout-minutes: ${w.timeout}\n    steps:\n      - uses: ${w.uses}\n        with: ${w.with}\n      - run: ${w.run}\n`;
};

/** What the check says about one change on top of a first commit. */
function look(t: TestContext, files: Record<string, string | Buffer | null>, message?: string, mail?: string) {
  const { folder, commit, first } = makeRepository(t);
  const id = commit(files, message, mail);
  return { ...checkRepository(folder, `${first}..${id}`, versions, () => true), id, folder, first };
}

describe("nothing private in public", () => {
  it("An address slips in", t => {
    const { found } = look(t, { "door.cfg": `one\nserver ${ADDRESS}:22\n` });
    assert.deepEqual(found.map(f => [f.file, f.line]), [["door.cfg", 2]]);
    assert.match(found[0]!.says, /address of a private network.*could read it from the moment it was pushed/);
  });

  for (const [name, text] of Object.entries({
    "a private key": KEY, "a private key in one line": JSON.stringify(KEY), "a token of GitHub": `token: ${TOKEN}`, "a personal e-mail address": `Ask ${MAIL}`,
    "a machine in a private network": `ssh ${MACHINE}`, "an address of a private network, version 6": `host ${["fd7a", "115c", "a1e0", "", "5"].join(":")}`,
    "a key of a private network": "tskey-" + "auth-abc123DEF456-xyz789", "a signed pass": ["eyJhbGciOiJFZERTQSJ9", "eyJzdWIiOiJzb21lYm9keSJ9", "c2lnbmF0dXJlLXNpZ25hdHVyZQ"].join("."),
    "a password in an address": ["https://user:secret", "db.mail-of-somebody.net/x"].join("@"),
  })) it(`refuses ${name}`, t => assert.equal(look(t, { "notes.txt": `first\n${text}\n` }).found[0]?.line, 2));

  for (const [name, text] of Object.entries({
    "the addresses of the demo": "198.18.1.4 127.0.0.1 10.213.7.3 10.43.0.1 172.17.0.1 pavedroads.localhost store.pavedroads.internal",
    "whole ranges in a wall": `10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, ${["100", "64", "0", "0/10"].join(".")}, fc00::/7, fe80::/10, 169.254.169.254`,
    "invented people": "leila@pavedroads.example, sofia.marques@pavedroads.dev, a@b.test",
    "GitHub's own addresses": "git@github.com noreply@github.com 12+a@users.noreply.github.com 49699333+dependabot[bot]@users.noreply.github.com support@github.com",
    "accounts of machines and names of files": "keyless@distroless.iam.gserviceaccount.com icon@2x.png getty@tty1.service actions/checkout@v7.0.1 @types/node@26.6.12",
    "versions, numbers and drawings": `v10.2.3 1.3.6.1.4.1.57264.1.8 <path d="M1 1 ${ADDRESS}"/>`,
    "the words of a key without a key": `if (text.includes("${KEY.split("\n")[0]}")) refuse();`,
  })) it(`lets ${name} through`, t => assert.deepEqual(look(t, { "notes.txt": text }).found, []));

  it("looks into a file that is not text", t => assert.equal(look(t, { "photo.bin": Buffer.concat([Buffer.alloc(300), Buffer.from(`Author: ${MAIL}`), Buffer.alloc(30)]) }).found.length, 1));
  it("looks at names of files, and does not repeat them", t => {
    const { found } = look(t, { [`notes/${ADDRESS}/a.txt`]: "hello" });
    assert.deepEqual(found.map(f => f.file), ["notes/***/a.txt"]);
  });
  it("finds what a later commit took out again, and names the commit", t => {
    const { folder, commit, first } = makeRepository(t);
    const second = commit({ "a.txt": `one\ntwo\n${KEY}` }), third = commit({ "a.txt": "one\n" });
    const { found } = checkRepository(folder, `${first}..${third}`, versions, () => true);
    assert.deepEqual(found.map(f => [f.commit, f.file, f.line]), [[second, "a.txt", 3]]);
  });
  it("finds a private thing in the words of a commit", t => {
    const { found, id } = look(t, { "a.txt": "a" }, `Mend it\n\nSeen on ${ADDRESS}`);
    assert.deepEqual(found.map(f => f.commit), [id]);
  });
  it("finds a personal e-mail address behind a commit", t => {
    const { found, id } = look(t, { "a.txt": "a" }, "A change", MAIL);
    assert.deepEqual(found.map(f => f.commit), [id]);
    assert.match(found[0]!.says, /Keep my email addresses private/);
  });
  it("reads a long line fast", t => {
    const begin = performance.now();
    assert.deepEqual(look(t, { "long.txt": "a".repeat(3_000_000) + " " + "a.b-".repeat(500_000) }).found, []);
    assert.ok(performance.now() - begin < 5000);
  });
});

describe("workflow files", () => {
  const title = (t: TestContext, text: string): string[] => look(t, { ".github/workflows/ci.yml": text }).found.map(f => f.title);

  it("Nothing is built here", t => {
    const { found } = look(t, { ".github/workflows/ci.yml": workflow({ uses: "actions/checkout@v7" }) });
    assert.deepEqual(found.map(f => f.line), [9]);
    assert.ok(found[0]!.says.includes(`Write: actions/checkout@${CHECKOUT} # v7.0.1`));
  });
  it("lets a right one through", t => assert.deepEqual(title(t, workflow()), []));
  it("lets the 13 lines of an app through", t => assert.deepEqual(title(t, `name: ci
on:
  pull_request:
  push: {branches: [main]}
jobs:
  app:
    uses: pavedroads/platform-workflows/.github/workflows/app.yml@v1.0.0
    permissions:
      contents: write        # the draft release
      packages: write        # the image
      id-token: write        # the signature
      attestations: write    # the proof
      artifact-metadata: write
`), []));

  for (const start of ["pull_request_target", "issue_comment", "issues", "workflow_run", "[push, issue_comment]", "{push: {}, pull_request_target: {types: [opened]}}", "discussion_comment", "fork"])
    it(`refuses the start ${start}`, t => assert.deepEqual(title(t, workflow({ on: start })), ["A start that is not allowed"]));

  for (const [what, more, says] of [
    ["an action of strangers", { uses: `somebody/thing@${OTHER} # v1.0.0` }, "An action of strangers"],
    ["a commit without its version", { uses: `actions/checkout@${CHECKOUT}` }, "An action without its version"],
    ["a commit of somebody's copy", { uses: `actions/checkout@${"b".repeat(40)} # v7.0.1` }, "A commit that is not this version"],
    ["a version that does not exist", { uses: `actions/checkout@${CHECKOUT} # v9.9.9` }, "A version that does not exist"],
    ["half a version", { uses: `actions/checkout@${CHECKOUT} # v7` }, "Half a version"],
    ["our own workflow from a branch", { uses: "pavedroads/platform-workflows/.github/workflows/app.yml@main" }, "Our own workflow without its version"],
    ["an image without its digest", { uses: "docker://alpine:3" }, "An image without its digest"],
    ["a token that stays in the folder", { with: "{fetch-depth: 0}" }, "The token stays in the folder"],
    ["somebody's words in a script", { run: "echo ${{ github.head_ref }}" }, "Somebody's words inside a script"],
    ["a machine of our own", { machine: "[self-hosted, linux]" }, "A machine of our own"],
    ["all rights at once", { permissions: "write-all" }, "Too many rights"],
    ["a link inside the file", { run: "&a npm test\n      - run: *a" }, "A link inside the file"],
    ["something that is not YAML", { run: "'" }, "A workflow that nobody can read"],
  ] as const) it(`refuses ${what}`, t => assert.deepEqual(title(t, workflow(more)), [says]));

  it("refuses whatever could skip our own check, and names it", t => {
    const call = (file: string, beside = ""): string => `on: {pull_request: }\npermissions: {}\njobs:\n  ours:\n    uses: ${file}\n    permissions: {contents: read}\n${beside}`;
    const version = "pavedroads/platform-workflows/.github/workflows/repository.yml@v1.0.0";
    for (const beside of ["if: false", "needs: other", "with: {quick: true}", "strategy: {matrix: {a: []}}"]) assert.deepEqual(title(t, call(version, `    ${beside}\n`)), ["Something stands beside our check"]);
    assert.deepEqual(title(t, call(version, "    name: our check\n")), []);
    assert.deepEqual(title(t, call("./.github/workflows/other.yml", "    if: false\n")), []);      // a file of their own is their own matter
  });
  it("refuses rights that nobody chose, and a job without an end", t =>
    assert.deepEqual(title(t, workflow().replace("permissions: {}\n", "").replace("    timeout-minutes: 5\n", "")), ["Rights that nobody chose", "A job without an end"]));
  it("looks into actions of our own too", t =>
    assert.deepEqual(look(t, { "tools/action.yml": "runs:\n  using: composite\n  steps:\n    - run: echo ${{ inputs.name }}\n      shell: bash\n" }).found.map(f => f.line), [4]));
  it("says so when GitHub can't be asked", t => {
    const { folder } = look(t, { ".github/workflows/ci.yml": workflow() });
    const { found, unknown } = checkRepository(folder, undefined, () => { throw new Error("no answer"); }, () => true);
    assert.deepEqual([found.length, unknown], [0, [".github/workflows/ci.yml: no answer"]]);
  });
});

describe("links", () => {
  const says = (t: TestContext, text: string): string[] => look(t, { "docs/a.md": text, "docs/b.md": "# One `thing`, and more\n\n## Twice\n\n## Twice\n", "docs/my file.md": "" }).found.map(f => `${f.line} ${f.says}`);
  it("lets right ones through", t => assert.deepEqual(says(t, `[a](b.md) [b](./b.md#one-thing-and-more) [c](../README.md) [d](/docs/b.md#twice-1) [e](<my file.md>) [f](my%20file.md)
[g](https://pavedroads.dev/x) [h](../../issues/new) [i](#here) ![j](../docs) [k]

\`[no](nowhere.md)\` <!-- [no](nowhere.md) -->

\`\`\`md
[no](nowhere.md)
\`\`\`

## Here
[k]: b.md
`), []));
  it("refuses one that leads nowhere", t => assert.match(says(t, "one\n\n[a](c.md)")[0]!, /^3 "c.md" leads nowhere/));
  it("refuses a part that is not on the page", t => assert.match(says(t, "[a](b.md#two)")[0]!, /^1 "b.md#two" leads to a part that is not on that page/));
  it("reads the starter code of a type where it will lie", t => {
    const files = { "start/node/docs/run.md": "# Run\n", "start/node/types/api/README.md": "[a](docs/run.md#run) [b](docs/no.md)", "start/node/types/api/src/api.ts": "" };
    assert.deepEqual(look(t, files).found.map(f => f.says.split(".md\"")[0]), ["\"docs/no"]);
  });
  it("refuses a picture and a line at the end", t => assert.equal(says(t, "![a](x.png)\n\n[b]: y.md\n").length, 2));
});

describe("openspec", () => {
  const requirement = (title: string, words: string): string => `### Requirement: ${title}\n\n${words}\n\n#### Scenario: Once\n\n- **WHEN** somebody tries\n- **THEN** it works\n`;
  const folder = (title: string, words = "It SHALL work well."): Record<string, string> => ({
    "openspec/config.yaml": "schema: spec-driven\n",
    "openspec/specs/one/spec.md": `# one\n\n## Purpose\n\nOne thing that everybody here can read, with enough words for the strict check.\n\n## Requirements\n\n${requirement("It works", "It SHALL work.")}`,
    "openspec/changes/mend/proposal.md": "# Proposal\n\n## Why\n\nBecause it has to work well, and nobody had written that down before.\n\n## What Changes\n\n- One thing\n",
    "openspec/changes/mend/tasks.md": "# Tasks\n\n- [ ] 1.1 Do it.\n",
    "openspec/changes/mend/specs/one/spec.md": `# Spec Delta\n\n## MODIFIED Requirements\n\n${requirement(title, words)}`,
  });
  it("lets a right change through", t => assert.deepEqual(look(t, folder("It works")).found, []));
  it("refuses a broken folder", t => assert.match(look(t, folder("It works", "It works well.")).found[0]!.says, /SHALL or MUST/));
  it("refuses what openspec only remarks: Archive would refuse", t => {
    const { found } = look(t, folder("It worked"));
    assert.deepEqual(found.map(f => f.file), ["openspec/changes/mend/specs/one/spec.md"]);
    assert.match(found[0]!.says, /Archive would refuse/);
  });
});

it("ends red with every finding and its line, and repeats no private thing in the log", t => {
  const { folder, first, id } = look(t, { "a.txt": `${KEY}\n${ADDRESS}\n${MAIL}\n${MACHINE}\n${TOKEN}`, [`${ADDRESS}.txt`]: "x" }, `See ${ADDRESS}`, MAIL);
  const ran = spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), "..", "check.ts"), folder, `${first}..${id}`], { encoding: "utf8", env: { PATH: process.env["PATH"], GITHUB_ACTIONS: "true" } });
  assert.equal(ran.status, 1);
  assert.match(ran.stdout, /::error file=a\.txt,line=1,title=Nothing private in public::a\.txt:1: Here stands a private key/);
  assert.match(ran.stdout, new RegExp(`commit ${id.slice(0, 9)}`));
  for (const secret of [KEY.split("\n")[1]!, ADDRESS, MAIL, MACHINE, TOKEN]) assert.ok(!(ran.stdout + ran.stderr).includes(secret));
});
