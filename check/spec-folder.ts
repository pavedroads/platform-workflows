// The folder openspec/, looked at by OpenSpec itself, in the one version that all our repositories use.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Finding, page } from "./finding.ts";

type Answer = { items: { id: string; type: string; issues: { level: string; path: string; message: string }[] }[] };

const PROGRAM = join(dirname(fileURLToPath(import.meta.resolve("@fission-ai/openspec"))), "..", "bin", "openspec.js");

export function checkSpecs(folder: string): Finding[] {
  if (!existsSync(join(folder, "openspec"))) return [];
  const home = mkdtempSync(join(tmpdir(), "openspec-"));
  try {
    const ran = spawnSync(process.execPath, [PROGRAM, "validate", "--all", "--strict", "--json", "--no-interactive"], {
      cwd: folder, encoding: "utf8", timeout: 120_000, maxBuffer: 64 * 1024 ** 2,
      env: { PATH: process.env["PATH"] ?? "", HOME: home, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", CI: "1", NO_COLOR: "1" },
    });
    let answer: Answer;
    try { answer = JSON.parse(ran.stdout) as Answer; } catch { throw new Error(`openspec gave no answer (${ran.error?.message ?? `exit ${ran.status}`}): ${ran.stderr.slice(0, 500)}`); }
    // OpenSpec only remarks when a change could never be put into the specs, for example after a wrong title. For us that is a no.
    const found = answer.items.flatMap(item => item.issues.filter(i => i.level !== "INFO" || i.message.includes("Archive would refuse")).map(i => {
      const file = item.type === "change" ? `openspec/changes/${item.id}/${i.path === "file" ? "" : `specs/${i.path}`}` : `openspec/specs/${item.id}/spec.md`;
      return { ...(existsSync(join(folder, file)) ? { file } : {}), title: "The spec is not complete", says: `${item.type} ${item.id}: ${i.message}`, page: page("openspec") };
    }));
    if (ran.status !== 0 && found.length === 0) throw new Error(`openspec ended with ${ran.status}: ${(ran.stderr || ran.stdout).slice(0, 500)}`);
    return found;
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}
