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
const refunds = company["app-api-refunds/app.yaml"]!, list = "org/repositories.yaml";
/** What lies in one repository of the company, as its own folder has it. */
const own = (files: Record<string, string>, name: string) => Object.fromEntries(Object.entries(files).filter(([file]) => file.startsWith(`${name}/`)).map(([file, text]) => [file.slice(name.length + 1), text]));

function folderWith(t: TestContext, files: Record<string, string>): string {
  const folder = mkdtempSync(join(tmpdir(), "kinds-"));
  t.after(() => rmSync(folder, { recursive: true }));
  for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), text); }
  return folder;
}

describe("our kinds of file", () => {
  it("lets the example company through", async t =>
    assert.deepEqual((await checkKinds(folderWith(t, { "app.yaml": refunds }), "app-api-refunds", async () => company)).found, []));
  it("names the line of a mistake that this change adds, and the page behind it", async t => {
    const at = refunds.split("\n").findIndex(l => l.startsWith("tier:")) + 1;
    const { found } = await checkKinds(folderWith(t, { "app.yaml": refunds.replace(/^tier:.*$/m, "tier: huge") }), "app-api-refunds", async () => company);
    assert.deepEqual(found.map(f => [f.file, f.line]), [["app.yaml", at]]);
    assert.match(found[0]!.says, /tier/);
    assert.match(print(found[0]!, true), new RegExp(`^::error file=app\\.yaml,line=${at},title=Not as this kind of file is written::app\\.yaml:${at}: .*https://`));
  });
  it("only shows what was wrong before", async t => {
    const wrong = refunds.replace(/^tier:.*$/m, "tier: huge");
    const { found, notes } = await checkKinds(folderWith(t, { "app.yaml": wrong }), "app-api-refunds", async () => ({ ...company, "app-api-refunds/app.yaml": wrong }));
    assert.deepEqual(found, []);
    assert.match(notes.join("\n"), /app\.yaml line \d+: This was wrong before/);
  });
  it("leaves starter code and examples alone", async t =>
    assert.deepEqual((await checkKinds(folderWith(t, { "start/node/types/api/app.yaml": refunds.replace(/^tier:.*$/m, "tier: starter-tier") }), "platform-golden-paths", async () => company)).found, []));
  it("asks nobody when there is no such file", async t =>
    assert.deepEqual(await checkKinds(folderWith(t, { "README.md": "hello" }), "specs", async () => { throw new Error("asked"); }), { found: [], notes: [] }));
  it("A new app", async t => {
    const loyalty = "apiVersion: pavedroads.dev/v1\nkind: App\nname: loyalty\nowner: merchants\npurpose: Gives points for each purchase\ntier: low\ndata: internal\ncomponents:\n  api:\n    type: api\n";
    const look = (repository: string) => checkKinds(folderWith(t, { "app.yaml": loyalty }), repository, async () => ({ ...company, [list]: `${company[list]}app-api-loyalty: merchants\n` }));
    assert.deepEqual(await look("app-api-loyalty"), { found: [], notes: [] });
    const { found } = await look("loyalty");
    assert.deepEqual(found.map(f => [f.file, f.line]), [["app.yaml", 3]]);
    assert.match(found[0]!.says, /^org says loyalty lives in app-api-loyalty, and this repository is called loyalty\./);
  });
  it("A new name in the middle of a build", async t => {
    // For a minute org says the new name, and everything of the app still lies under the old one.
    const { "app-api-payments/app.yaml": payments, ...others } = company, between = { ...others, "payments/app.yaml": payments! };
    assert.match(company[list]!, /^app-api-payments: \{team: checkout, was: payments\}$/m);
    for (const main of [between, company]) for (const repository of ["payments", "app-api-payments"])
      assert.deepEqual(await checkKinds(folderWith(t, { "app.yaml": payments!.replace(/^purpose: .*$/m, "purpose: Says it in other words") }), repository, async () => main), { found: [], notes: [] }, repository);
    // The change in org that brings it about: refused without the old name, and right with it.
    const before = { ...between, [list]: company[list]!.replace(/^app-api-payments: .*$/m, "payments: checkout") }, inOrg = (text: string) => checkKinds(folderWith(t, { ...own(before, "org"), "repositories.yaml": text }), "org", async () => before);
    assert.deepEqual((await inOrg(company[list]!)).found, []);
    assert.match((await inOrg(company[list]!.replace(", was: payments", ""))).found.map(f => f.says).join("\n"), /^app-api-payments: say what it was called before\./);
  });
  it("never says fine when GitHub does not answer", async t => {
    await assert.rejects(checkKinds(folderWith(t, { "app.yaml": refunds }), "app-api-refunds", async () => { throw new Unreadable("GitHub did not answer"); }), Unreadable);
  });
});
