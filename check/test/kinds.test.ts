import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { readCompany, Unreadable } from "@pavedroads/specs";
import { print } from "../finding.ts";
import { checkKinds } from "../kinds.ts";

const company = readCompany(join(dirname(fileURLToPath(import.meta.resolve("@pavedroads/specs"))), "company"));
const refunds = company["refunds/app.yaml"]!;

function folderWith(t: TestContext, files: Record<string, string>): string {
  const folder = mkdtempSync(join(tmpdir(), "kinds-"));
  t.after(() => rmSync(folder, { recursive: true }));
  for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), text); }
  return folder;
}

describe("our kinds of file", () => {
  it("lets the example company through", async t =>
    assert.deepEqual((await checkKinds(folderWith(t, { "app.yaml": refunds }), "refunds", async () => company)).found, []));
  it("names the line of a mistake that this change adds, and the page behind it", async t => {
    const at = refunds.split("\n").findIndex(l => l.startsWith("tier:")) + 1;
    const { found } = await checkKinds(folderWith(t, { "app.yaml": refunds.replace(/^tier:.*$/m, "tier: huge") }), "refunds", async () => company);
    assert.deepEqual(found.map(f => [f.file, f.line]), [["app.yaml", at]]);
    assert.match(found[0]!.says, /tier/);
    assert.match(print(found[0]!, true), new RegExp(`^::error file=app\\.yaml,line=${at},title=Not as this kind of file is written::app\\.yaml:${at}: .*https://`));
  });
  it("only shows what was wrong before", async t => {
    const wrong = refunds.replace(/^tier:.*$/m, "tier: huge");
    const { found, notes } = await checkKinds(folderWith(t, { "app.yaml": wrong }), "refunds", async () => ({ ...company, "refunds/app.yaml": wrong }));
    assert.deepEqual(found, []);
    assert.match(notes.join("\n"), /app\.yaml line \d+: This was wrong before/);
  });
  it("leaves starter code and examples alone", async t =>
    assert.deepEqual((await checkKinds(folderWith(t, { "start/node/types/api/app.yaml": refunds.replace(/^tier:.*$/m, "tier: starter-tier") }), "golden-paths", async () => company)).found, []));
  it("asks nobody when there is no such file", async t =>
    assert.deepEqual(await checkKinds(folderWith(t, { "README.md": "hello" }), "specs", async () => { throw new Error("asked"); }), { found: [], notes: [] }));
  it("never says fine when GitHub does not answer", async t => {
    await assert.rejects(checkKinds(folderWith(t, { "app.yaml": refunds }), "refunds", async () => { throw new Unreadable("GitHub did not answer"); }), Unreadable);
  });
});
