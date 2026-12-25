// What must never stand in public: an address of a private network, a personal e-mail address, a key.
// An answer says where it stands and what kind it is. It never repeats what was found.
// Every pattern begins only where no letter, digit or dash stands before it. Otherwise one long line could keep it busy for hours.
import { type Finding, page } from "./finding.ts";

// Each network by its first numbers and the size of the part that is the same for all of its addresses.
type Network = readonly [first: string, bits: number];
// Networks of the demo itself. Whoever starts it gets the same ones, so they lead to nobody. "10.0.0" stands in examples everywhere, and the last one is Docker's own, the same on every computer.
const OURS: Network[] = [["10.213.7", 24], ["10.200", 16], ["10.42", 16], ["10.43", 16], ["10.0.2", 24], ["10.0.0", 24], ["172.17.0", 24]];
// Private networks (RFC 1918 and 6598). 198.18.0.0/15 is a range for tests, so it is not among them.
const PRIVATE: Network[] = [["10", 8], ["172.16", 12], ["192.168", 16], ["100.64", 10]];

const number = (address: string): number => [...address.split("."), 0, 0, 0].slice(0, 4).reduce<number>((sum, part) => sum * 256 + Number(part), 0);
const isIn = (address: string) => ([first, bits]: Network): boolean => Math.floor(number(address) / 2 ** (32 - bits)) === Math.floor(number(first) / 2 ** (32 - bits));

function isPrivateAddress(address: string, bits = 16): boolean {
  if (address.split(".").some(part => Number(part) > 255)) return false;
  if (address.endsWith(".0.0") && bits <= 16) return false;      // a whole range names no machine
  return PRIVATE.some(isIn(address)) && !OURS.some(isIn(address));
}

// Domains that belong to nobody (RFC 2606 and 6761), our own, and accounts of machines.
const NOBODY = /(^|\.)(example|invalid|test|localhost|example\.(com|org|net)|pavedroads\.(dev|internal|localhost)|users\.noreply\.github\.com|iam\.gserviceaccount\.com)$/i;
const GITHUB = /^(git|noreply|support)@github\.com$/i;
// "icon@2x.png" and "getty@tty1.service" are names of files, not addresses.
const FILE = /\.(png|jpe?g|gif|svg|webp|ico|css|m?js|ts|json|ya?ml|md|html?|txt|service|socket|timer|target|mount|path|slice|scope|conf)$/i;
const isPersonal = (address: string): boolean => {
  const domain = address.slice(address.lastIndexOf("@") + 1);
  return !NOBODY.test(domain) && !GITHUB.test(address) && !FILE.test(domain);
};

const IPV4 = /(?<![\w.])(\d{1,3}(?:\.\d{1,3}){3})(?:\/(\d{1,2}))?(?!\.?\d)/g;
const IPV6 = /(?<![0-9a-z:])(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):[0-9a-f:]*[0-9a-f](?![0-9a-z])/i;      // "fd00::/8" is a range and ends with ":"
const HOST = /(?<![\w.-])[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:ts\.net|fritz\.box|home\.arpa|lan)(?![\w-]|\.\w)|(?:\/\/|@)[a-z0-9-]+\.local(?![\w-]|\.\w)/i;
const MAIL = /(?<![a-z0-9._%+'-])[a-z0-9._%+'-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}(?![\w-])/gi;
const DRAWING = /\b(?:d|points|transform|viewBox)="[^"]*"/g;                  // numbers in a drawing often look like addresses

