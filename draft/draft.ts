// Keeps the draft of the next version ready: its number, what is new, which image, which commit. The job that signs calls it, on main only.
//   node draft/draft.ts refresh [<image@digest>...]            the draft for this commit, made or refreshed. Prints its version, or nothing
//   node draft/draft.ts may-build <version> <commit>           is this still the newest commit, and is the version not used yet?
//   node draft/draft.ts attach <version> <folder> [<image@digest>...]   every file of the folder at the draft of this version, and nothing else
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { GitHub, Refusal } from "./github.ts";
import { type Change, compareVersions, isFrozen, isVersion, lineOf, type Made, nextVersion, proofs, sizeOf, whatIsNew, withProofs } from "./notes.ts";

type Release = { id: number; tag_name: string; name: string | null; target_commitish: string; body: string | null; draft: boolean; prerelease: boolean; upload_url: string; assets: { id: number; name: string; digest?: string | null; state: string }[] };
type Commit = { sha: string; commit: { message: string }; author: { login: string } | null };
type Pull = {
  number: number; title: string; body: string | null; mergedAt: string | null; mergeCommit: { oid: string } | null; author: { login: string } | null; labels: { nodes: { name: string }[] };
  commits: { nodes: { commit: { checkSuites: { nodes: { checkRuns: { nodes: { conclusion: string | null; title: string | null }[] } }[] } } }[] };
};
type Compared = { status: "ahead" | "behind" | "identical" | "diverged"; commits: Commit[] };
const APPROVAL = 6385411;      // the App `approval`: a check with this name from anybody else says nothing

export class Stop extends Error { }

/** All releases. GitHub forgets the number of a draft when somebody changes only its text: then it is called "untagged-…", and only its name still knows. */
const releasesOf = async (github: GitHub): Promise<Release[]> =>
  (await github.all<Release>("/releases?per_page=100")).map(r => r.draft && !isVersion(r.tag_name) && isVersion(r.name ?? "") ? { ...r, tag_name: r.name! } : r);

/** Where `to` stands, seen from `from`. "ahead": it holds everything of `from`, and more. */
const compared = async (github: GitHub, from: string, to: string): Promise<Compared["status"]> => from === to ? "identical" : (await github.get<Compared>(`/compare/${from}...${to}?per_page=1`)).status;

async function used(github: GitHub, releases: Release[]): Promise<Map<string, string>> {
  const all = new Map((await github.all<{ name: string; commit: { sha: string } }>("/tags?per_page=100")).filter(t => isVersion(t.name)).map(t => [t.name, t.commit.sha]));
  for (const { tag_name, body, draft } of releases) if (draft && isVersion(tag_name) && isFrozen(body ?? "") && !all.has(tag_name)) all.set(tag_name, lineOf(body ?? "", "Commit") ?? "");
  return all;
}

const ASK = `associatedPullRequests(first: 5) { nodes { number title body mergedAt mergeCommit { oid } author { login } labels(first: 20) { nodes { name } }
  commits(last: 1) { nodes { commit { checkSuites(first: 5, filterBy: {appId: ${APPROVAL}}) { nodes { checkRuns(first: 5, filterBy: {checkName: "approval"}) { nodes { conclusion title } } } } } } } } }`;

/** What each commit brought, from its pull request and from what the approval service said about it. One question for fifty commits: the token of a run has a thousand an hour. */
export async function changesOf(github: GitHub, commits: Commit[]): Promise<Change[]> {
  const [owner, name] = github.repository.split("/"), found: Record<string, { associatedPullRequests?: { nodes: Pull[] } } | null> = {};
  for (let at = 0; at < commits.length; at += 50) Object.assign(found, (await github.query<{ repository: typeof found }>(
    `{ repository(owner: "${owner}", name: "${name}") { ${commits.slice(at, at + 50).map(({ sha }) => `c${sha}: object(oid: "${sha}") { ... on Commit { ${ASK} } }`).join("\n")} } }`)).repository);
  return commits.map(({ sha, commit, author }) => {
    const pulls = found[`c${sha}`]?.associatedPullRequests?.nodes ?? [], pull = pulls.find(p => p.mergedAt && p.mergeCommit?.oid === sha) ?? pulls.find(p => p.mergedAt);
    if (!pull) return { text: commit.message.split("\n")[0]!, size: "patch", ...(author ? { writer: author.login } : {}) };
    const checks = pull.commits.nodes.flatMap(c => c.commit.checkSuites.nodes).flatMap(s => s.checkRuns.nodes);
    const read = checks.find(c => ["SUCCESS", "NEUTRAL"].includes(c.conclusion ?? ""))?.title;
    const size = sizeOf(pull.labels.nodes.map(l => l.name)), explains = size === "major" ? pull.body?.split(/\r?\n\s*\r?\n/)[0] : undefined;
    return { text: pull.title, number: pull.number, ...(pull.author ? { writer: pull.author.login } : {}), size, ...(read ? { read } : {}), ...(explains ? { explains } : {}) };
  });
}

