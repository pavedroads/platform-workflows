// Plays app.yml as it stands in the file, from the first job to the last, each on a machine of its own: what one hands to the next, and under which name.
// The programs of others are stand-ins. An action of GitHub is played as far as our own steps lean on it.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { TestContext } from "node:test";
import { parse } from "yaml";
import { DOCKERFILE, HOME, NUMBER, place } from "./stand-in.ts";

type Step = { id?: string; name?: string; if?: string; uses?: string; with?: Record<string, string>; env?: Record<string, string>; run?: string };
type Known = Record<string, unknown> & { steps: Record<string, unknown> };
type Outputs = Record<string, string>;

/** The small language inside ${{ }}, as far as our files speak it. What is not there is nothing, and no mistake. */
const worth = (words: string, known: Known): unknown => {
  const soft = words.split(/('[^']*')/).map((part, at) => at % 2 ? part : part.replace(/\.(?=[a-z_])/gi, "?.").replace(/(?<=[\w)])\[/g, "?.[")).join("");
  return new Function(...Object.keys(known), `return (${soft})`)(...Object.values(known));
};
const fill = (text: unknown, known: Known): string => String(text).replace(/\$\{\{(.*?)\}\}/gs, (_, words) => String(worth(words, known) ?? ""));
const filled = (all: Record<string, unknown> = {}, known: Known): Outputs => Object.fromEntries(Object.entries(all).map(([key, text]) => [key, fill(text, known)]));

/**
 * The event of a merge in the repository `name`, played. `now` is what GitHub calls the repository in each of the three jobs: a new name can come in the middle, and the event keeps the old one.
 * `github` is where the last job finds GitHub, `answers` is what the stand-ins say.
 */
export async function play(t: TestContext, { name, now = [], commit, github, answers }: { name: string; now?: string[]; commit: string; github: string; answers: Record<string, string | Buffer> }) {
  const { jobs } = parse(readFileSync(join(HOME, ".github/workflows/app.yml"), "utf8")) as { jobs: Record<string, { steps: Step[]; outputs?: Outputs }> };
  const store = place(t, {}).work, needs: Known["steps"] = { repository: { result: "success" } }, signed: string[] = [], asked: string[] = [];
  for (const [n, job] of ["check", "build", "sign"].entries()) {
    const machine = place(t, answers), temp = join(machine.work, "../temp"), repository = `pavedroads/${now[n] ?? name}`;
    mkdirSync(temp);
    if (job === "check") { machine.put("Dockerfile", DOCKERFILE); machine.put("build/app.jar", "a program"); }
    let count = 0;
    const step = async (one: Step, known: Known): Promise<void> => {
      if (one.if && !worth(one.if.replace(/^\s*\$\{\{|\}\}\s*$/g, ""), known)) return;
      const given = filled(one.with, known), said: Outputs = {};
      if (one.run) {
        const output = join(temp, `output-${++count}`);
        writeFileSync(output, "");
        const env = machine.env({ SIGNER: "", GITHUB_REPOSITORY: repository, GITHUB_REPOSITORY_ID: NUMBER, GITHUB_SHA: commit, GITHUB_ACTOR: "leila-haddad", GITHUB_API_URL: github, GITHUB_OUTPUT: output, RUNNER_TEMP: temp, ...filled(one.env, known) });
        const { status, says } = await sh(one.run, machine.work, env);
        assert.equal(status, 0, `${job}, "${one.name ?? one.run}" ended with ${status}:\n${says}`);
        for (const line of readFileSync(output, "utf8").split("\n").filter(Boolean)) said[line.slice(0, line.indexOf("="))] = line.slice(line.indexOf("=") + 1);
      } else if (one.uses!.startsWith("./.pavedroads/")) {
        const action = parse(readFileSync(join(HOME, one.uses!.slice("./.pavedroads/".length), "action.yml"), "utf8")) as { runs: { steps: Step[] }; outputs?: Record<string, { value: string }> };
        const inside: Known = { ...known, inputs: given, steps: {} };
        for (const each of action.runs.steps) await step(each, inside);
        Object.assign(said, filled(Object.fromEntries(Object.entries(action.outputs ?? {}).map(([key, { value }]) => [key, value])), inside));
      } else if (one.uses!.startsWith("actions/upload-artifact@")) {
        const path = resolve(machine.work, given["path"]!), to = join(store, given["name"]!);
        cpSync(path, statSync(path).isDirectory() ? to : join(to, basename(path)), { recursive: true });
      } else if (one.uses!.startsWith("actions/download-artifact@")) cpSync(join(store, given["name"]!), join(machine.work, given["path"] ?? "."), { recursive: true });
      else if (one.uses!.startsWith("actions/attest@")) signed.push(`${given["subject-name"]}@${given["subject-digest"]}`);
      if (one.id) known.steps[one.id] = { outputs: said };
    };
    const known: Known = {
      github: { event_name: "push", ref: "refs/heads/main", sha: commit, actor: "leila-haddad", token: "none", repository, repository_owner_id: "372887418", event: { repository: { name, id: Number(NUMBER) } } },
      job: { workflow_repository: "pavedroads/platform-workflows", workflow_sha: "0".repeat(40), workflow_ref: "pavedroads/platform-workflows/.github/workflows/app.yml@refs/tags/v1.2.0" },
      runner: { temp }, needs, steps: {}, inputs: {}, fromJSON: JSON.parse, hashFiles: () => "", failure: () => false, cancelled: () => false,
    };
    for (const one of jobs[job]!.steps) await step(one, known);
    needs[job] = { result: "success", outputs: filled(jobs[job]!.outputs, known) };
    asked.push(machine.asked());
  }
  return { asked: asked.join(""), signed, request: JSON.parse(readFileSync(join(store, "pave-request/pave-request.json"), "utf8")) as unknown };
}

/** Runs a few lines as GitHub would: they stop at the first mistake, also inside a pipe. */
export const sh = (script: string, cwd: string, env: Record<string, string>) => new Promise<{ status: number | null; says: string }>((done, no) => {
  const ran = spawn("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], { cwd, env });
  let says = "";
  for (const from of [ran.stdout, ran.stderr]) from.on("data", text => { says += text; });
  ran.on("error", no).on("close", status => done({ status, says }));
});
