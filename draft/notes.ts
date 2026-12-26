// The number and the text of the next version (company-specs/release).
export type Size = "patch" | "minor" | "major";
export type Change = { text: string; number?: number; writer?: string; read?: string; size: Size; explains?: string; before?: string };
export type Made = { images: string[]; files: string[]; commit: string; signer: string; repository: string };

const SIZES: Size[] = ["patch", "minor", "major"];
export const sizeOf = (labels: string[]): Size => SIZES.findLast(size => labels.includes(size)) ?? "patch";

const parts = (version: string): number[] | undefined => version.match(/^v(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
export const isVersion = (tag: string): boolean => parts(tag) !== undefined;
export const compareVersions = (a: string, b: string): number => {
  const [x = [], y = []] = [parts(a), parts(b)];
  return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]!;
};

/** The first is v1.0.0. After that the largest change since the highest number ever used decides. */
export function nextVersion(highest: string | undefined, sizes: Size[]): string {
  const [major = 0, minor = 0, patch = 0] = highest ? parts(highest)! : [];
  if (!highest) return "v1.0.0";
  if (sizes.includes("major")) return `v${major + 1}.0.0`;
  return sizes.includes("minor") ? `v${major}.${minor + 1}.0` : `v${major}.${minor}.${patch + 1}`;
}

/** What Pave and the build write at the end of a draft, and read back from it. Each stands at the beginning of its own line. */
export const lineOf = (body: string, word: "Image" | "Commit" | "Run record"): string | undefined => body.match(new RegExp(`^${word}: (\\S+)[ \\t\\r]*$`, "m"))?.[1];
/** Pave writes the number of the run record into a draft when somebody asked for this version. From then on the build leaves it alone. */
export const isFrozen = (body: string): boolean => lineOf(body, "Run record") !== undefined;

// GitHub calls everybody whose name stands behind an at sign, and a line that begins like one of ours would be read as one of ours.
const harmless = (text: string): string => text.replace(/\s+/g, " ").replace(/@(?=\w)/g, "").trim();

const line = (c: Change): string => {
  // The check of pave-approval says both: "Leila wrote it, Sofia read it". Without it we only know the account that opened the pull request.
  const who = c.read ? harmless(c.read).replace(/\.$/, "") : c.writer && `written by ${harmless(c.writer)}`;
  const about = [c.number && `#${c.number}`, who, c.before && harmless(c.before)].filter(Boolean).join("; ");
  return `- ${harmless(c.text).replace(/\.$/, "")}${about ? ` (${about})` : ""}\n${c.explains ? `  > ${harmless(c.explains).slice(0, 1000)}\n` : ""}`;
};

const MOST = 200;
const list = (changes: Change[]): string => changes.slice(0, MOST).map(line).join("") + (changes.length > MOST ? `- and ${changes.length - MOST} more\n` : "");

/** What is new since the version that is Latest, for whoever reads it. */
export function whatIsNew(latest: string | undefined, changes: Change[]): string {
  const back = changes.filter(c => c.before), breaking = changes.filter(c => !c.before && c.size === "major"), rest = changes.filter(c => !c.before && c.size !== "major");
  return [
    `${latest ? `What is new since ${latest}` : "The first version"}.\n`,
    ...(back.length > 0 ? [`## This was in a version before\n\n${list(back)}`] : []),
    ...(breaking.length > 0 ? [`## You have to change something\n\n${list(breaking)}`] : []),
    ...(rest.length > 0 ? [`${breaking.length + back.length > 0 ? "## Also new\n\n" : ""}${list(rest)}`] : []),
  ].join("\n");
}

/** How anybody can check it, and the lines that Pave reads. Always the end of the text. */
export function proofs({ images, files, commit, signer, repository }: Made): string {
  const code = (lines: string[]): string => `\`\`\`bash\n${lines.join("\n")}\n\`\`\`\n\n`;
  const short = files.map(f => `gh attestation verify ${f} --owner pavedroads --signer-repo pavedroads/platform-workflows`);
  const strict = [...files, ...images.map(i => `oci://${i}`)].map(f => `gh attestation verify ${f} --repo ${repository} --cert-identity ${signer} --source-ref refs/heads/main --source-digest ${commit} --deny-self-hosted-runners`);
  const check = strict.length === 0 ? "" : `${PROOFS}\n\n${short.length > 0 ? `${code(short)}In a script, the strict way:\n\n` : ""}${code(strict)}`;
  return `${check}${images.map(i => `Image: ${i}\n`).join("")}Commit: ${commit}\n`;
}
const PROOFS = "## Is it ours?";

/** The same text with other proofs, for example once the files are there. A run record stays the last line. */
export function withProofs(body: string, made: Made): string {
  const record = lineOf(body, "Run record"), end = Math.min(...[PROOFS, "Image: ", "Commit: "].map(word => body.startsWith(word) ? 0 : body.indexOf(`\n${word}`) + 1 || body.length));
  return `${body.slice(0, end)}${proofs(made)}${record ? `Run record: ${record}\n` : ""}`;
}