/** The commits after `from`, the newest first. Without `from`: all of them. */
const after = async (github: GitHub, from: string | undefined, to: string): Promise<Commit[]> =>
  from ? (await github.all<Commit>(`/compare/${from}...${to}?per_page=100`, "commits")).reverse() : await github.all<Commit>(`/commits?sha=${to}&per_page=100`);

/** The drafts that builds wrote and that Pave did not freeze. A draft of a person has no line with a commit. */
const open = (releases: Release[]): Release[] => releases.filter(r => r.draft && !isFrozen(r.body ?? "") && lineOf(r.body ?? "", "Commit"));
const gone = async (github: GitHub, path: string): Promise<void> => { await github.ask("DELETE", path).catch(error => { if (error.status !== 404) throw error; }); };
const away = async (github: GitHub, drafts: Release[]): Promise<void> => { for (const { id } of drafts) await gone(github, `/releases/${id}`); };

const AGAIN = "again";
/** What stands in the drafts now. When it changed between reading and writing, somebody else was faster, and we begin again. */
const seen = (releases: Release[]): string => JSON.stringify(releases.filter(r => r.draft).map(r => [r.id, r.body]).sort());

/** Two builds can write at the same moment. So each looks again a little later, and the one with the newer commit has the last word. */
export async function refresh(github: GitHub, made: Made, wait = 4000): Promise<string | undefined> {
  for (let left = 10; left > 0; left--) {
    const version = await write(github, made);
    if (version === undefined) return undefined;
    if (version === AGAIN) continue;
    await sleep(wait);
    const now = open(await releasesOf(github));
    if (now.length === 1 && lineOf(now[0]!.body!, "Commit") === made.commit) return version;
  }
  throw new Error("somebody else writes at this draft all the time");
}

/** Makes or refreshes the draft for this commit. Gives its version, or nothing when this commit is in a version or in a newer draft already. */
async function write(github: GitHub, made: Made): Promise<string | undefined> {
  const releases = await releasesOf(github);
  const taken = await used(github, releases), highest = [...taken.keys()].sort(compareVersions).at(-1);
  if (highest && await compared(github, taken.get(highest)!, made.commit) !== "ahead") return undefined;      // this commit is in that version already
  const ours = open(releases), newer: Release[] = [];
  for (const draft of ours) if (["behind", "diverged"].includes(await compared(github, lineOf(draft.body!, "Commit")!, made.commit))) newer.push(draft);
  if (newer.length > 0) { await away(github, ours.filter(d => !newer.includes(d))); return undefined; }      // never back to an older commit

  const [keep, ...others] = ours, same = keep !== undefined && lineOf(keep.body!, "Commit") === made.commit;
  if (same && others.length === 0 && made.images.length + made.files.length === 0) return keep.tag_name;      // a tool's merge started again: the images and files of its build stay there

  // For about an hour the first version has its yes and is not Latest yet. The next one is compared with it all the same.
  const latest = await github.find<Release>("/releases/latest") ?? releases.filter(r => !r.draft && isVersion(r.tag_name)).sort((a, b) => compareVersions(a.tag_name, b.tag_name)).at(-1), since = latest && taken.get(latest.tag_name);
  const commits = await after(github, since, made.commit), fresh = new Set((highest === latest?.tag_name ? commits : await after(github, taken.get(highest ?? ""), made.commit)).map(c => c.sha));
  const failed = latest ? releases.filter(r => !r.draft && r.prerelease && isVersion(r.tag_name) && compareVersions(r.tag_name, latest.tag_name) > 0).sort((a, b) => compareVersions(a.tag_name, b.tag_name)) : [];
  const before = new Map<string, string>();
  for (const { tag_name, body } of failed) {
    const back = body?.match(/^Went back: (.+)$/m)?.[1];      // Pave writes when, and the number that tells why
    for (const { sha } of await after(github, since, taken.get(tag_name)!)) if (!before.has(sha)) before.set(sha, back ? `${tag_name} went back at ${back}` : `was in ${tag_name}`);
  }
  const known = await changesOf(github, commits.slice(0, 200));
  const changes = commits.map(({ sha, commit }, at): Change => {
    const tried = before.get(sha);
    return { ...(known[at] ?? { text: commit.message.split("\n")[0]!, size: "patch" }), ...(tried ? { before: tried } : {}) };
  });

  const version = nextVersion(highest, changes.filter((_, at) => fresh.has(commits[at]!.sha)).map(c => c.size));
  const release = { tag_name: version, target_commitish: made.commit, name: version, body: `${whatIsNew(latest?.tag_name, changes)}\n${proofs(made)}`, draft: true };
  if (seen(await releasesOf(github)) !== seen(releases)) return AGAIN;
  if (keep && !same) for (const file of keep.assets) await gone(github, `/releases/assets/${file.id}`);      // they were made from an older commit
  if (!keep) await github.write("POST", "/releases", release);
  // Another build can take this draft away after we looked. That is a change like any other: we begin again.
  else if (await github.write("PATCH", `/releases/${keep.id}`, release).then(() => false, error => { if (error.status !== 404) throw error; return true; })) return AGAIN;
  await away(github, others);      // two runs at once, or a no from an approver, can leave two
  return version;
}

