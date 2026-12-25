// What Git knows about this change. Everything it says is only text for us: no file of the repository is ever run.
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, readlinkSync } from "node:fs";
import { join } from "node:path";

export type Commit = { id: string; author: string; committer: string; message: string; added: { file: string; line: number; text: string }[] };

export class Repository {
  readonly folder: string;
  constructor(folder: string) { this.folder = folder; }

  git(...words: string[]): string {
    return execFileSync("git", ["-C", this.folder, "-c", "core.quotePath=false", ...words], { encoding: "utf8", maxBuffer: 1024 ** 3, stdio: ["ignore", "pipe", "pipe"] });
  }

  /** Every file at this commit. What a program made beside them does not count. */
  files(): string[] {
    return this.git("ls-files", "-z").split("\0").filter(Boolean);
  }

  /** The bytes of a file. For a link: where it leads, and never what lies there. For a repository inside this one: nothing. */
  read(path: string): Buffer {
    const whole = join(this.folder, path), kind = lstatSync(whole);
    if (kind.isSymbolicLink()) return Buffer.from(readlinkSync(whole));
    return kind.isFile() ? readFileSync(whole) : Buffer.alloc(0);
  }

  /** The commits of a change with the lines that each one added. "from..to", or only "to" for everything up to it. */
  commits(range: string): Commit[] {
    const mark = "\x01";
    const all = this.git("log", "-p", "--unified=0", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", "--diff-merges=off", "--src-prefix=a/", "--dst-prefix=b/",
      `--format=${mark}%H%x00%ae%x00%ce%x00%B%x00`, range, "--");
    return all.split(mark).filter(part => /^[0-9a-f]{40}\0/.test(part)).map(part => {
      const [id = "", author = "", committer = "", message = "", ...rest] = part.split("\0");
      return { id, author, committer, message, added: addedLines(rest.join("\0")) };
    });
  }
}

function addedLines(diff: string): Commit["added"] {
  const added: Commit["added"] = [];
  let file = "", line = 0, inside = false;
  for (const text of diff.split("\n")) {
    if (text.startsWith("diff --git ")) inside = false;
    else if (!inside && text.startsWith("+++ ")) file = text.slice(4).replace(/^"?b\//, "").replace(/"?\t?$/, "");
    else if (text.startsWith("@@ ")) { inside = true; line = Number(text.match(/\+(\d+)/)?.[1] ?? 0); }
    else if (inside && text.startsWith("+")) added.push({ file, line: line++, text: text.slice(1) });
  }
  return added;
}
