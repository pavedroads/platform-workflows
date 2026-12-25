// What the three files promise, read from the files themselves.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { parse } from "yaml";

const FOLDER = join(import.meta.dirname, "..", "..", ".github", "workflows");
type Job = { if?: string; uses?: string; needs?: string | string[]; permissions: Record<string, string>; "cache-mode"?: string; steps?: { uses?: string; run?: string; if?: string }[] };
const jobs = (file: string): Record<string, Job> => parse(readFileSync(join(FOLDER, file), "utf8")).jobs;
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