const KEYS: [RegExp, string][] = [
  [/\bgh[pousr]_[A-Za-z0-9]{36,}|\bgithub_pat_[A-Za-z0-9_]{60,}/, "a token of GitHub"],
  [/\b(?:AKIA|ASIA)(?![0-9A-Z]*EXAMPLE)[0-9A-Z]{16}\b/, "a key of Amazon"],
  [/\bAIza[0-9A-Za-z_-]{35}/, "a key of Google"],
  [/\bxox[abeoprs]-[A-Za-z0-9-]{10,}/, "a token of Slack"],
  [/(?<![\w-])sk-(?:ant-|proj-)?(?=[A-Za-z0-9_-]{0,200}\d)[A-Za-z0-9_-]{32,}/, "a key for a model"],
  [/\b[sr]k_live_[0-9A-Za-z]{20,}/, "a key for payments"],
  [/\bnpm_[A-Za-z0-9]{36}\b/, "a token of npm"],
  [/\bglpat-[A-Za-z0-9_-]{20}/, "a token of GitLab"],
  [/\btskey-[a-z]+-[A-Za-z0-9]{6,}/, "a key of a private network"],
  [/\bAGE-SECRET-KEY-1[0-9A-Z]{50,}/, "a private key"],
  [/\bhv[bsr]\.[A-Za-z0-9_-]{24,}|(?<![\w$.])[bsr]\.(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Z])[A-Za-z0-9]{24}(?![\w(])/, "a token of a key service"],
  [/(?<![\w-])eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}/, "a signed pass"],
];
// The words alone are harmless, for example in a test. Letters of a key have to follow, in the same line or after it.
const PEM = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----(?:\\[nr]|[\s"'`,+|>]|[A-Za-z-]+: [^\n]*\n)*[A-Za-z0-9+/=]{16}/g;

const CHANGE = "Everybody could read it from the moment it was pushed. So change this key now, then take it out here.";
const TAKE = "Everybody could read it from the moment it was pushed. Take it out, and write a name in its place.";
const MAILS = "Take it out. In an example write one that ends with .example.";

/** Every private thing in a text, each with its line. */
export function privateThings(text: string): { line: number; what: string; fix: string }[] {
  const found: { line: number; what: string; fix: string }[] = [];
  const add = (line: number, what: string, fix: string): void => { if (!found.some(f => f.line === line && f.what === what)) found.push({ line, what, fix }); };
  for (const key of text.matchAll(PEM)) add(text.slice(0, key.index).split("\n").length, "a private key", CHANGE);
  text.split("\n").forEach((whole, at) => {
    const line = at + 1, content = whole.replace(DRAWING, "");
    for (const [form, what] of KEYS) if (form.test(content)) add(line, what, CHANGE);
    if ([...content.matchAll(IPV4)].some(m => isPrivateAddress(m[1]!, m[2] ? Number(m[2]) : undefined)) || IPV6.test(content)) add(line, "an address of a private network", TAKE);
    if (HOST.test(content)) add(line, "the name of a machine in a private network", TAKE);
    if ([...content.matchAll(MAIL)].some(m => isPersonal(m[0]))) add(line, "a personal e-mail address", MAILS);
  });
  return found.sort((a, b) => a.line - b.line);
}

/** What a person could read in a file that is not text. */
export const readable = (bytes: Buffer): string => bytes.toString("latin1").replace(/[^\x20-\x7e\n]+/g, "\n").split("\n").filter(run => run.length > 11).join("\n");

export const isText = (bytes: Buffer): boolean => !bytes.subarray(0, 8000).includes(0);

/** One file: its name and what stands in it. */
export function privateInFile(path: string, bytes: Buffer): Finding[] {
  const text = isText(bytes);
  const inside = privateThings(text ? bytes.toString("utf8") : readable(bytes)).map(f => ({ file: hidden(path), ...(text ? { line: f.line } : {}), title: "Nothing private in public", says: `Here stands ${f.what}. ${f.fix}`, page: page("private") }));
  const named = privateThings(path).map(f => ({ file: hidden(path), title: "Nothing private in public", says: `The name of this file holds ${f.what}. Give it another name.`, page: page("private") }));
  return [...named, ...inside];
}

/** The path, without whatever private thing stands in it. */
export const hidden = (path: string): string => path.split("/").map(part => privateThings(part).length > 0 ? "***" : part).join("/");

/** GitHub's own address for an account, which leads to no mailbox. */
export const isNoReply = (address: string): boolean => /@users\.noreply\.github\.com$/i.test(address) || address.toLowerCase() === "noreply@github.com";
