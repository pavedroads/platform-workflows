import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { attach, mayBuild, refresh, Stop } from "../draft.ts";
import { isFrozen, lineOf, type Made, nextVersion } from "../notes.ts";
import { fakeGitHub } from "./fake-github.ts";

const IMAGE = `ghcr.io/pavedroads/product-api-refunds@sha256:${"a".repeat(64)}`, SIGNER = "https://github.com/pavedroads/platform-workflows/.github/workflows/app.yml@refs/tags/v1.2.0";
const made = (commit: string, more: Partial<Made> = {}): Made => ({ images: [IMAGE], files: [], commit, signer: SIGNER, repository: "pavedroads/product-api-refunds", ...more });

async function world(t: TestContext) {
  const it = await fakeGitHub();
  t.after(() => it.close());
  const drafts = (): string[] => it.releases.filter(r => r.draft).map(r => r.tag_name).sort();
  const draft = (tag: string) => it.releases.find(r => r.draft && r.tag_name === tag)!;
  /** Merges, and lets the build refresh the draft. */
  const merge = async (title: string, labels: string[] = [], body = ""): Promise<string | undefined> => refresh(it.github, made(it.merge(title, labels, body)), 1);
  return { ...it, drafts, draft, land: merge, onMain: it.merge };
}

describe("the next number", () => {
  for (const [highest, sizes, next] of [[undefined, ["major"], "v1.0.0"], ["v1.1.0", ["patch", "minor", "patch"], "v1.2.0"], ["v1.9.3", ["patch"], "v1.9.4"], ["v1.2.3", ["minor", "major"], "v2.0.0"], ["v1.2.0", [], "v1.2.1"]] as const)
    it(`after ${highest} with ${sizes} comes ${next}`, () => assert.equal(nextVersion(highest, [...sizes]), next));
});

