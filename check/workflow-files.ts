// The files that start programs at GitHub: who may start them, whose actions they call, and how much they may do.
import { LineCounter, type Node, isMap, isScalar, isSeq, type Pair, parseDocument, visit } from "yaml";
import { type Finding, page } from "./finding.ts";

// What we start ourselves. Anything else could be started by a stranger, for example with a comment.
const STARTS = ["push", "pull_request", "schedule", "workflow_dispatch", "repository_dispatch", "workflow_call"];
const OURS = "pavedroads", FRIENDS = ["actions", "github"];
const COMMIT = /^[0-9a-f]{40}$/, VERSION = /^v\d+\.\d+\.\d+$/;

/** Asks GitHub for all versions of an action, each with its commit, in the order GitHub gives them. */
export type Versions = (repository: string) => Map<string, string>;

const isWorkflow = (path: string): boolean => /(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/.test(path);
export const startsPrograms = (path: string): boolean => isWorkflow(path) || /(^|\/)action\.ya?ml$/.test(path);

export function checkWorkflow(file: string, text: string, versionsOf: Versions): Finding[] {
  const lines = new LineCounter(), document = parseDocument(text, { lineCounter: lines, uniqueKeys: true }), found: Finding[] = [];
  const lineOf = (node: unknown): number => lines.linePos((node as Node | undefined)?.range?.[0] ?? 0).line || 1;
  const no = (node: unknown, title: string, says: string): void => void found.push({ file, line: lineOf(node), title, says, page: page("workflows") });

  const [broken] = document.errors;
  if (broken) return [{ file, line: lines.linePos(broken.pos[0]).line || 1, title: "A workflow that nobody can read", says: `This is not YAML: ${broken.message.split("\n")[0]}`, page: page("workflows") }];
  visit(document, { Alias: (_, node) => no(node, "A link inside the file", "Write out what stands there. A link can hide what really runs.") });
  if (found.length > 0) return found;
  const top = document.contents;
  if (!isMap(top)) return [{ file, line: 1, title: "A workflow that nobody can read", says: "This file is empty, or not a workflow.", page: page("workflows") }];

  const pair = (map: unknown, key: string): Pair | undefined => isMap(map) ? map.items.find(p => isScalar(p.key) && p.key.value === key) : undefined;
  const value = (map: unknown, key: string): unknown => pair(map, key)?.value ?? undefined;
  const words = (node: unknown): string | undefined => isScalar(node) && node.value !== null ? String(node.value) : undefined;
  const items = (node: unknown): Node[] => isSeq(node) ? node.items as Node[] : [];
  const entries = (node: unknown): Pair[] => isMap(node) ? node.items : [];

  function uses(node: unknown): void {
    const [, repository = "", path = "", ref = ""] = words(node)?.match(/^([^/@\s]+\/[^/@\s]+)(\/[^@\s]*)?@(\S+)$/) ?? [];
    const whole = words(node) ?? "", owner = repository.split("/")[0]!;
    if (whole.startsWith("./")) return;
    if (whole.startsWith("docker://")) {
      if (!/@sha256:[0-9a-f]{64}$/.test(whole)) no(node, "An image without its digest", "Write the digest of this image behind its name: docker://name@sha256:...");
    } else if (!repository) no(node, "An action without a commit", `"${whole}" does not say which commit. Write owner/name@commit.`);
    else if (owner === OURS && path.startsWith("/.github/workflows/")) {
      if (!VERSION.test(ref)) no(node, "Our own workflow without its version", `Call it by a version, for example ${repository}${path}@v1.0.0. A branch can change under you.`);
    } else if (![OURS, ...FRIENDS].includes(owner)) no(node, "An action of strangers", `We run only actions of GitHub (actions/..., github/...) and our own. Write the commands of ${repository} here yourself, or take an image from our list.`);
    else action(node, repository, `${repository}${path}`, ref);
  }

  function action(node: unknown, repository: string, name: string, ref: string): void {
    const pinned = COMMIT.test(ref), version = pinned ? (node as Node).comment?.match(/v?\d+(\.\d+){0,2}[\w.-]*/)?.[0] : ref;
    const known = versionsOf(repository), right = known.get(version ?? "");
    const whole = VERSION.test(version ?? "") ? version : [...known].findLast(([v, commit]) => VERSION.test(v) && commit === right)?.[0] ?? version;
    const write = right ? `Write: ${name}@${right} # ${whole}` : `Write ${name}@<commit> # <version>. The versions stand at github.com/${repository}/releases.`;
    if (!pinned) no(node, "An action by its version", `A version can move, a commit can't. ${write}`);
    else if (!version) no(node, "An action without its version", `Write the version beside the commit, so that a person can read it: ${name}@${ref} # v1.2.3`);
    else if (!right) no(node, "A version that does not exist", `${repository} has no version ${version}. ${write}`);
    else if (right !== ref) no(node, "A commit that is not this version", `${version} of ${repository} is another commit. A commit can come from a stranger's copy and still carry this name. ${write}`);
    else if (whole !== version) no(node, "Half a version", `${version} moves on, and this commit stays. ${write}`);
  }

  function rights(node: unknown): void {
    if (["write-all", "read-all"].includes(words(node) ?? "")) no(node, "Too many rights", "Name each right that is needed, for example: permissions: {contents: read}");
  }

  function step(node: Node): void {
    const called = value(node, "uses"), script = pair(node, "run") ?? pair(value(node, "with"), "script");
    if (called) uses(called);
    if (words(called)?.startsWith("actions/checkout@") && words(value(value(node, "with"), "persist-credentials")) !== "false")
      no(called, "The token stays in the folder", "Add with: {persist-credentials: false}. Otherwise every program that runs later can read the token of this run.");
    if (words(script?.value)?.includes("${{")) no(script!.key, "Somebody's words inside a script", "Text in ${{ }} becomes part of the script, and a stranger can write it, for example as the name of a branch. Hand it over with env: and write \"$NAME\" here.");
  }

  if (!isWorkflow(file)) {
    for (const each of items(value(value(top, "runs"), "steps"))) step(each);
    return found;
  }

  const on = value(top, "on");
  const starts = isScalar(on) ? [on] : isSeq(on) ? items(on) : entries(on).map(p => p.key as Node);
  if (starts.length === 0) no(top, "A workflow that nothing starts", `Say under "on" what starts it: ${STARTS.join(", ")}.`);
  for (const start of starts) if (!STARTS.includes(words(start) ?? "")) no(start, "A start that is not allowed", `"${words(start)}" is not on our list, because a stranger could use it. Known: ${STARTS.join(", ")}.`);

  rights(value(top, "permissions"));
  for (const { key, value: job } of entries(value(top, "jobs"))) {
    const name = words(key);
    if (!pair(top, "permissions") && !pair(job, "permissions")) no(key, "Rights that nobody chose", `Write "permissions: {}" at the top, and what ${name} needs in the job itself.`);
    rights(value(job, "permissions"));
    const called = value(job, "uses");
    if (called) {
      uses(called);
      // GitHub shows a skipped job as passed. So the approval machine counts our check only when nothing can skip it, and says so here first.
      if (words(called)?.startsWith(`${OURS}/platform-workflows/`)) for (const { key: more } of entries(job)) if (!["name", "uses", "permissions"].includes(words(more) ?? ""))
        no(more, "Something stands beside our check", `Take "${words(more)}" out. This job holds only uses, permissions and name, so that nothing can skip the check.`);
      continue;
    }
    if (!pair(job, "timeout-minutes")) no(key, "A job without an end", `Give ${name} its timeout-minutes, or it can hang for six hours.`);
    const machine = JSON.stringify([value(job, "runs-on"), value(value(job, "strategy"), "matrix")]);
    if (/self-hosted|"group"/.test(machine)) no(value(job, "runs-on") ?? key, "A machine of our own", "Everything here is public, so a stranger's program could end up on it. Take one of GitHub's machines, such as ubuntu-26.04.");
    for (const each of items(value(job, "steps"))) step(each);
  }
  return found;
}
