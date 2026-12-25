// A small repository in a folder of its own, for one test.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";

export const NOBODY = "1+somebody@users.noreply.github.com";

export function makeRepository(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), "check-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const git = (...words: string[]): string => execFileSync("git", ["-C", folder, ...words], { encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" } }).trim();
  git("init", "--quiet", "--initial-branch=main");
  const commit = (files: Record<string, string | Buffer | null>, message = "A change", mail = NOBODY): string => {
    for (const [path, text] of Object.entries(files)) {
      if (text === null) { git("rm", "--quiet", path); continue; }
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      writeFileSync(join(folder, path), text);
    }
    git("add", "--all");
    git("-c", "user.name=Somebody", "-c", `user.email=${mail}`, "-c", "commit.gpgsign=false", "commit", "--quiet", "--allow-empty", "-m", message);
    return git("rev-parse", "HEAD");
  };
  return { folder, commit, first: commit({ "README.md": "# Something\n" }, "First commit") };
}
