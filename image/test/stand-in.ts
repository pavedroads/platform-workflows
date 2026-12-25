// A folder for one test, with stand-ins for the programs that our scripts call. They answer from files, and write down what they were asked.
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import type { TestContext } from "node:test";

export const HOME = join(import.meta.dirname, "..", ".."), DIGEST = `sha256:${"b".repeat(64)}`, NUMBER = "1510921210";
export const DOCKERFILE = `FROM ghcr.io/pavedroads/images/java-25:2026.12.25@${DIGEST}\nCOPY build/app.jar /app/\nENTRYPOINT ["/usr/bin/java", "-jar", "/app/app.jar"]\n`;
export const CARD = "apiVersion: pavedroads.dev/v1\nkind: Image\nname: java-25\nuse: base\nends: 2099-09   # a guess\n";
/** What `gh` says about a signature that it believes: what stands in it, and which repository made it, by GitHub's number and by the name it had then. */
export const proof = (name: string, use: string, repository = "pavedroads/product-api-refunds", number = NUMBER): string =>
  JSON.stringify([{ verificationResult: { statement: { predicate: { name, use } }, signature: { certificate: { sourceRepositoryIdentifier: number, sourceRepositoryURI: `https://github.com/${repository}` } } } }]);

const PROGRAMS: Record<string, string> = {
  // "silent" and "no-proof" hold what gh says, "busy" how often GitHub gives no answer before it gives one.
  gh: `printf '%s\\n' "$*" >> "$ANSWERS/asked"
give() { [ -f "$ANSWERS/$1" ] && cat "$ANSWERS/$1" && exit 0; echo "gh: Not Found (HTTP 404)" >&2; exit 1; }
[ -f "$ANSWERS/silent" ] && { cat "$ANSWERS/silent" >&2; exit 1; }
if [ -s "$ANSWERS/busy" ]; then left=$(cat "$ANSWERS/busy"); printf %s "\${left#x}" > "$ANSWERS/busy"; echo "gh: Service Unavailable (HTTP 503)" >&2; exit 1; fi
case "$*" in
  *"contents/Dockerfile?ref=$GITHUB_SHA"*) give Dockerfile ;;
  *pavedroads/platform-images/contents/*) give card.yaml ;;
  *contents/blocked.yaml*) give blocked.yaml ;;
  *contents/build-versions.yaml*) give build-versions.yaml ;;
  "attestation verify"*) [ ! -f "$ANSWERS/no-proof" ] || { cat "$ANSWERS/no-proof" >&2; exit 1; }
    all="$*"; case "$all" in *" --repo "*) wants=\${all#* --repo }; grep -qF '"https://github.com/'"\${wants%% *}"'"' "$ANSWERS/proof" || { printf '\\nError: verifying with issuer "sigstore.dev"\\n' >&2; exit 1; } ;; esac
    give proof ;;
esac
exit 1`,
  // Our own programs run for real, but for the words that would ask the registry, or write a draft where a test only wants to know what was asked.
  node: `said() { shift; echo "$*" >> "$ANSWERS/asked"; }
case "$*" in
  *"lock.ts find "*) said "$@"; cat "$ANSWERS/find" ;;
  *"lock.ts today "*) echo "FROM ghcr.io/pavedroads/images/$3:today" ;;
  *"lock.ts public "*) said "$@"; echo public ;;
  *"lock.ts "[cp]*) [ -f "$ANSWERS/$2" ] || exec "$NODE" "$@"; said "$@"; cat "$ANSWERS/$2" ;;
  *"draft.ts "*) [ -f "$ANSWERS/draft-$2" ] || exec "$NODE" "$@"; shift; echo "draft $*" >> "$ANSWERS/asked"; cat "$ANSWERS/draft-$1" ;;
  *) exec "$NODE" "$@" ;;
esac`,
  curl: `cat "$ANSWERS/images.tgz"`,
  docker: `printf 'docker %s\\n' "$*" >> "$ANSWERS/asked"
case "$1 $2" in
  "buildx build") for word; do case "$word" in work/*/Dockerfile) at=$(dirname "$word"); cp "$word" "$ANSWERS/built" ;; esac; done
    cp "$ANSWERS/metadata.json" "$at/metadata.json"; cp "$ANSWERS/image.tar" "$at/image.tar" ;;
  "run --rm") cat "$ANSWERS/parts.json" ;;
esac`,
};

