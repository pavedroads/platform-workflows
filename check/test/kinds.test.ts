import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { readCompany, Unreadable } from "@pavedroads/company-specs";
import { namesOf } from "@pavedroads/company-specs/words";
import { print } from "../finding.ts";
import { checkKinds } from "../kinds.ts";

const company = readCompany(join(dirname(fileURLToPath(import.meta.resolve("@pavedroads/company-specs"))), "company"));
const refunds = company["product-api-refunds/app.yaml"]!, list = "company-org/repositories.yaml";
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
    assert.deepEqual((await checkKinds(folderWith(t, { "app.yaml": refunds }), "product-api-refunds", async () => company)).found, []));
  it("names the line of a mistake that this change adds, and the page behind it", async t => {
    const at = refunds.split("\n").findIndex(l => l.startsWith("tier:")) + 1;
    const { found } = await checkKinds(folderWith(t, { "app.yaml": refunds.replace(/^tier:.*$/m, "tier: huge") }), "product-api-refunds", async () => company);
    assert.deepEqual(found.map(f => [f.file, f.line]), [["app.yaml", at]]);
    assert.match(found[0]!.says, /tier/);
    assert.match(print(found[0]!, true), new RegExp(`^::error file=app\\.yaml,line=${at},title=Not as this kind of file is written::app\\.yaml:${at}: .*https://`));
  });
  it("only shows what was wrong before", async t => {
    const wrong = refunds.replace(/^tier:.*$/m, "tier: huge");
    const { found, notes } = await checkKinds(folderWith(t, { "app.yaml": wrong }), "product-api-refunds", async () => ({ ...company, "product-api-refunds/app.yaml": wrong }));
    assert.deepEqual(found, []);
    assert.match(notes.join("\n"), /app\.yaml line \d+: This was wrong before/);
  });
  it("leaves starter code and examples alone", async t =>
    assert.deepEqual((await checkKinds(folderWith(t, { "start/node/types/api/app.yaml": refunds.replace(/^tier:.*$/m, "tier: starter-tier") }), "platform-archetypes", async () => company)).found, []));
  it("asks nobody when there is no such file", async t =>
    assert.deepEqual(await checkKinds(folderWith(t, { "README.md": "hello" }), "company-specs", async () => { throw new Error("asked"); }), { found: [], notes: [] }));
  it("A new app", async t => {
    const loyalty = "apiVersion: pavedroads.dev/v1\nkind: App\nname: loyalty\nowner: merchants\npurpose: Gives points for each purchase\ntier: low\ndata: internal\ncomponents:\n  api:\n    type: api\n";
    const look = (repository: string) => checkKinds(folderWith(t, { "app.yaml": loyalty }), repository, async () => ({ ...company, [list]: `${company[list]}product-api-loyalty: merchants\n` }));
    assert.deepEqual(await look("product-api-loyalty"), { found: [], notes: [] });
    const { found } = await look("loyalty");
    assert.deepEqual(found.map(f => [f.file, f.line]), [["app.yaml", 3]]);
    assert.match(found[0]!.says, /^company-org says loyalty lives in product-api-loyalty, and this repository is called loyalty\./);
  });
  it("A new name in the middle of a build", async t => {
    // For a minute company-org says the new name, and everything of the app still lies under the old one. These names go when nothing in production was signed under them any more.
    const [name, old] = namesOf("product-api-payments") as [string, string], line = `${name}: {team: checkout, was: ${old}}`, ofPayments = /^product-api-payments: .*$/m;
    const now: Record<string, string> = { ...company, [list]: company[list]!.replace(ofPayments, line) };
    const { [`${name}/app.yaml`]: payments, ...others } = now, between = { ...others, [`${old}/app.yaml`]: payments! };
    assert.ok(now[list]!.includes(`\n${line}\n`));
    for (const main of [between, now]) for (const repository of [old, name])
      assert.deepEqual(await checkKinds(folderWith(t, { "app.yaml": payments!.replace(/^purpose: .*$/m, "purpose: Says it in other words") }), repository, async () => main), { found: [], notes: [] }, repository);
    // The change in company-org that brings it about: refused without the old name, and right with it.
    const before = { ...between, [list]: company[list]!.replace(ofPayments, `${old}: checkout`) }, inCompanyOrg = (text: string) => checkKinds(folderWith(t, { ...own(before, "company-org"), "repositories.yaml": text }), "company-org", async () => before);
    assert.deepEqual((await inCompanyOrg(now[list]!)).found, []);
    assert.match((await inCompanyOrg(company[list]!)).found.map(f => f.says).join("\n"), /^product-api-payments: say what it was called before\./);
  });
  it("never says fine when GitHub does not answer", async t => {
    await assert.rejects(checkKinds(folderWith(t, { "app.yaml": refunds }), "product-api-refunds", async () => { throw new Unreadable("GitHub did not answer"); }), Unreadable);
  });
});
