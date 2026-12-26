// A package of ours comes from its own repository, at a commit of `main` there. GitHub also hands out the commits of a stranger's copy under our name,
// and with such a commit of `company-specs` somebody would bring their own check.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { plain, tools } from "@pavedroads/specs/words";
import { type Finding, page } from "./finding.ts";

/** Where a package of ours lives: @pavedroads/agents in platform-agents, and @pavedroads/specs in company-specs. */
const homeOf = (name: string): string => { const short = name.replace("@pavedroads/", ""); return [...tools, ...plain].find(repository => repository.replace(/^(company|platform|security)-/, "") === short) ?? short; };

/** Is this commit part of `main` of a repository of ours? */
export type OnMain = (repository: string, commit: string) => boolean;

export const namesPackages = (path: string): boolean => /^(package|package-lock|npm-shrinkwrap)\.json$/.test(basename(path));

// "github:pavedroads/company-specs#<commit>" in a package.json, "git+ssh://git@github.com/pavedroads/company-specs.git#<commit>" in a lock file.
const PLACE = /^(?:github:|git\+(?:ssh:\/\/git@|https:\/\/)github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:#(.*))?$/i;

export function checkPins(file: string, text: string, onMain: OnMain): Finding[] {
  const found: Finding[] = [], lines = text.split("\n"), whole = JSON.parse(text) as Record<string, unknown>;
  const look = (name: string, from: string): void => {
    const [, owner = "", repository = "", commit = ""] = from.match(PLACE) ?? [], ours = name.startsWith("@pavedroads/"), line = lines.findIndex(l => l.includes(JSON.stringify(from))) + 1 || 1;
    const no = (says: string): void => void found.push({ file, line, title: "A package that is not ours", says, page: page("our-own-packages") });
    if (!ours && owner.toLowerCase() !== "pavedroads") return;
    if (owner !== "pavedroads" || (ours && repository !== homeOf(name))) no(`${name} carries our name and comes from somewhere else. Write "github:pavedroads/${homeOf(name)}#<commit>".`);
    else if (!/^[0-9a-f]{40}$/.test(commit)) no(`${name} names no commit, so it can change under you. Write "github:pavedroads/${repository}#<commit>", with a commit of main.`);
    else if (!onMain(repository, commit)) no(`${commit.slice(0, 9)} is no commit of main in ${repository}. A commit can come from a stranger's copy and still carry our name. Take one from github.com/pavedroads/${repository}/commits/main.`);
  };
  for (const kind of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "overrides"])
    for (const [name, from] of Object.entries(whole[kind] ?? {})) if (typeof from === "string") look(name, from);
  for (const [path, it] of Object.entries((whole["packages"] ?? {}) as Record<string, { resolved?: string; link?: boolean } & Record<string, unknown>>)) {
    if (path === "") { for (const kind of ["dependencies", "devDependencies", "optionalDependencies"]) for (const [name, from] of Object.entries(it[kind] ?? {})) look(name, from as string); continue; }
    if (it.link || !path.includes("node_modules/")) continue;      // a folder of this repository
    look(path.split("node_modules/").at(-1)!, it.resolved ?? "");
  }
  return found.filter((f, at) => found.findIndex(other => other.line === f.line && other.says === f.says) === at);
}

/** Asks Git and not GitHub's API, which has a limit for all our checks together. The history of a repository comes once, without its files. */
export function commitsAt(home = "https://github.com/pavedroads"): OnMain & { done: () => void } {
  const folder = mkdtempSync(join(tmpdir(), "ours-")), there = new Set<string>();
  const git = (...words: string[]): string => execFileSync("git", words, { encoding: "utf8", timeout: 60_000, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  const onMain = (repository: string, commit: string): boolean => {
    const at = join(folder, repository);
    if (!there.has(repository)) { git("clone", "--quiet", "--bare", "--single-branch", "--branch", "main", "--filter=tree:0", `${home}/${repository}`, at); there.add(repository); }
    return git("-C", at, "rev-list", "main").split("\n").includes(commit);
  };
  return Object.assign(onMain, { done: () => rmSync(folder, { recursive: true, force: true }) });
}
