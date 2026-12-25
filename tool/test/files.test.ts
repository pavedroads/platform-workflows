import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it, type TestContext } from "node:test";

const HOME = join(import.meta.dirname, "..", "..");

function place(t: TestContext, files: Record<string, string>) {
  const folder = mkdtempSync(join(tmpdir(), "tool-")), runner = join(folder, ".runner");
  t.after(() => rmSync(folder, { recursive: true }));
  mkdirSync(runner);
  for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), text); }
  const run = (script: string, env: Record<string, string>) => {
    const { status, stdout, stderr } = spawnSync("bash", [join(HOME, script)], { cwd: folder, encoding: "utf8", env: { PATH: process.env["PATH"], RUNNER_TEMP: runner, GITHUB_OUTPUT: join(folder, "output"), GITHUB_REPOSITORY: "pavedroads/platform-pave", ...env } });
    return { status, says: stdout + stderr };
  };
  const git = (...args: string[]): string => execFileSync("git", ["-C", join(folder, "theirs"), "-c", "user.name=Leila", "-c", "user.email=leila@checkout.example", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" }).trim();
  return { folder, runner, run, git, listOf: (tar: string) => execFileSync("tar", ["-tf", tar], { encoding: "utf8" }).split("\n").filter(l => l && !l.endsWith("/")).sort() };
}
const images = (...all: [string, string][]): string => JSON.stringify(all.map(([name, folder]) => ({ name, folder })));

describe("what the first job hands on", () => {
  it("is build/ of each image and exactly the files that tool.yaml names", t => {
    const p = place(t, { "build/main.js": "1", "portal/build/page.html": "2", "release/pave.tgz": "3", "release/not-named": "4", "secret.txt": "5" });
    assert.deepEqual(p.run("image/pack.sh", { IMAGES: images(["pave", "."], ["portal", "portal"]), FILES: '["pave.tgz"]' }), { status: 0, says: "" });
    assert.deepEqual(p.listOf(join(p.runner, "files.tar")), ["./images/pave/build/main.js", "./images/portal/build/page.html", "./release/pave.tgz"]);
  });
  it("One file breaks", t => {
    const p = place(t, { "release/pave-linux-x64": "1", "release/pave-macos-arm64": "2" });
    const { status, says } = p.run("image/pack.sh", { IMAGES: "[]", FILES: '["pave-linux-x64","pave-macos-arm64","pave-windows-x64.exe"]' });
    assert.equal(status, 1);
    assert.match(says, /release\/pave-windows-x64\.exe, because tool\.yaml names it/);
  });
  it("says which folder is empty", t => assert.match(place(t, {}).run("image/pack.sh", { IMAGES: images(["portal", "portal"]) }).says, /has to leave its files in portal\/build\//));
});

describe("what the last job signs", () => {
  const handed = (t: TestContext, files: Record<string, string>) => {
    const p = place(t, files);
    execFileSync("tar", ["-cf", join(p.folder, "files.tar"), "-C", join(p.folder, "handed-over"), "."]);
    return p;
  };
  it("is the files that tool.yaml names at this commit, and nothing more that was handed over", t => {
    const p = handed(t, { "handed-over/release/pave.tgz": "good", "handed-over/release/more": "bad" });
    assert.equal(p.run("tool/files.sh", { IMAGES: "{}", FILES: '["pave.tgz"]' }).status, 0);
    assert.deepEqual(readdirSync(join(p.folder, "release")), ["pave.tgz"]);
    assert.equal(readFileSync(join(p.folder, "output"), "utf8"), "any=true\n");
  });
  it("leaves the draft a draft when a file is missing or is only a link", t => {
    const p = place(t, { "handed-over/release/other": "1" });
    symlinkSync("/etc/hostname", join(p.folder, "handed-over", "release", "link"));
    execFileSync("tar", ["-cf", join(p.folder, "files.tar"), "-C", join(p.folder, "handed-over"), "."]);
    for (const file of ["pave.tgz", "link"]) {
      const { status, says } = p.run("tool/files.sh", { IMAGES: "{}", FILES: JSON.stringify([file]) });
      assert.equal(status, 1);
      assert.match(says, /The draft stays a draft/);
      rmSync(join(p.folder, "release"), { recursive: true }); rmSync(join(p.folder, "handed"), { recursive: true });
    }
  });
  it("is the whole repository at this commit, for a tool that others read by its tag", t => {
    const p = place(t, { "theirs/types/api.yaml": "one", "theirs/README.md": "two" });
    p.git("init", "-q"); p.git("add", "-A"); p.git("commit", "-qm", "One");
    const commit = p.git("rev-parse", "HEAD");
    writeFileSync(join(p.folder, "theirs", "planted"), "not in the commit");
    assert.equal(p.run("tool/files.sh", { IMAGES: "{}", FILES: "[]", GITHUB_SHA: commit, GITHUB_REPOSITORY: "pavedroads/platform-golden-paths" }).status, 0);
    assert.deepEqual(p.listOf(join(p.folder, "release", "platform-golden-paths.tgz")), ["platform-golden-paths/README.md", "platform-golden-paths/types/api.yaml"]);
  });
  it("is nothing for a tool that makes images only", t => {
    const p = place(t, {});
    assert.equal(p.run("tool/files.sh", { IMAGES: '{"people":{"digest":"sha256:0","signed":true}}', FILES: "[]" }).status, 0);
    assert.equal(readFileSync(join(p.folder, "output"), "utf8"), "any=false\n");
  });
});
