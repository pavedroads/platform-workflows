// As much of GitHub as the draft needs, in memory on 127.0.0.1: one branch, merged pull requests, tags and releases.
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { GitHub } from "../github.ts";

type Release = { id: number; tag_name: string; name?: string; target_commitish: string; body: string; draft: boolean; prerelease: boolean; assets: { id: number; name: string; digest: string; state: string }[] };
type Merge = { sha: string; title: string; labels: string[]; body: string; pull: number | undefined };

/** `led`: the repository was `pavedroads/<this>` before, and GitHub leads whoever asks for that on, a change with 307 or with 301. */
export async function fakeGitHub(led?: string, how = 307) {
  const main: Merge[] = [], tags = new Map<string, string>(), releases: Release[] = [], asked: string[] = [];
  let count = 0, latest: string | undefined, spoil = false, silent = false, meanwhile: (() => void) | undefined, justBefore: (() => void) | undefined, trouble: (number | "cut")[] = [];
  const at = (sha: string): number => main.findIndex(m => m.sha === sha);
  const commit = (m: Merge) => ({ sha: m.sha, commit: { message: `${m.title}\n\nMore` }, author: { login: "leila-haddad" } });
  const server = createServer((ask, answer) => {
    const pieces: Buffer[] = [];
    ask.on("data", piece => pieces.push(piece)).on("end", () => {
      const bytes = Buffer.concat(pieces), url = new URL(ask.url!, "http://x"), path = decodeURIComponent(url.pathname).replace(/^\/(repos\/pavedroads\/[a-z-]+|repositories\/7)(?=\/|$)/, "");
      if (led && url.pathname.startsWith(`/repos/pavedroads/${led}/`)) return void answer.writeHead(ask.method === "GET" ? 301 : how, { location: `/repositories/7${path}${url.search}` }).end("{}");
      asked.push(`${ask.method} ${path}`);
      if (ask.method === "PATCH") { justBefore?.(); justBefore = undefined; }
      const send = (status: number, body: unknown = {}): void => void answer.writeHead(status, { "content-type": "application/json" }).end(status === 204 ? "" : JSON.stringify(body));
      const json = (): any => JSON.parse(bytes.toString()), id = Number(path.match(/^\/releases\/(?:assets\/)?(\d+)/)?.[1]), release = releases.find(r => r.id === id);
      const [, from, to] = path.match(/^\/compare\/(\w+)\.\.\.(\w+)$/) ?? [], [mood] = trouble.splice(0, 1);
      if (mood === "cut") return void ask.socket.destroy();
      if (mood) return send(mood, { message: "Something went wrong" });
      if (path === "/tags") return send(200, [...tags].map(([name, sha]) => ({ name, commit: { sha } })));
      if (path.startsWith("/git/ref/tags/")) return tags.has(path.slice(14)) ? send(200, {}) : send(404);
      if (from && to) return at(from) < 0 || at(to) < 0 ? send(404) : send(200, { status: from === to ? "identical" : at(to) > at(from) ? "ahead" : "behind", commits: main.slice(at(from) + 1, at(to) + 1).map(commit) });
      if (path === "/commits") return send(200, main.slice(0, at(url.searchParams.get("sha")!) + 1).reverse().map(commit));
      if (path === "/graphql") {
        meanwhile?.(); meanwhile = undefined;
        // Only the App `approval` is asked for, so what a thief says under the same name never comes back.
        const read = { conclusion: silent ? null : "NEUTRAL", title: silent ? "Leila wrote it. Sofia can read it." : "Leila wrote it, Sofia read it." }, { query } = json();
        const nodes = query.includes("filterBy: {appId: 6385411}") ? [read] : [{ conclusion: "SUCCESS", title: "A thief read it." }];
        const about = (m: Merge) => ({ associatedPullRequests: { nodes: m.pull ? [{ number: m.pull, title: m.title, body: m.body, mergedAt: "now", mergeCommit: { oid: m.sha }, author: { login: "leila-haddad" }, labels: { nodes: m.labels.map(name => ({ name })) }, commits: { nodes: [{ commit: { checkSuites: { nodes: [{ checkRuns: { nodes } }] } } }] } }] : [] } });
        return send(200, { data: { repository: Object.fromEntries([...query.matchAll(/(c\w{40}): object\(oid: "(\w{40})"\)/g)].map(([, key, oid]) => [key, about(main[at(oid)]!)])) } });
      }
      if (path === "/releases/latest") return latest ? send(200, releases.find(r => r.tag_name === latest)) : send(404);
      if (path === "/releases" && ask.method === "GET") return send(200, releases.toReversed());
      if (path === "/releases") { const made = { id: ++count, prerelease: false, assets: [], ...json() }; releases.push(made); return send(201, made); }
      if (path.endsWith("/assets") && release) {
        const asset = { id: ++count, name: url.searchParams.get("name")!, state: "uploaded", digest: "sha256:" + createHash("sha256").update(spoil ? "other" : bytes).digest("hex") };
        release.assets.push(asset);
        return send(201, asset);
      }
      if (path.startsWith("/releases/assets/")) { for (const r of releases) r.assets = r.assets.filter(a => a.id !== id); return send(204); }
      if (!release) return send(404);
      if (ask.method === "DELETE") { releases.splice(releases.indexOf(release), 1); return send(204); }
      if (ask.method === "PATCH") Object.assign(release, release.draft ? { tag_name: `untagged-${id}` } : {}, json());      // so does GitHub, seen on 25 December 2026
      return send(200, release);
    });
  });
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  return {
    github: new GitHub(`pavedroads/${led ?? "product-api-refunds"}`, "none", url, url, [1, 1]), url, releases, asked,
    close: () => new Promise<void>(done => { server.closeAllConnections(); server.close(() => done()); }),
    /** A merge into main. Gives its commit. */
    merge(title: string, labels: string[] = [], body = "", pull: number | undefined = 40 + main.length): string {
      const sha = createHash("sha1").update(`${main.length} ${title}`).digest("hex");
      main.push({ sha, title, labels, body, pull });
      return sha;
    },
    /** What Pave does after a yes: the draft becomes a version, and Latest once it stayed healthy. */
    publish(tag: string, more: { latest?: boolean; body?: string } = {}): void {
      const release = releases.find(r => r.tag_name === tag && r.draft)!;
      Object.assign(release, { draft: false, prerelease: !more.latest, body: release.body + (more.body ?? "") });
      tags.set(tag, release.target_commitish);
      if (more.latest) latest = tag;
    },
    spoilUploads(): void { spoil = true; },
    /** GitHub stumbles: the next answers are these, and then it works again. */
    stumble(...answers: (number | "cut")[]): void { trouble = answers; },
    /** Somebody else does this once, while a build is reading. */
    whileReading(does: () => void): void { meanwhile = does; },
    /** Somebody else does this once, just before a build changes a draft. */
    beforeWriting(does: () => void): void { justBefore = does; },
    /** The approval service has only asked so far, and nobody said yes. */
    nobodySaidYes(): void { silent = true; },
  };
}
