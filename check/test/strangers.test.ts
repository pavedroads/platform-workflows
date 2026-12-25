import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";

type Job = { if?: string, needs?: string | string[], permissions?: Record<string, string> };

/** What a job may ask so that a pull request from a copy of the repository somewhere else never starts it. */
const CLOSED = ["github.event_name == 'push'", "github.event_name == 'repository_dispatch'", "github.event_name == 'workflow_dispatch'", "github.event.pull_request.head.repo.id == github.event.repository.id"];

/** The jobs that may write although somebody without rights here began the run. */
function open(jobs: Record<string, Job>): string[] {
  const closed = (name: string): boolean => {
    const job = jobs[name]!, asks = String(job.if ?? "").replace(/^\$\{\{|\}\}$/g, "").trim(), goesOn = /\b(always|cancelled|failure)\(/.test(asks);
    // GitHub leaves a job out when one before it was left out, except when the job itself asks for something else.
    return (asks !== "" && asks.split("||").every(part => CLOSED.includes(part.trim())))
      || [job.needs ?? []].flat().some(before => closed(before) && (!goesOn || asks.split("&&").some(part => part.trim() === `needs.${before}.result == 'success'`)));
  };
  return Object.keys(jobs).filter(name => Object.values(jobs[name]!.permissions ?? {}).includes("write") && !closed(name));
}

for (const file of ["app.yml", "tool.yml"]) test(`${file}: nothing of a stranger is pushed or signed, and no secret goes in`, () => {
  const text = readFileSync(`.github/workflows/${file}`, "utf8"), { jobs, permissions } = parse(text) as { jobs: Record<string, Job>, permissions: object };
  assert.deepEqual(permissions, {}, "a job that names no rights has none");
  assert.deepEqual(open(jobs), []);
  assert.doesNotMatch(text, /\bsecrets\./);
});
