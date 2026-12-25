// One thing that is wrong: where, what, and what to do now.
export type Finding = { file?: string; line?: number; commit?: string; title: string; says: string; page: string };

/** The page behind an answer. It stands beside this program, so it always fits it. */
export const page = (part: string): string => `https://github.com/pavedroads/workflows/blob/main/docs/check.md#${part}`;

const escape = (text: string): string => text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
const escapeField = (text: string): string => escape(text).replaceAll(":", "%3A").replaceAll(",", "%2C");

/** Two lines: one for the log, and one that GitHub shows beside the changed line. */
export function print(f: Finding): string {
  const where = [f.commit && `commit ${f.commit.slice(0, 9)}`, f.file && `${f.file}${f.line ? `:${f.line}` : ""}`].filter(Boolean).join(", ");
  const place = [f.file && !f.commit && `file=${escapeField(f.file)}`, f.line && !f.commit && `line=${f.line}`, `title=${escapeField(f.title)}`].filter(Boolean).join(",");
  return `${where ? `${where}: ` : ""}${f.says} ${f.page}\n::error ${place}::${escape(`${where ? `${where}: ` : ""}${f.says} ${f.page}`)}\n`;
}