/** For a start by Pave: it asks for one commit and one number. */
export async function mayBuild(github: GitHub, version: string, agreed: string, commit: string): Promise<void> {
  if (!isVersion(version)) throw new Stop(`"${version}" is no version`);
  if (agreed !== commit) throw new Stop(`Something was merged after somebody asked for ${version}. Nothing is built. Ask again, then it is in the list.`);
  if (await github.find(`/git/ref/tags/${version}`)) throw new Stop(`${version} exists already. A number is used once.`);
}

const sha256 = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");

/** Puts every file at the draft, takes away what does not belong there, and reads back what GitHub stored. */
export async function attach(github: GitHub, version: string, folder: string, made: Made): Promise<{ name: string; sha256: string }[]> {
  const draft = (await releasesOf(github)).find(r => r.draft && r.tag_name === version && lineOf(r.body ?? "", "Commit") === made.commit);
  if (!draft) throw new Stop(`There is no draft ${version} for the commit ${made.commit.slice(0, 9)}.`);
  const files = made.files.map(name => { const bytes = readFileSync(join(folder, name)); return { name, bytes, sha256: sha256(bytes) }; });
  for (const old of draft.assets) await gone(github, `/releases/assets/${old.id}`);
  for (const { name, bytes } of files) await github.write("POST", `${github.uploads}/repos/${github.repository}/releases/${draft.id}/assets?name=${encodeURIComponent(name)}`, bytes);
  const there = await github.get<Release>(`/releases/${draft.id}`);
  for (const { name, sha256 } of files) {
    const asset = there.assets.find(a => a.name === name);
    if (asset?.state !== "uploaded" || asset.digest !== `sha256:${sha256}`) throw new Stop(`${name} is not at the draft, or is not the one that was signed. ${version} stays a draft.`);
  }
  if (there.assets.length !== files.length) throw new Stop(`Something is at the draft ${version} that nobody signed. It stays a draft.`);
  await github.write("PATCH", `/releases/${draft.id}`, { tag_name: version, target_commitish: made.commit, name: version, draft: true, body: withProofs(there.body ?? "", made) });
  return files.map(({ name, sha256 }) => ({ name, sha256 }));
}

if (import.meta.main) {
  const { GITHUB_REPOSITORY = "", GITHUB_SHA = "", GH_TOKEN = "", SIGNER = "", REPOSITORY, GITHUB_API_URL } = process.env;
  const github = new GitHub(GITHUB_REPOSITORY, GH_TOKEN, GITHUB_API_URL), [word, ...rest] = process.argv.slice(2);
  const made = (images: string[], files: string[]): Made => ({ images, files, commit: GITHUB_SHA, signer: SIGNER, repository: REPOSITORY || GITHUB_REPOSITORY });      // REPOSITORY: as the signature calls it, when it may have another name by now
  try {
    if (word === "refresh") console.log(await refresh(github, made(rest, [])) ?? "");
    else if (word === "may-build") await mayBuild(github, rest[0] ?? "", rest[1] ?? "", GITHUB_SHA);
    else if (word === "attach") console.log(JSON.stringify(await attach(github, rest[0] ?? "", rest[1] ?? "", made(rest.slice(2), readdirSync(rest[1] ?? "").sort()))));
    else throw new Error(`nobody knows the word "${word}"`);
  } catch (error) {
    const stop = error instanceof Stop, says = (error as Error).message.replaceAll("%", "%25").replaceAll("\n", "%0A");
    console.error(`::error title=${stop ? "No version" : error instanceof Refusal ? "GitHub did not do it. Start the run again" : "The draft could not be made. Start the run again"}::${says}`);
    process.exitCode = stop ? 1 : 2;
  }
}