export function place(t: TestContext, answers: Record<string, string | Buffer | undefined>) {
  const folder = mkdtempSync(join(tmpdir(), "script-")), at = join(folder, "answers"), programs = join(folder, "programs"), work = join(folder, "work");
  t.after(() => rmSync(folder, { recursive: true }));
  for (const each of [at, programs, work]) mkdirSync(each);
  for (const [name, text] of Object.entries(PROGRAMS)) { writeFileSync(join(programs, name), `#!/usr/bin/env bash\n${text}\n`); chmodSync(join(programs, name), 0o755); }
  const all = { Dockerfile: DOCKERFILE, "card.yaml": CARD, "blocked.yaml": "# nothing\n", proof: proof("java-25", "base"), find: "", ...answers };
  for (const [name, text] of Object.entries(all)) if (text !== undefined) writeFileSync(join(at, name), text);
  symlinkSync(HOME, join(work, ".pavedroads"));
  const read = (path: string): string => existsSync(path) ? readFileSync(path, "utf8") : "";
  const it = {
    work,
    env: (more: Record<string, string> = {}): Record<string, string> => ({
      PATH: [programs, process.env["PATH"]].join(delimiter), NODE: process.execPath, ANSWERS: at, PAUSE: "0", TMPDIR: folder, GITHUB_OUTPUT: join(folder, "output"), GITHUB_STEP_SUMMARY: join(folder, "summary"),
      GITHUB_REPOSITORY: "pavedroads/product-api-refunds", GITHUB_REPOSITORY_ID: NUMBER, GITHUB_SHA: "abc123", GITHUB_REF: "refs/heads/main", SIGNER: "https://github.com/pavedroads/platform-workflows/.github/workflows/app.yml@refs/tags/v1.2.0", ...more,
    }),
    put(path: string, text: string | Buffer): void { mkdirSync(dirname(join(work, path)), { recursive: true }); writeFileSync(join(work, path), text); },
    asked: (): string => read(join(at, "asked")),
    /** Runs one of our scripts there, and says how it ended, what it said, what it asked and what it handed on. */
    run: (script: string, more: Record<string, string> = {}) => it.ran("bash", script, [], more),
    ran(program: string, script: string, words: string[] = [], more: Record<string, string> = {}) {
      const ran = spawnSync(program, [join(HOME, script), ...words], { cwd: work, encoding: "utf8", env: it.env(more) });
      return { status: ran.status, says: ran.stdout + ran.stderr, asked: it.asked(), output: read(join(folder, "output")), summary: read(join(folder, "summary")), built: read(join(at, "built")), request: read(join(work, "pave-request.json")) };
    },
  };
  return it;
}

export const tar = (t: TestContext, name: string, files: Record<string, string>): Buffer => {
  const p = place(t, {});
  for (const [path, text] of Object.entries(files)) p.put(`tar/${path}`, text);
  execFileSync("tar", [name.endsWith("gz") ? "-czf" : "-cf", join(p.work, name), "-C", join(p.work, "tar"), ...Object.keys(files)]);
  return readFileSync(join(p.work, name));
};

/** What the builder leaves behind: which image it pushed, the same one as a file, and the list of its parts. */
export const made = (t: TestContext, pushed = DIGEST, parts = 2): Record<string, string | Buffer> => ({
  "metadata.json": JSON.stringify({ "containerimage.digest": pushed }), "image.tar": tar(t, "image.tar", { "index.json": JSON.stringify({ manifests: [{ digest: DIGEST }] }) }),
  "parts.json": JSON.stringify({ packages: Array.from({ length: parts }, () => ({})) }),
});
