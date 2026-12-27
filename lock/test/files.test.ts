// What the three files promise, read from the files themselves.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { robots } from "@pavedroads/company-specs/words";
import { parse } from "yaml";

const FOLDER = join(import.meta.dirname, "..", "..", ".github", "workflows");
type Together = { group: string; "cancel-in-progress": string | boolean };
type Job = { name?: string; if?: string; uses?: string; needs?: string | string[]; permissions: Record<string, string>; concurrency?: Together; "cache-mode"?: string; steps?: { id?: string; name?: string; uses?: string; run?: string; if?: string; env?: Record<string, string> }[] };
const whole = (file: string): { concurrency?: Together; jobs: Record<string, Job> } => parse(readFileSync(join(FOLDER, file), "utf8"));
const jobs = (file: string): Record<string, Job> => whole(file).jobs;
const files = ["repository.yml", "app.yml", "tool.yml"].filter(f => existsSync(join(FOLDER, f)));

for (const file of files) describe(file, () => {
  const all = Object.entries(jobs(file));
  it("Somebody else calls it", () => {
    // Every job either has our number in its "if", or needs one that has. A job that needs a skipped one is skipped too, unless it says "cancelled()" and does not ask how that one ended.
    const closed = new Set<string>();
    for (const [name, job] of all) {
      const needs = [job.needs ?? []].flat();
      const asks = !/always\(\)|cancelled\(\)|failure\(\)/.test(job.if ?? "");
      if (job.if?.includes("github.repository_owner_id == '372887418'\n&&") || job.if?.includes("github.repository_owner_id == '372887418' &&") || job.if === "github.repository_owner_id == '372887418'" || needs.some(n => closed.has(n) && (asks || job.if?.includes(`&& needs.${n}.result == 'success'`)))) closed.add(name);
    }
    assert.deepEqual([...closed], all.map(([name]) => name));
  });
  it("gives the right to sign to a job of ours only, and none of the team's code runs there", () => {
    const signs = all.filter(([, j]) => j.permissions?.["id-token"] || j.permissions?.["attestations"]).map(([name]) => name);
    assert.deepEqual(signs, { "repository.yml": [], "app.yml": ["sign"], "tool.yml": ["sign", "version"] }[file]);
    for (const [name, job] of all) if (job.steps?.some(s => /\bnpm (ci|test|run)\b|\bmvn\b/.test(s.run ?? "") && !s.run!.includes("--ignore-scripts"))) assert.deepEqual([name, job.permissions], ["check", { contents: "read" }]);
  });
  it("reads nothing that an earlier run left behind", () => { for (const [name, job] of all) if (job.steps) assert.equal(job["cache-mode"], "none", name); });
});

/** Runs a script of one of the files as GitHub does. `npm` and `mvn` fail there, as they do when their store turns us away. */
const run = (script: string, env: Record<string, string> = {}): { status: number | null; says: string } => {
  const ran = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", `npm() { echo "npm error code E429"; return 1; }\n${script}`], { encoding: "utf8", env: { PATH: process.env["PATH"], RUNNER_TEMP: "/nowhere", ...env } });
  return { status: ran.status, says: ran.stdout + ran.stderr };
};
const stepsOf = (file: string) => Object.values(jobs(file)).flatMap(job => job.steps ?? []);

