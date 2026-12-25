// Rule SEC-10: the finished image stands on the base that its Dockerfile names, with one layer for each COPY line and nothing else.
// Runs in the one job that can sign. It believes no other job: it reads the Dockerfile at the commit and the image in the registry.
import { isDeepStrictEqual } from "node:util";
import { INDEX, MANIFEST, type Descriptor, type Document, type Registry, isDigest, isIndex } from "./registry.ts";

export const HOME = "ghcr.io/pavedroads/images/";
export const MACHINES = ["linux/amd64", "linux/arm64"];
const DOCKER = ["application/vnd.docker.distribution.manifest.v2+json", "application/vnd.docker.distribution.manifest.list.v2+json"];
const LAYERS = ["application/vnd.oci.image.layer.v1.tar+gzip", "application/vnd.oci.image.layer.v1.tar+zstd", "application/vnd.docker.image.rootfs.diff.tar.gzip"];
const USER = "65532";

export type Recipe = { base: string; name: string; day: string; digest: string; copies: { from: string; to: string }[]; entrypoint: string[] };
export class Refused extends Error { }

const LINE = {
  from: /^FROM ghcr\.io\/pavedroads\/images\/([a-z0-9][a-z0-9.-]{0,39}):(\d{4}\.\d\d\.\d\d(?:-\d+)?)@(sha256:[0-9a-f]{64})$/,
  copy: /^COPY (build\/[A-Za-z0-9._/-]+) (\/app\/[A-Za-z0-9._/-]*)$/,
  entrypoint: /^ENTRYPOINT (\["[^"\\]+"(?:, "[^"\\]+")*\])$/,
};
/** What a word of the start command may hold. We write that line ourselves, as a list of words, so no shell ever reads them. */
const WORD = /^[A-Za-z0-9._/=:+@,%-]+$/;

/** The one shape of a Dockerfile for api, web, worker and job. Everything else is refused, with its line. */
export function readDockerfile(text: string): Recipe {
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const refuse = (at: number, what: string): never => { throw new Refused(`Dockerfile line ${at + 1}: ${what} (SEC-10)`); };
  const from = lines[0]?.match(LINE.from) ?? refuse(0, `write FROM ${HOME}<name>:<day>@sha256:<digest>, with one of our bases`);
  const copies: Recipe["copies"] = [];
  let at = 1;
  for (; at < lines.length - 1; at++) {
    const copy = lines[at]!.match(LINE.copy) ?? refuse(at, "between FROM and ENTRYPOINT only COPY build/... /app/... may stand. Do this work in your build. The type custom, with a Dockerfile of your own, is not built yet");
    if (/(^|\/)\.\.(\/|$)/.test(`${copy[1]} ${copy[2]}`.replace(" ", "/"))) refuse(at, "no '..' in a path");
    copies.push({ from: copy[1]!, to: copy[2]! });
  }
  if (copies.length === 0) refuse(Math.min(1, lines.length - 1), "at least one COPY build/... /app/... is needed");
  const entry = lines[at]!.match(LINE.entrypoint) ?? refuse(at, 'the last line is ENTRYPOINT ["program", "argument"]');
  const entrypoint = entry[1]!.slice(2, -2).split('", "'), odd = entrypoint.find(word => !WORD.test(word));
  if (odd !== undefined) refuse(at, `"${odd}" holds a sign that may not stand in the start command. Letters, digits and . _ / = : + @ , % - may. Put anything else into a file of your app`);
  return { base: `${HOME}${from[1]}:${from[2]}@${from[3]}`, name: from[1]!, day: from[2]!, digest: from[3]!, copies, entrypoint };
}

/** The newest copy of a base. Its tag is its day, and a second copy of the same day has a number behind it. */
export const newestDay = (tags: string[]): string | undefined =>
  tags.filter(t => /^\d{4}\.\d\d\.\d\d(-\d+)?$/.test(t)).sort((a, b) => a.slice(0, 10).localeCompare(b.slice(0, 10)) || Number(a.slice(11)) - Number(b.slice(11))).at(-1);

/** A file of our own, made from the values read. The team's file itself never reaches the builder. */
export const writeDockerfile = (r: Recipe): string =>
  [`FROM ${r.base}`, ...r.copies.map(c => `COPY ["${c.from}", "${c.to}"]`), `ENTRYPOINT ${JSON.stringify(r.entrypoint)}`, ""].join("\n");

type Machine = { packed: Descriptor[]; unpacked: string[]; start: Record<string, unknown> };

