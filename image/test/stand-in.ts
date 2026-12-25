// A folder for one test, with stand-ins for the programs that our scripts call. They answer from files, and write down what they were asked.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import type { TestContext } from "node:test";

export const HOME = join(import.meta.dirname, "..", ".."), DIGEST = `sha256:${"b".repeat(64)}`;
export const DOCKERFILE = `FROM ghcr.io/pavedroads/images/java-25:2026.12.25@${DIGEST}\nCOPY build/app.jar /app/\nENTRYPOINT ["/usr/bin/java", "-jar", "/app/app.jar"]\n`;
export const CARD = "apiVersion: pavedroads.dev/v1\nkind: Image\nname: java-25\nuse: base\nends: 2099-09   # a guess\n";
export const proof = (name: string, use: string): string => JSON.stringify([{ verificationResult: { statement: { predicate: { name, use } } } }]);

const PROGRAMS: Record<string, string> = {
  // "silent" and "no-proof" hold what gh says, "busy" how often GitHub gives no answer before it gives one.
  gh: `printf '%s\\n' "$*" >> "$ANSWERS/asked"
give() { [ -f "$ANSWERS/$1" ] && cat "$ANSWERS/$1" && exit 0; echo "gh: Not Found (HTTP 404)" >&2; exit 1; }
[ -f "$ANSWERS/silent" ] && { cat "$ANSWERS/silent" >&2; exit 1; }
if [ -s "$ANSWERS/busy" ]; then left=$(cat "$ANSWERS/busy"); printf %s "\${left#x}" > "$ANSWERS/busy"; echo "gh: Service Unavailable (HTTP 503)" >&2; exit 1; fi
case "$*" in
  *contents/Dockerfile?ref=abc123*) give Dockerfile ;;
  *pavedroads/images/contents/*) give card.yaml ;;
  *contents/blocked.yaml*) give blocked.yaml ;;
  "attestation verify"*) [ ! -f "$ANSWERS/no-proof" ] || { cat "$ANSWERS/no-proof" >&2; exit 1; }; give proof ;;
esac
exit 1`,
  // Our own programs run for real, but for the words that would ask the registry or write a draft.
  node: `case "$*" in
  *"lock.ts find "*) cat "$ANSWERS/find" ;;
  *"lock.ts today "*) echo "FROM ghcr.io/pavedroads/images/$3:today" ;;
  *"lock.ts public "*) echo public ;;
  *"draft.ts "*) shift; echo "draft $*" >> "$ANSWERS/asked"; cat "$ANSWERS/draft-$1" ;;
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
    put(path: string, text: string | Buffer): void { mkdirSync(dirname(join(work, path)), { recursive: true }); writeFileSync(join(work, path), text); },
    /** Runs one of our scripts there, and says how it ended, what it said, what it asked and what it handed on. */
    run: (script: string, more: Record<string, string> = {}) => it.ran("bash", script, [], more),
    ran(program: string, script: string, words: string[] = [], more: Record<string, string> = {}) {
      const ran = spawnSync(program, [join(HOME, script), ...words], {
        cwd: work, encoding: "utf8",
        env: {
          PATH: [programs, process.env["PATH"]].join(delimiter), NODE: process.execPath, ANSWERS: at, PAUSE: "0", TMPDIR: folder, GITHUB_OUTPUT: join(folder, "output"), GITHUB_STEP_SUMMARY: join(folder, "summary"),
          GITHUB_REPOSITORY: "pavedroads/refunds", GITHUB_SHA: "abc123", GITHUB_REF: "refs/heads/main", SIGNER: "https://github.com/pavedroads/workflows/.github/workflows/app.yml@refs/tags/v1.0.0", ...more,
        },
      });
      return { status: ran.status, says: ran.stdout + ran.stderr, asked: read(join(at, "asked")), output: read(join(folder, "output")), summary: read(join(folder, "summary")), built: read(join(at, "built")), request: read(join(work, "pave-request.json")) };
    },
  };
  return it;
}
