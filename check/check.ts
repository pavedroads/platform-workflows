// The check that every repository gets. It reads a repository and runs nothing of it.
//   node check/check.ts <folder> [<from>..<to>]
// With a range it also looks at each commit in it: what was in a branch for one commit was public, too.
// Ends with 1 when something is wrong, and with 2 when a part could not be checked.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { companyOnMain } from "@pavedroads/company-specs";
import { checkDrawings, looksElsewhere } from "./drawings.ts";
import { type Finding, page, print } from "./finding.ts";
import { Repository } from "./git.ts";
import { checkKinds } from "./kinds.ts";
import { brokenLinks } from "./links.ts";
import { checkPins, commitsAt, namesPackages, type OnMain } from "./pins.ts";
import { hidden, isNoReply, isText, privateInFile, privateThings } from "./private.ts";
import { checkSpecs } from "./spec-folder.ts";
import { checkWorkflow, startsPrograms, type Versions } from "./workflow-files.ts";

/** What the commits of this change hold: their lines, their words, and who wrote them. */
export function checkCommits(repository: Repository, range: string, known: Finding[]): Finding[] {
  const found: Finding[] = [];
  for (const { id, author, committer, message, added } of repository.commits(range)) {
    const add = (says: string, where: Partial<Finding> = {}): void => void found.push({ commit: id, title: "Nothing private in public", says, page: page("private"), ...where });
    if (![author, committer].every(isNoReply)) add("This commit carries somebody's e-mail address, and not the one that GitHub gives for this. Switch on \"Keep my email addresses private\" at github.com/settings/emails, write that address into Git, and make the commit again.", { page: page("who-wrote-it") });
    for (const f of privateThings(message)) add(`Its message holds ${f.what}. ${f.fix}`);
    const files = Map.groupBy(added, line => line.file);
    for (const [file, lines] of files) {
      const there = known.some(k => k.file === hidden(file) && k.title === "Nothing private in public");
      if (!there) for (const f of privateThings(lines.map(l => l.text).join("\n"))) add(`It holds ${f.what}, also when a later commit takes it out. ${f.fix}`, { file: hidden(file), line: lines[f.line - 1]!.line });
    }
  }
  return found;
}

/** The versions of an action, from GitHub, each asked for once. The commit of a signed version stands behind its "^{}". */
export function versionsAtGitHub(): Versions {
  const known = new Map<string, Map<string, string>>();
  return repository => {
    const before = known.get(repository);
    if (before) return before;
    const all = new Map<string, string>();
    const said = execFileSync("git", ["ls-remote", "--tags", `https://github.com/${repository}`], { encoding: "utf8", timeout: 60_000, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
    for (const line of said.split("\n")) {
      const [commit, ref] = line.split("\t");
      if (commit && ref) all.set(ref.replace("refs/tags/", "").replace("^{}", ""), commit);
    }
    known.set(repository, all);
    return all;
  };
}

export type Result = { found: Finding[]; unknown: string[]; notes: string[] };

/** Each part for itself, so that one broken part hides no other. `name` is the one that the repository has at GitHub. */
export function checkRepository(folder: string, range: string | undefined, versionsOf: Versions, onMain: OnMain, name = basename(resolve(folder)), company?: Record<string, string>): Result {
  const repository = new Repository(folder), files = repository.files(), found: Finding[] = [], unknown: string[] = [], notes: string[] = [];
  const part = (name: string, look: () => Finding[]): void => {
    try { found.push(...look()); } catch (error) { unknown.push(`${name}: ${(error as Error).message.split("\n")[0]}`); }
  };
  const text = (path: string): string => { const bytes = repository.read(path); return isText(bytes) ? bytes.toString("utf8") : ""; };
  part("private things", () => files.flatMap(f => privateInFile(f, repository.read(f))));
  if (range) part("the commits", () => checkCommits(repository, range, [...found]));
  for (const file of files.filter(startsPrograms)) part(file, () => checkWorkflow(file, text(file), versionsOf));
  for (const file of files.filter(namesPackages)) part(file, () => checkPins(file, text(file), onMain));
  part("links", () => brokenLinks(files, text));
  part("drawings", () => { const drawings = checkDrawings(files, path => repository.read(path), name, company); notes.push(...drawings.notes); return drawings.found; });
  part("openspec", () => checkSpecs(folder));
  return { found, unknown, notes };
}

if (import.meta.main) {
  const [folder = ".", range] = process.argv.slice(2);
  const name = basename(process.env["GITHUB_REPOSITORY"] ?? resolve(folder));
  let asked: ReturnType<typeof companyOnMain> | undefined;
  const company = () => asked ??= companyOnMain(), here = new Repository(folder);
  const others = looksElsewhere(here.files(), path => here.read(path)) ? await company().catch(() => undefined) : undefined;
  const onMain = commitsAt(), { found, unknown, notes } = checkRepository(folder, range, versionsAtGitHub(), onMain, name, others);
  onMain.done();
  try {
    const kinds = await checkKinds(folder, name, company);
    found.push(...kinds.found);
    notes.push(...kinds.notes);
  } catch (error) { unknown.push(`our kinds of file: ${(error as Error).message.split("\n")[0]}`); }
  for (const note of notes) console.log(process.env["GITHUB_ACTIONS"] === "true" ? `::notice title=Good to know::${note.replaceAll("%", "%25")}` : `Note: ${note}`);
  for (const f of found) process.stdout.write(print(f));
  for (const what of unknown) process.stdout.write(`::error title=Could not be checked::${what.replaceAll("%", "%25")}. This is not your mistake. Start the run again.\n`);
  const says = found.length + unknown.length === 0 ? "Nothing is wrong." : `${found.length} ${found.length === 1 ? "thing is" : "things are"} wrong${unknown.length ? `, and ${unknown.length} could not be checked` : ""}.`;
  console.log(says);
  const summary = process.env["GITHUB_STEP_SUMMARY"];
  if (summary) appendFileSync(summary, `### The check for every repository\n\n${says}\n\n${found.map(f => `- ${[f.commit?.slice(0, 9), f.file && `\`${f.file}\``, f.line && `line ${f.line}`].filter(Boolean).join(", ")}: ${f.says} [Why](${f.page})\n`).join("")}`);
  process.exitCode = found.length > 0 ? 1 : unknown.length > 0 ? 2 : 0;
}