/** Each machine of an image, by its own digest: packed layers, unpacked layers, and how it starts. With `only`, other machines are passed over. */
async function machines(registry: Registry, repo: string, digest: string, only?: string[]): Promise<Map<string, Machine>> {
  if (!isDigest(digest)) throw new Refused(`${repo}: "${digest}" is not a digest`);
  const top = await registry.document(repo, digest);
  if (![INDEX, MANIFEST, ...DOCKER].includes(top.mediaType)) throw new Refused(`${repo}: ${top.mediaType || "no type"} is not an image`);
  if (isIndex(top) === Array.isArray(top.json.layers) || isIndex(top) !== Array.isArray(top.json.manifests)) throw new Refused(`${repo}: an image and a list at once`);
  const parts: { doc: Document; says?: string }[] = [];
  for (const entry of (isIndex(top) ? top.json.manifests : []) as Descriptor[]) {
    const says = [entry.platform?.os, entry.platform?.architecture].join("/");
    if (only && !only.includes(says)) continue;          // our bases are copies, and their makers build for more machines
    if (!MACHINES.includes(says) || ![undefined, "", "v8"].includes(entry.platform?.variant)) throw new Refused(`${repo}: it holds something for "${says}", and we don't build for that (SEC-10)`);
    parts.push({ doc: await registry.document(repo, entry.digest), says });
  }
  if (!isIndex(top)) parts.push({ doc: top });
  const found = new Map<string, Machine>();
  for (const { doc, says } of parts) {
    if (![MANIFEST, DOCKER[0]].includes(doc.mediaType) || !Array.isArray(doc.json.layers)) throw new Refused(`${repo}@${doc.digest}: not an image`);
    const config = JSON.parse((await registry.blob(repo, doc.json.config.digest)).toString("utf8"));
    const name = `${config.os}/${config.architecture}`;
    if (!MACHINES.includes(name) || (says !== undefined && says !== name)) throw new Refused(`${repo}: made for ${name}, listed as ${says ?? "nothing"}`);
    if (found.has(name)) throw new Refused(`${repo}: ${name} is there twice`);
    if (config.rootfs?.type !== "layers" || !Array.isArray(config.rootfs.diff_ids)) throw new Refused(`${repo}: no list of unpacked layers`);
    found.set(name, { packed: doc.json.layers, unpacked: config.rootfs.diff_ids, start: config.config ?? {} });
  }
  if (found.size === 0) throw new Refused(`${repo}: no machine at all${only ? ` for ${only.join(", ")}` : ""} (SEC-10)`);
  return found;
}

/** Throws a Refused with the reason, or returns the machines that passed. */
export async function compare(images: Registry, image: { repo: string; digest: string }, bases: Registry, recipe: Recipe): Promise<string[]> {
  const mine = await machines(images, image.repo, image.digest);
  const below = await machines(bases, `${HOME.replace("ghcr.io/", "")}${recipe.name}`, recipe.digest, [...mine.keys()]);
  for (const [name, it] of mine) {
    const no = (what: string): never => { throw new Refused(`${image.repo} for ${name}: ${what} (SEC-10)`); };
    const base = below.get(name) ?? no(`${recipe.name} has no such machine`);
    const many = base.unpacked.length;
    if (base.packed.length !== many) no(`${recipe.name} itself is damaged`);
    if (it.packed.length !== it.unpacked.length) no(`${it.packed.length} packed and ${it.unpacked.length} unpacked layers`);
    if (!isDeepStrictEqual(it.unpacked.slice(0, many), base.unpacked) || !isDeepStrictEqual(it.packed.slice(0, many).map(l => l.digest), base.packed.map(l => l.digest)))
      no(`the lowest layers are not those of ${recipe.base}`);
    if (it.unpacked.length !== many + recipe.copies.length) no(`${it.unpacked.length - many} layers above ${recipe.name}, and ${recipe.copies.length} COPY lines`);
    for (const layer of it.packed) if (!LAYERS.includes(layer.mediaType) || layer.urls) no(`a layer of the kind ${layer.mediaType}${layer.urls ? ", fetched from somewhere else" : ""}`);
    if (it.start.User !== USER) no(`starts as ${it.start.User || "root"}, and only ${USER} may`);
    if (!isDeepStrictEqual(it.start.Entrypoint, recipe.entrypoint)) no(`starts with ${JSON.stringify(it.start.Entrypoint)}, and the Dockerfile says ${JSON.stringify(recipe.entrypoint)}`);
    if (it.start.Cmd != null) no(`adds ${JSON.stringify(it.start.Cmd)} to its start command`);
    for (const key of new Set([...Object.keys(it.start), ...Object.keys(base.start)])) {
      if (key === "Entrypoint" || key === "Cmd") continue;
      if (!isDeepStrictEqual(it.start[key] ?? null, base.start[key] ?? null)) no(`the setting ${key} is not the one of ${recipe.name}`);
    }
  }
  return [...mine.keys()];
}

/** The base's own file in `platform-images`: on today's list, as a base, not past its end, not blocked. */
export function mayStandOn(recipe: Recipe, file: string, blocked: string, month: string): void {
  const field = (name: string): string | undefined => file.match(new RegExp(`^${name}: *["']?([^"'\\n#]+?)["']? *(?: #.*)?$`, "m"))?.[1];
  if (field("name") !== recipe.name) throw new Refused(`${recipe.name} is not on our list (SEC-10). The list: github.com/pavedroads/platform-images`);
  if (field("use") !== "base") throw new Refused(`${recipe.name} is on our list, but not to build on (SEC-10)`);
  const ends = field("ends");
  if (!ends || !/^\d{4}-\d\d$/.test(ends) || ends < month) throw new Refused(`${recipe.name} ended in ${ends ?? "an unknown month"}: its maker no longer mends it (SEC-10)`);
  if (blocked.includes(recipe.digest)) throw new Refused(`Security blocked ${recipe.base} (SEC-10). Take today's day of ${recipe.name}`);
}