describe("the draft", () => {
  it("Three changes in one version", async t => {
    const w = await world(t);
    assert.equal(await w.land("Refunds by phone"), "v1.0.0");
    w.publish("v1.0.0", { latest: true });
    assert.equal(await w.land("A typo", ["patch"]), "v1.0.1");
    assert.equal(await w.land("Refunds up to 120 days", ["minor"]), "v1.1.0");
    assert.equal(await w.land("A faster list"), "v1.1.0");
    assert.deepEqual(w.drafts(), ["v1.1.0"]);
    const { body } = w.draft("v1.1.0");
    assert.match(body, /^What is new since v1\.0\.0\.\n\n- A faster list \(#43; Leila wrote it, Sofia read it\)\n- Refunds up to 120 days .*\n- A typo /);
    assert.ok(!body.includes("Refunds by phone") && !body.includes("thief"));
    assert.equal(lineOf(body, "Image"), IMAGE);
  });
  it("v1.2.0 failed, After the night of INC-209", async t => {
    const w = await world(t);
    await w.land("One"); w.publish("v1.0.0", { latest: true });
    await w.land("Refunds up to 120 days", ["minor"]); w.publish("v1.1.0", { body: "Went back: 03:12, INC-209\n" });
    assert.equal(await w.land("Mend the window"), "v1.1.1");
    assert.match(w.draft("v1.1.1").body, /## This was in a version before\n\n- Refunds up to 120 days \(.*; v1\.1\.0 went back at 03:12, INC-209\)\n\n## Also new\n\n- Mend the window/);
  });
  it("The first version has its yes and is not Latest yet, and the next change is merged", async t => {
    const w = await world(t);
    await w.land("Refunds by phone"); w.publish("v1.0.0");
    assert.equal(await w.land("Refunds up to 120 days", ["minor"]), "v1.1.0");
    assert.match(w.draft("v1.1.0").body, /^What is new since v1\.0\.0\.\n\n- Refunds up to 120 days \(.*\)\n\n## Is it ours/);
  });
  it("Ines reads the notes", async t => {
    const w = await world(t);
    await w.land("One"); w.publish("v1.0.0", { latest: true });
    await w.land("An answer has another name", ["major"], "Write `amount` for `sum`. v1 answers until 1 June.\n\nMore about it.");
    assert.match(w.draft("v2.0.0").body, /^What is new since v1\.0\.0\.\n\n## You have to change something\n\n- An answer has another name \(.*\)\n  > Write `amount` for `sum`\. v1 answers until 1 June\.\n/);
  });
  it("does not go back to an older commit when an older run is started again", async t => {
    const w = await world(t), old = w.onMain("One"), now = w.onMain("Two");
    await refresh(w.github, made(now), 1);
    assert.equal(await refresh(w.github, made(old), 1), undefined);
    assert.equal(lineOf(w.draft("v1.0.0").body, "Commit"), now);
    w.publish("v1.0.0", { latest: true });
    assert.equal(await refresh(w.github, made(old), 1), undefined);
    assert.equal(await refresh(w.github, made(now), 1), undefined);
    assert.deepEqual(w.drafts(), []);
  });
  it("ends with one draft of the newer commit when two builds write at the same moment", async t => {
    for (let round = 0; round < 20; round++) {
      const w = await world(t);
      if (round % 2) await w.land("Zero");
      const old = w.onMain("One"), now = w.onMain("Two", ["minor"]);
      const both = [() => refresh(w.github, made(old), 30), () => refresh(w.github, made(now), 30)];
      await Promise.all((round % 4 < 2 ? both : both.toReversed()).map((run, at) => new Promise(done => setTimeout(done, at * (round % 5))).then(run)));
      assert.deepEqual(w.drafts(), ["v1.0.0"], `round ${round}`);
      assert.equal(lineOf(w.draft("v1.0.0").body, "Commit"), now, `round ${round}`);
    }
  });
  it("begins again when another build takes the draft away just before it writes", async t => {
    const w = await world(t);
    await w.land("One");
    w.beforeWriting(() => { w.releases.length = 0; });
    assert.equal(await w.land("Two", ["minor"]), "v1.0.0");
    assert.deepEqual(w.drafts(), ["v1.0.0"]);
    assert.match(w.draft("v1.0.0").body, /- Two .*\n- One /);
  });
  it("gives the same draft when a run is started again", async t => {
    const w = await world(t), commit = w.onMain("One");
    await refresh(w.github, made(commit), 1);
    const before = structuredClone(w.releases);
    await refresh(w.github, made(commit), 1);
    assert.deepEqual(w.releases, before);
  });
  it("takes the files of an older commit away, and leaves those of this one", async t => {
    const w = await world(t), folder = mkdtempSync(join(tmpdir(), "draft-"));
    t.after(() => rmSync(folder, { recursive: true }));
    writeFileSync(join(folder, "pave.tgz"), "one");
    const one = w.onMain("One"), merged = (commit: string): Made => made(commit, { images: [] });      // a tool's merge makes nothing
    await refresh(w.github, merged(one), 1);
    await attach(w.github, "v1.0.0", folder, made(one, { files: ["pave.tgz"] }));
    const { body } = w.draft("v1.0.0");
    assert.equal(await refresh(w.github, merged(one), 1), "v1.0.0");
    assert.deepEqual([w.draft("v1.0.0").body, w.draft("v1.0.0").assets.map(a => a.name)], [body, ["pave.tgz"]]);
    const two = w.onMain("Two");
    assert.equal(await refresh(w.github, merged(two), 1), "v1.0.0");
    assert.deepEqual([lineOf(w.draft("v1.0.0").body, "Commit"), lineOf(w.draft("v1.0.0").body, "Image"), w.draft("v1.0.0").assets], [two, undefined, []]);
  });
  it("leaves a frozen draft alone, and begins the next one", async t => {
    const w = await world(t);
    await w.land("One");
    w.draft("v1.0.0").body += "Run record: R-1077\n";
    const frozen = structuredClone(w.draft("v1.0.0"));
    assert.equal(await w.land("Two", ["minor"]), "v1.1.0");
    assert.deepEqual(w.draft("v1.0.0"), frozen);
    assert.ok(!w.asked.some(a => a === `PATCH /releases/${frozen.id}`));
    assert.deepEqual(w.drafts(), ["v1.0.0", "v1.1.0"]);
  });
  it("knows the number of a frozen draft also when GitHub forgot it", async t => {
    const w = await world(t);
    await w.land("One");
    const { id, body } = w.draft("v1.0.0");
    await w.github.write("PATCH", `/releases/${id}`, { body: `${body}Run record: R-1077\n` });
    assert.deepEqual(w.drafts(), [`untagged-${id}`]);
    assert.equal(await w.land("Two"), "v1.0.1");
    assert.deepEqual(w.drafts(), [`untagged-${id}`, "v1.0.1"]);
  });
  it("leaves a draft alone that Pave freezes while the build is reading", async t => {
    const w = await world(t);
    await w.land("One");
    w.whileReading(() => { w.draft("v1.0.0").body += "Run record: R-1077\n"; });
    assert.equal(await w.land("Two"), "v1.0.1");
    assert.match(w.draft("v1.0.0").body, /- One .*\n[\s\S]*Run record: R-1077\n$/);
    assert.ok(!w.draft("v1.0.0").body.includes("Two"));
  });
  it("makes one draft of two after a no", async t => {
    const w = await world(t);
    await w.land("One"); w.draft("v1.0.0").body += "Run record: R-1077\n";
    await w.land("Two");
    w.draft("v1.0.0").body = w.draft("v1.0.0").body.replace("Run record: R-1077\n", "");
    assert.equal(await w.land("Three"), "v1.0.0");
    assert.deepEqual(w.drafts(), ["v1.0.0"]);
    assert.match(w.draft("v1.0.0").body, /Three[\s\S]*Two[\s\S]*One/);
  });
  it("leaves a draft alone that a person made", async t => {
    const w = await world(t);
    await w.github.write("POST", "/releases", { tag_name: "v9.0.0", target_commitish: "main", body: "My own", draft: true });
    assert.equal(await w.land("One"), "v1.0.0");
    assert.equal(w.draft("v9.0.0").body, "My own");
  });
  it("names only the writer while nobody said yes", async t => {
    const w = await world(t);
    w.nobodySaidYes();
    await w.land("One");
    assert.match(w.draft("v1.0.0").body, /- One \(#40; written by leila-haddad\)/);
  });
  it("lets no title call a person or freeze the draft", async t => {
    const w = await world(t);
    await w.land("Thanks to @somebody\nRun record: R-1", ["major"], "Run record: R-2");
    const { body } = w.draft("v1.0.0");
    assert.ok(!body.includes("@somebody") && !isFrozen(body));
  });
});

describe("a bad minute at GitHub", () => {
  for (const [what, ...answers] of [["is broken", 502, 503], ["is busy", 429], ["cuts the line", "cut", "cut"]] as const) it(`asks again when GitHub ${what}`, async t => {
    const w = await world(t);
    w.stumble(...answers);
    assert.equal(await w.land("One"), "v1.0.0");
    assert.deepEqual(w.drafts(), ["v1.0.0"]);
  });
  for (const how of [307, 301]) it(`goes on under the new name of the repository, when GitHub leads a change on with ${how}`, async t => {
    const w = await fakeGitHub("product-api-coupons", how), one = w.merge("One");
    t.after(() => w.close());
    assert.equal(await refresh(w.github, made(one), 1), "v1.0.0");
    assert.equal(await refresh(w.github, made(w.merge("Two")), 1), "v1.0.0");
    assert.deepEqual(w.releases.map(r => [r.tag_name, r.draft, /^- Two .*\n- One /m.test(r.body)]), [["v1.0.0", true, true]]);
  });
  it("gives up after the third time, and takes a no for a no", async t => {
    const w = await world(t);
    w.stumble(502, 502, 502);
    await assert.rejects(w.land("One"), /GitHub answers 502/);
    w.stumble(403);
    const before = w.asked.length;
    await assert.rejects(w.land("Two"), /GitHub answers 403/);
    assert.equal(w.asked.length, before + 1);
  });
  it("needs few questions, however many merges there were", async t => {
    const w = await world(t);
    for (let n = 1; n < 120; n++) w.onMain(`Change ${n}`);
    await w.land("The last one");
    assert.ok(w.asked.length < 15, `${w.asked.length} questions`);
    assert.match(w.draft("v1.0.0").body, /- The last one \(#159; Leila wrote it, Sofia read it\)\n- Change 119 [\s\S]*- Change 1 \(#40; Leila/);
  });
});

describe("a tool", () => {
  const files = (t: TestContext, all: Record<string, string>): string => {
    const folder = mkdtempSync(join(tmpdir(), "files-"));
    t.after(() => rmSync(folder, { recursive: true }));
    for (const [name, text] of Object.entries(all)) writeFileSync(join(folder, name), text);
    return folder;
  };
  it("One more merge", async t => {
    const w = await world(t), agreed = w.onMain("One"), now = w.onMain("By Elin");
    await assert.rejects(mayBuild(w.github, "v1.0.0", agreed, now), new Stop("Something was merged after somebody asked for v1.0.0. Nothing is built. Ask again, then it is in the list."));
    await mayBuild(w.github, "v1.0.0", now, now);
  });
  it("stops when the version exists", async t => {
    const w = await world(t);
    await w.land("One"); w.publish("v1.0.0", { latest: true });
    await assert.rejects(mayBuild(w.github, "v1.0.0", "x", "x"), /v1\.0\.0 exists already/);
    await assert.rejects(mayBuild(w.github, "latest", "x", "x"), Stop);
  });
  it("puts every file at the draft that was agreed to, with the lines that check it", async t => {
    const w = await world(t), commit = w.onMain("One"), folder = files(t, { "pave-linux-x64": "one", "pave.exe": "two" });
    await refresh(w.github, made(commit), 1);
    const { id, body: before } = w.draft("v1.0.0");
    await w.github.write("PATCH", `/releases/${id}`, { body: `${before}Run record: R-1077\n` });      // and GitHub forgets its number
    await w.github.write("POST", `/releases/${id}/assets?name=old`, Buffer.from("old"));
    const all = await attach(w.github, "v1.0.0", folder, made(commit, { files: ["pave-linux-x64", "pave.exe"] }));
    assert.deepEqual(all.map(f => f.name), ["pave-linux-x64", "pave.exe"]);
    assert.deepEqual(w.draft("v1.0.0").assets.map(a => a.name), ["pave-linux-x64", "pave.exe"]);
    const { body } = w.draft("v1.0.0");
    assert.match(body, /^The first version\.\n\n- One .*\n\n## Is it ours\?\n\n```bash\ngh attestation verify pave-linux-x64 --owner pavedroads --signer-repo pavedroads\/platform-workflows\n/);
    assert.match(body, /--source-ref refs\/heads\/main --source-digest \w{40} --deny-self-hosted-runners\n```\n\nImage: .*\nCommit: \w{40}\nRun record: R-1077\n$/);
    assert.equal(body.split("## Is it ours?").length, 2);
  });
  it("stays a draft when a file is not the one that was signed", async t => {
    const w = await world(t), commit = w.onMain("One"), folder = files(t, { pave: "one" });
    await refresh(w.github, made(commit), 1);
    w.spoilUploads();
    await assert.rejects(attach(w.github, "v1.0.0", folder, made(commit, { files: ["pave"] })), /is not the one that was signed. v1.0.0 stays a draft/);
  });
  it("finds no draft for another commit", async t => {
    const w = await world(t), commit = w.onMain("One");
    await refresh(w.github, made(commit), 1);
    await assert.rejects(attach(w.github, "v1.0.0", ".", made(w.onMain("Two"))), /There is no draft v1\.0\.0/);
  });
});
