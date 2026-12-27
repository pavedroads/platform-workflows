import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { checkPins, commitsAt, namesPackages } from "../pins.ts";

/** GitHub, played by a folder: `company-specs` with two commits on main, and one more on a branch. A stranger's copy has a commit that only it knows. */
function github(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), "github-"));
  t.after(() => rmSync(home, { recursive: true }));
  const git = (at: string, ...words: string[]): string => execFileSync("git", ["-C", join(home, at), "-c", "user.name=x", "-c", "user.email=x@users.noreply.github.com", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...words], { encoding: "utf8" }).trim();
  const commit = (at: string, says: string): string => { git(at, "commit", "-q", "--allow-empty", "-m", says); return git(at, "rev-parse", "HEAD"); };
  mkdirSync(join(home, "company-specs")); git("company-specs", "init", "-q", "-b", "main");
  const old = commit("company-specs", "One"), now = commit("company-specs", "Two");
  execFileSync("git", ["clone", "-q", join(home, "company-specs"), join(home, "copy")]);
  const strange = commit("copy", "Somebody else's check");
  git("company-specs", "checkout", "-q", "-b", "idea"); const idea = commit("company-specs", "Not read by anybody"); git("company-specs", "checkout", "-q", "main");
  git("company-specs", "config", "uploadpack.allowFilter", "true");
  const onMain = commitsAt(pathToFileURL(home).href);
  t.after(onMain.done);
  return { old, now, strange, idea, onMain };
}
const packages = (from: string, name = "@pavedroads/company-specs"): string => JSON.stringify({ name: "refunds", dependencies: { yaml: "2.9.1", [name]: from } }, null, 2);
const lock = (from: string): string => JSON.stringify({ name: "refunds", packages: { "": { dependencies: { "@pavedroads/company-specs": "github:pavedroads/company-specs#main" } }, "node_modules/@pavedroads/company-specs": { resolved: from }, "node_modules/yaml": { resolved: "https://registry.npmjs.org/yaml/-/yaml-2.9.1.tgz" } } }, null, 2);

describe("a package of ours", () => {
  it("comes from main, the newest commit or an older one", t => {
    const { old, now, onMain } = github(t);
    for (const commit of [old, now]) {
      assert.deepEqual(checkPins("package.json", packages(`github:pavedroads/company-specs#${commit}`), onMain), []);
      assert.deepEqual(checkPins("package-lock.json", lock(`git+ssh://git@github.com/pavedroads/company-specs.git#${commit}`).replace("#main", `#${commit}`), onMain), []);
    }
  });
  it("is refused when its commit comes from a stranger's copy or from a branch, in either file", t => {
    const { now, strange, idea, onMain } = github(t);
    for (const commit of [strange, idea]) {
      const [one, ...more] = checkPins("package.json", packages(`github:pavedroads/company-specs#${commit}`), onMain);
      assert.deepEqual([one!.line, more], [5, []]);
      assert.match(one!.says, new RegExp(`^${commit.slice(0, 9)} is no commit of main in company-specs\\. .*github\\.com/pavedroads/company-specs/commits/main\\.$`));
      const locked = checkPins("package-lock.json", lock(`git+ssh://git@github.com/pavedroads/company-specs.git#${commit}`).replace("#main", `#${now}`), onMain);
      assert.match(locked[0]!.says, /is no commit of main in company-specs/);
    }
  });
  for (const [what, from, says] of [
    ["another repository under our name", "github:a-stranger/company-specs#" + "a".repeat(40), /carries our name and comes from somewhere else/], ["a package of the store under our name", "1.0.0", /comes from somewhere else/],
    ["another one of our repositories", "github:pavedroads/platform-cli#" + "a".repeat(40), /comes from somewhere else/], ["a branch", "github:pavedroads/company-specs#main", /names no commit/], ["no commit at all", "github:pavedroads/company-specs", /names no commit/],
  ] as const) it(`is refused: ${what}`, () => assert.match(checkPins("package.json", packages(from), () => true)[0]!.says, says));
  it("lives in the repository of its name, and nowhere else", () => {
    const from = (repository: string) => checkPins("package.json", packages(`github:pavedroads/${repository}#${"a".repeat(40)}`, "@pavedroads/platform-agents"), () => true).map(f => f.says);
    assert.deepEqual(from("platform-agents"), []);
    for (const other of ["platform-clusters", "platform-cli"]) assert.deepEqual(from(other), [`@pavedroads/platform-agents carries our name and comes from somewhere else. Write "github:pavedroads/platform-agents#<commit>".`], other);
  });
  it("leaves the packages of others alone, and folders of this repository", () => {
    assert.deepEqual(checkPins("package.json", packages("github:somebody/yaml#main", "yaml"), () => false), []);
    assert.deepEqual(checkPins("package-lock.json", JSON.stringify({ packages: { portal: {}, "node_modules/@pavedroads/portal": { resolved: "portal", link: true } } }), () => false), []);
  });
  it("looks in every folder, at package.json and at the lock file", () =>
    assert.deepEqual(["package.json", "portal/package-lock.json", "npm-shrinkwrap.json", "docs/package.json.md", "my-package.json"].map(namesPackages), [true, true, true, false, false]));
});
