// The drawings of a repository. NAME.drawio is the source, and the picture beside it is what people see. draw.io puts a copy of the source into each picture, so we can tell whether the two belong together.
// A drawing also has to stay true: what it links to in this repository is there, and it names everything that it promises to name. Two words of its boxes say so, and draw.io shows them under "Edit Data":
//   covers   the lists that this drawing shows completely, for example: app.yaml, or contracts/*, or product-api-ledger:app.yaml, or company-org:repositories.yaml=platform
//   also     more names that this box stands for
import { posix } from "node:path";
import { inflateRawSync, inflateSync } from "node:zlib";
import { parse } from "yaml";
import { type Finding, page } from "./finding.ts";

/** One box, one arrow or one line of words. `inside` is the frame that it lies in. `exact` is all that draw.io knows about it, always written in the same order. */
type Shape = { id: string; words: string; links: string[]; covers: string; also: string; inside: string; from: string; to: string; exact: string };
type Drawing = { shapes: Map<string, Shape>; packed: boolean };
type Files = Record<string, string>;      // "product-api-refunds/app.yaml" and its text
type Notes = string[];

const BIGGEST = { maxOutputLength: 64 * 1024 ** 2 };
const plain = (text: string): string => text.replace(/&(lt|gt|quot|apos|nbsp|amp|#\d+|#x[0-9a-f]+);/gi, (all, name: string) =>
  ({ lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", amp: "&" })[name.toLowerCase()] ?? (name.startsWith("#") ? String.fromCodePoint(Number(/^#x/i.test(name) ? `0${name.slice(1)}` : name.slice(1))) : all));
const wordsOf = (label: string): string => plain(label.replace(/<br\s*\/?>|<\/(?:div|p|li)>/gi, "\n").replace(/<[^>]+>/g, "")).replace(/[^\S\n]+/g, " ").trim();
const same = (name: string): string => name.toLowerCase().replaceAll("-", " ").trim();
const safe = (text: string): string => text.replace(/[.+?^${}()|[\]\\]/g, "\\$&");

/** Reads the source of a drawing. A page may be packed: then its text stands there in letters that nobody can read. */
export function readDrawing(source: string): Drawing {
  const shapes = new Map<string, Shape>();
  let packed = false, number = 0;
  for (const [, inside = ""] of source.matchAll(/<diagram\b[^>]*>([\s\S]*?)<\/diagram>/g)) {
    let text = inside.trim(), shape: Shape | undefined, held = false;
    number++;
    if (text && !text.startsWith("<")) { packed = true; text = decodeURIComponent(inflateRawSync(Buffer.from(text, "base64"), BIGGEST).toString("utf8")); }
    for (const [, end, tag = "", facts = ""] of text.matchAll(/<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*"[^"]*")*)\s*\/?>/g)) {
      if (end) { if (tag === "object" || tag === "UserObject") held = false; continue; }
      if (tag === "mxGraphModel" || tag === "root") continue;
      const has = new Map([...facts.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)].map(([, name = "", value = ""]) => [name, value])), holds = tag === "object" || tag === "UserObject";
      if (holds || (tag === "mxCell" && !held)) {
        const label = plain(has.get("label") ?? has.get("value") ?? "");
        shape = { id: `${number}/${has.get("id") ?? ""}`, words: wordsOf(label), covers: plain(has.get("covers") ?? ""), also: plain(has.get("also") ?? ""), inside: "", from: "", to: "", exact: "",
          links: [has.get("link") ?? "", ...[...label.matchAll(/href="([^"]*)"/g)].map(([, address = ""]) => address)].map(plain).filter(Boolean) };
        shapes.set(shape.id, shape);
        held = holds;
      }
      if (!shape) continue;
      const at = (name: string): string => has.has(name) ? `${number}/${has.get(name)}` : "";
      if (tag === "mxCell") { shape.inside = at("parent"); shape.from = at("source"); shape.to = at("target"); }
      shape.exact += `<${tag} ${[...has].sort(([a], [b]) => a < b ? -1 : 1).map(([name, value]) => `${name}="${value}"`).join(" ")}>`;
    }
  }
  return { shapes, packed };
}

/** The copy of the source that draw.io puts into a picture. Nothing, when the picture holds none. */
export function insidePicture(bytes: Buffer): string | undefined {
  if (bytes.toString("latin1", 0, 8) !== "\x89PNG\r\n\x1a\n") {
    const inside = /<svg\b[^>]*?\scontent="([^"]*)"/.exec(bytes.toString("utf8"))?.[1];
    return inside === undefined ? undefined : plain(inside);
  }
  for (let at = 8; at + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(at), kind = bytes.toString("latin1", at + 4, at + 8), data = bytes.subarray(at + 8, at + 8 + size), end = data.indexOf(0);
    at += size + 12;
    if ((kind !== "zTXt" && kind !== "tEXt") || !["mxfile", "mxGraphModel"].includes(data.toString("latin1", 0, end))) continue;
    const text = kind === "zTXt" ? inflateSync(data.subarray(end + 2), BIGGEST).toString("latin1") : data.toString("latin1", end + 1);
    return text.startsWith("%3C") ? decodeURIComponent(text) : Buffer.from(text, "latin1").toString("utf8");
  }
  return undefined;
}

type App = { components?: Record<string, { openTo?: string[] | Record<string, string[]>; calls?: string[]; uses?: string[] }>; resources?: Record<string, unknown> };
/** `partner/card-processor` is the card processor, and `team/settlement` is Settlement. */
const short = (name: string): string => name.replace(/^[a-z]+\//, "");
const listOf = (one: string[] | Record<string, string[]> = []): string[] => (Array.isArray(one) ? one : Object.keys(one)).filter(name => name !== "public");      // everybody has no box

/** Is this name on the drawing, as a word of its own? */
const naming = ({ shapes }: Drawing): (name: string) => boolean => {
  const said = same([...shapes.values()].map(s => `${s.words}\n${s.also}`).join("\n"));
  return name => new RegExp(`(?<!\\w)${safe(same(name))}(?!\\w)`).test(said);
};

/** What app.yaml says and the drawing does not, and the other way round. A box is known by its first line. An arrow to a frame leads to each box in it. */
export function againstApp(text: string, drawing: Drawing): string[] {
  const app = parse(text) as App, { shapes } = drawing, missing = new Set<string>(), wanted = new Set<string>(), known = new Set<string>(), says: string[] = [];
  const names = (id: string): string[] => { const shape = shapes.get(id); return shape ? [shape.words.split("\n")[0]!, ...shape.also.split(/[\s,]+/)].map(same).filter(Boolean) : []; };
  const within = (id: string): string[] => [id, ...[...shapes.values()].filter(s => s.inside === id && !s.from && !s.to).flatMap(s => within(s.id))];
  const there = new Set([...shapes.values()].filter(s => !s.from && !s.to).flatMap(s => names(s.id))), arrows = new Set<string>(), exact = new Set<string>();
  for (const { from, to } of shapes.values()) if (from && to) {
    for (const one of within(from).flatMap(names)) for (const other of within(to).flatMap(names)) arrows.add(`${one} > ${other}`);
    if (within(from).length + within(to).length === 2) exact.add(`${names(from)[0]} > ${names(to)[0]}`);
  }
  const box = (name: string): string => { const one = short(name); known.add(same(one)); if (!there.has(same(one))) missing.add(one); return one; };
  const needs = (from: string, to: string, either = false): void => {
    const one = `${same(from)} > ${same(to)}`, other = `${same(to)} > ${same(from)}`;
    wanted.add(one); if (either) wanted.add(other);
    if (!missing.has(from) && !missing.has(to) && !arrows.has(one) && !(either && arrows.has(other))) says.push(either ? `${from} uses ${to}, and no arrow joins them` : `${from} calls ${to}, and no arrow says so`);
  };
  for (const [component, { openTo, calls = [], uses = [] }] of Object.entries(app.components ?? {})) {
    box(component);
    for (const from of listOf(openTo)) needs(box(from), component);
    for (const to of calls) needs(component, box(to));
    for (const what of uses) needs(component, box(what), true);
  }
  for (const what of Object.keys(app.resources ?? {})) box(what);
  for (const arrow of exact) if (!wanted.has(arrow) && arrow.split(" > ").every(end => known.has(end))) says.push(`it has an arrow from ${arrow.replace(" > ", " to ")}, and app.yaml knows none`);
  return [...[...missing].map(one => `${one} is not on it`), ...says];
}

/** Who is in an app of another repository, and who is around it. What it keeps is its own matter. */
const aroundApp = (text: string): string[] => Object.entries((parse(text) as App).components ?? {}).flatMap(([name, { openTo, calls = [] }]) => [name, ...[...listOf(openTo), ...calls].map(short)]);

/** What a list in another repository names: the app of an app.yaml with its neighbours, or the repositories of one team. */
function namesElsewhere(path: string, team: string | undefined, text: string, name: string): string[] | undefined {
  if (path === "app.yaml") return aroundApp(text);
  if (path !== "repositories.yaml" || !team) return undefined;
  const all = Object.entries(parse(text) as Record<string, string | { team?: string; retired?: unknown }>);
  return all.filter(([one, facts]) => one !== name && (typeof facts === "string" ? facts === team : facts.team === team && !facts.retired)).map(([one]) => one);
}

/** The names that a list like `contracts/*` stands for: whatever is in the place of its last star. With a / at the end folders only. Hidden things do not count. */
function namesIn(list: string, files: string[], folders: Set<string>, not: string[]): string[] {
  const only = list.endsWith("/"), parts = list.replace(/\/$/, "").split("*"), last = parts.pop()!;
  const look = new RegExp(`^${parts.map(safe).join("[^/]+")}([^/]+)${safe(last)}$`);
  return [...new Set([...(only ? [] : files), ...folders].filter(path => !not.includes(path)).flatMap(path => look.exec(path)?.[1] ?? []).filter(name => !name.startsWith(".")))].sort();
}

const HOW = "In draw.io: File, Export as, PNG, with \"Include a copy of my diagram\".";
const join = (page: string, to: string): string => posix.join(posix.dirname(page), to);
const nameOf = (picture: string): string => picture.replace(/(?:\.drawio)?\.(?:png|svg)$/i, "");

/** Does a drawing here promise to show a list of another repository? */
export const looksElsewhere = (files: string[], read: (path: string) => Buffer): boolean => files.some(file => file.endsWith(".drawio") && /\scovers="[^"]*[a-z0-9]:/.test(read(file).toString("utf8")));

/** `name` is the one of the repository: links in a drawing are whole addresses at GitHub. `company` holds the files of our other repositories, as they are on main. */
export function checkDrawings(files: string[], read: (path: string) => Buffer, name: string, company?: Files): { found: Finding[]; notes: Notes } {
  const there = new Set(files), folders = new Set<string>(), found: Finding[] = [], notes: Notes = [];
  for (const file of files) for (let end = file.lastIndexOf("/"); end > 0; end = file.lastIndexOf("/", end - 1)) folders.add(file.slice(0, end));
  const add = (file: string, title: string, says: string): void => void found.push({ file, title, says, page: page("drawings") });

  for (const file of files.filter(f => f.endsWith(".drawio"))) {
    const drawing = readDrawing(read(file).toString("utf8")), base = file.slice(0, -".drawio".length), all = [...drawing.shapes.values()], says = naming(drawing);
    if (drawing.packed) add(file, "A drawing that nobody can read", "Its pages are packed, so a pull request can't show what changed. In draw.io: File, Properties, take the tick away from \"Compressed\", and save it again.");

    // 1. The picture is the one of this drawing.
    const pictures = [".png", ".svg"].map(end => base + end).filter(f => there.has(f));
    if (pictures.length === 0 && !there.has(`${base}.pdf`)) add(file, "A drawing without its picture", `There is no ${base}.png beside it. ${HOW}`);
    for (const picture of pictures) {
      const copy = insidePicture(read(picture));
      if (copy === undefined) { add(picture, "A picture that does not know its drawing", `It holds no copy of ${file}, so nobody can tell whether the two are the same. Export it again. ${HOW}`); continue; }
      const before = readDrawing(copy).shapes, changed = [...new Set([...drawing.shapes.keys(), ...before.keys()])].filter(id => drawing.shapes.get(id)?.exact !== before.get(id)?.exact);
      if (changed.length === 0) continue;
      const words = [...new Set(changed.map(id => (drawing.shapes.get(id)?.words || before.get(id)?.words || "").split("\n")[0]!).filter(Boolean))];
      add(picture, "The picture is not the one of its drawing", `${file} changed, and the picture did not${words.length ? `. Look at ${words.slice(0, 3).map(w => `"${w}"`).join(", ")}${words.length > 3 ? `, and ${words.length - 3} more` : ""}` : ""}. Export it again. ${HOW}`);
    }

    // 2. What it links to here is there.
    const mine = `https://github.com/pavedroads/${name}/`;
    for (const { words, links } of all) for (const link of links.filter(l => l.startsWith(mine))) {
      const path = decodeURIComponent(/^(?:blob|tree)\/main\/([^#?]+)/.exec(link.slice(mine.length))?.[1] ?? "").replace(/\/$/, "");
      if (path && !there.has(path) && !folders.has(path)) add(file, "A drawing leads nowhere", `"${words.split("\n")[0]}" leads to ${path}, and there is no ${path} here. Mend the box, and export the picture again.`);
    }

    // 3. It names all that it promises to name.
    const lists = [...new Set(all.flatMap(s => s.covers.split(/[\s,]+/)).filter(Boolean))], not = lists.filter(l => l.startsWith("!")).map(l => l.slice(1).replace(/\/$/, ""));
    for (const list of lists.filter(l => !l.startsWith("!"))) {
      const [, repository, path = ""] = /^(?:([a-z0-9.-]+):)?(.+)$/.exec(list)!, lacks = (names: string[]): string[] => [...new Set(names)].filter(one => !says(one)).map(one => `${one} is not on it`);
      if (repository) {      // The list of somebody else: they could not know of this drawing, so it is a note and no mistake.
        const [from = "", team] = path.split("="), text = company?.[`${repository}/${from}`], names = text === undefined ? undefined : namesElsewhere(from, team, text, name);
        const wrong = !company ? [] : text === undefined ? [`there is no ${from} in ${repository}`] : names ? lacks(names) : [`"${list}" is no list that we can read`];
        if (wrong.length) notes.push(`${file} promises to show all of ${list}, and that is not so any more: ${wrong.join("; ")}.`);
        continue;
      }
      const job = /^\.github\/workflows\/[^/*]+\.ya?ml$/.test(path), one = path === "app.yaml" || job;
      const listed = one || !path.includes("*") ? [] : namesIn(path, files, folders, not);
      const wrong = one && !there.has(path) ? [`there is no ${path} here`] : path.includes("*") && !listed.length ? ["there is nothing like that here any more"] : path === "app.yaml" ? againstApp(read(path).toString("utf8"), drawing)
        : job ? lacks(Object.keys((parse(read(path).toString("utf8")) as { jobs?: object }).jobs ?? {})) : lacks(listed);
      if (wrong.length) add(file, "A drawing that is not true any more", `It promises to show all of ${path}: ${wrong.join("; ")}. Mend it, and export the picture again.`);
      else if (!one && !path.includes("*")) add(file, "A promise that nobody can read", `"covers" says ${path}. Write app.yaml, a workflow, or a list with a star, such as contracts/*`);
    }
  }

  // A drawing that lives in a picture alone hides its words from everybody who searches here, and from the look for private things.
  for (const file of files.filter(f => /\.(png|svg)$/i.test(f) && !there.has(`${nameOf(f)}.drawio`)))
    if (insidePicture(read(file)) !== undefined) add(file, "A drawing hides in a picture", `Its source is not beside it. Open the picture in draw.io, and save it as ${nameOf(file)}.drawio too.`);

  // Whoever can't see it reads its words instead.
  const shown = files.filter(f => f.endsWith(".md")).flatMap(file => [...read(file).toString("utf8").matchAll(/!\[([^\]]*)\]\(([^)\s]+)\.(?:png|svg)\)/g)].map(([, alt = "", picture = ""]) => ({ file, alt, picture })));
  for (const { file, alt, picture } of shown) if (alt.length < 40 && there.has(join(file, `${picture}.drawio`))) add(file, "A drawing without words", `Say in one or two sentences what ${picture} shows, between the brackets of the picture. Not everybody can see it.`);
  if (there.has("README.md") && !shown.some(({ file, picture }) => file === "README.md" && there.has(join(file, `${picture}.drawio`)))) notes.push("README.md shows no drawing yet. What would help somebody who opens this repository for the first time?");
  return { found, notes };
}
