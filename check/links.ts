// Links between our own pages. A page of somebody else can be away for an hour, and no merge of ours should wait for it, so those are left alone.
import { posix } from "node:path";
import { type Finding, page } from "./finding.ts";

const GITHUB = /^(issues|pulls|releases|actions|discussions|wiki|security|labels|compare|commits|tags|blob|tree)(\/|$)/;

/** The text without what GitHub shows letter for letter. Lines stay where they are. */
const withoutCode = (text: string): string => text
  .replace(/^( {0,3})(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\2[`~]*[ \t]*$|(?![\s\S]))/gm, block => block.replace(/[^\n]/g, " "))
  .replace(/<!--[\s\S]*?-->/g, block => block.replace(/[^\n]/g, " "))
  .replace(/(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, block => block.replace(/[^\n]/g, " "));

/** The names that GitHub gives to the headings of a page. */
export function anchors(text: string): Set<string> {
  const names = new Set<string>(), seen = new Map<string, number>();
  const code = text.replace(/^( {0,3})(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\2[`~]*[ \t]*$|(?![\s\S]))/gm, "");
  for (const [, title = ""] of code.matchAll(/^ {0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)) {
    const name = title.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[^>]*>/g, "").toLowerCase().replace(/[^\p{L}\p{N}\p{M}\p{Pc} -]/gu, "").replaceAll(" ", "-");
    const times = seen.get(name) ?? 0;
    names.add(times ? `${name}-${times}` : name);
    seen.set(name, times + 1);
  }
  for (const [, name = ""] of code.matchAll(/<[a-z][^>]*\s(?:id|name)="([^"]+)"/gi)) names.add(name);
  return names;
}

/** Starter code of `platform-golden-paths`: the files of one type are laid over those of their language before anybody reads them. */
const laidOver = (file: string): string => file.replace(/^start\/([^/]+)\/types\/[^/]+\//, "start/$1/");

const LINK = /!?\[(?:[^\[\]]|\[[^\]]*\])*\]\(\s*(?:<([^>\n]*)>|([^\s()]*(?:\([^\s()]*\)[^\s()]*)*))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)|^ {0,3}\[[^\]\n]+\]:\s*(?:<([^>\n]*)>|(\S+))|<(?:a|img)\s[^>]*?(?:href|src)="([^"]*)"/gm;

export function brokenLinks(files: string[], read: (path: string) => string): Finding[] {
  const there = new Set<string>(files);
  for (const file of files) for (let folder = posix.dirname(file); folder !== "."; folder = posix.dirname(folder)) there.add(folder);
  const found: Finding[] = [];
  for (const file of files.filter(f => /\.(md|markdown)$/i.test(f))) {
    const text = withoutCode(read(file));
    for (const link of text.matchAll(LINK)) {
      const target = link.slice(1).find(part => part !== undefined) ?? "";
      if (target === "" || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) continue;       // another site
      const line = text.slice(0, link.index).split("\n").length;
      const add = (says: string): void => void found.push({ file, line, title: "A link leads nowhere", says, page: page("links") });
      const [path = "", anchor = ""] = target.split("#");
      let to = file;
      if (path !== "") {
        let plain: string;
        try { plain = decodeURIComponent(path.split("?")[0]!); } catch { add(`"${target}" is no address.`); continue; }
        const from = (start: string): string => posix.normalize(plain.startsWith("/") ? plain.slice(1) || "." : posix.join(posix.dirname(start), plain)).replace(/\/$/, "");
        to = [from(file), from(laidOver(file))].find(place => there.has(place)) ?? from(file);
        if (to === ".." || to.startsWith("../") || to === "." || GITHUB.test(to)) continue;      // a page that GitHub makes, such as ../../issues
        if (!there.has(to)) { add(`"${target}" leads nowhere. There is no ${to} here.`); continue; }
      }
      if (anchor && /\.(md|markdown)$/i.test(to) && !anchors(read(to)).has(decodeURIComponent(anchor).toLowerCase())) add(`"${target}" leads to a part that is not on that page.`);
    }
  }
  return found;
}