describe("what a red run says", () => {
  for (const file of ["app.yml", "tool.yml"]) {
    const check = jobs(file)["check"]!.steps!;
    it(`${file} sends nobody to an answer that is not there`, () => {
      const [first] = check;
      assert.match(run(first!.run!, { ENDED: "failure" }).says, /did not pass\. Its answer stands in the job "repository \/ check"/);
      for (const ENDED of ["cancelled", "skipped"]) {
        const { status, says } = run(first!.run!, { ENDED });
        assert.equal(status, 1);
        assert.match(says, /was stopped before it had an answer\. It is not your mistake\. Press "Re-run all jobs"/);
      }
    });
    it(`${file} says whose no it is when the team's build or tests fail`, () => {
      const team = check.filter(step => /\b(npm test|mvn)\b/.test(step.run ?? "")), says = check.find(step => step.name === "Whose no is it?")!;
      assert.ok(team.length > 0 && check.indexOf(says) === check.indexOf(team.at(-1)!) + 1);
      for (const { id } of team) assert.ok(id && says.if!.includes(`steps.${id}.conclusion == 'failure'`), `${id} is not asked for`);
      assert.match(run(says.run!).says, /^::error title=Your build or your tests said no::.*429 or E429.*not your mistake.*Re-run all jobs/);
    });
  }
  it("The registry does not answer: the store of packages, when our own program needs it", () => {
    const ours = files.flatMap(stepsOf).filter(step => step.run?.includes("npm ci") && step.run.includes("--ignore-scripts"));
    assert.equal(ours.length, 3);
    for (const { run: script } of ours) {
      const { status, says } = run(script!);
      assert.equal(status, 2);
      assert.match(says, /::error title=Could not be checked\. Start the run again::The store of packages gave no answer.*It is not your mistake/);
    }
  });
  it("shows no job under a name that nobody filled in", () => { for (const file of files) for (const { name } of Object.values(jobs(file))) assert.doesNotMatch(name ?? "", /\$\{\{/); });
});

/** What GitHub makes of an expression. Ours use only words that mean the same in JavaScript. */
const value = (text: string | boolean, github: object): unknown => {
  const of = (expression: string): unknown => new Function("github", `return ${expression}`)(github);
  return typeof text !== "string" ? text : /^\$\{\{[^}]*\}\}$/.test(text) ? of(text.slice(3, -2)) : text.replace(/\$\{\{(.*?)\}\}/g, (_, expression) => String(of(expression)));
};

describe("who can ask for a version of a tool", () => {
  const asks = stepsOf("tool.yml").flatMap(step => [step.if, step.env?.["VERSION"]]).filter(text => text?.includes("sender"));
  const github = (sender?: object, event_name = "repository_dispatch") => ({ event_name, event: { sender, client_payload: { version: "v1.0.1" } } });
  const all = (one: object) => asks.map(text => !!value(text!.startsWith("${{") ? text! : `\${{ ${text} }}`, one));
  it("Pave, also when its App has another name", () => {
    assert.equal(asks.length, 3);
    assert.deepEqual(all(github({ id: robots.platform, login: "a-new-name[bot]" })), [true, true, true]);
  });
  it("nobody else: not a person, not whoever has the name of Pave now, and not Pave with a merge", () => {
    for (const one of [github({ id: 12345678, login: "a-real-account" }), github({ id: 4711, login: "pavedroads-platform[bot]" }), github({ login: "pavedroads-platform[bot]" }), github({ id: robots.platform }, "push")]) assert.deepEqual(all(one), [false, false, false], JSON.stringify(one));
  });
});

describe("which runs of a tool wait for each other", () => {
  const event = (event_name: string, run_id: number, sha: string, number?: number) => ({ event_name, run_id, sha, repository: "pavedroads/platform-cli", event: { pull_request: { number } } });
  const { concurrency, jobs: { check } } = whole("tool.yml");
  const group = (github: object) => [value(concurrency!.group, github), value(check!.concurrency!.group, github)], ends = (github: object) => value(check!.concurrency!["cancel-in-progress"], github);
  it("merges are checked one after the other, and none is cut off, so the draft moves on", () => {
    const one = event("push", 1, "a"), two = event("push", 2, "b");
    assert.equal(group(one)[1], group(two)[1]);
    assert.equal(ends(two), false);
    assert.notEqual(group(one)[0], group(two)[0]);
  });
  it("a new commit in a pull request ends the check of the one before, and no other", () => {
    assert.equal(group(event("pull_request", 1, "a", 7))[1], group(event("pull_request", 2, "b", 7))[1]);
    assert.notEqual(group(event("pull_request", 1, "a", 7))[1], group(event("pull_request", 1, "a", 8))[1]);
    assert.notEqual(group(event("pull_request", 1, "a", 7))[1], group(event("push", 1, "a"))[1]);
    assert.equal(ends(event("pull_request", 2, "b", 7)), true);
  });
  it("two starts by hand for one commit come one after the other, and no merge ends them", () => {
    for (const start of ["workflow_dispatch", "repository_dispatch"]) {
      assert.equal(group(event(start, 1, "a"))[0], group(event(start, 2, "a"))[0]);
      assert.notEqual(group(event(start, 1, "a"))[0], group(event(start, 2, "b"))[0]);
      assert.notEqual(group(event(start, 1, "a"))[1], group(event("push", 2, "a"))[1]);
    }
    assert.equal(concurrency!["cancel-in-progress"], false);
  });
});
