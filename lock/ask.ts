// Asks GitHub for one file, as text. A busy minute is no answer, so it asks three times before it gives up.
//   node lock/ask.ts <path> [<what to say when the file is not there>]
// Ends with 1 when the file is not there, and with 2 when GitHub gave no answer. Then nobody made a mistake, and the message says so.
import { spawnSync } from "node:child_process";

export class NotThere extends Error { }
export class NoAnswer extends Error { }

const PAUSE = Number(process.env["PAUSE"] ?? 5);      // seconds before the second try, and three times as long before the third. A test waits less

export function fileAtGitHub(path: string): string {
  let why = "";
  for (const pause of [0, PAUSE, 3 * PAUSE]) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, pause * 1000);
    const { status, stdout, stderr, error } = spawnSync("gh", ["api", path, "-H", "Accept: application/vnd.github.raw+json"], { encoding: "utf8", timeout: 30_000 });
    if (status === 0) return stdout;
    why = (stderr || error?.message || "").trim().split("\n")[0] || "not a word";
    if (why.includes("HTTP 404")) throw new NotThere(`GitHub has no ${path}`);
  }
  throw new NoAnswer(`GitHub did not give us ${path} (${why})`);
}

const line = (title: string, says: string): string => `::error title=${title}::${says.replaceAll("%", "%25").replaceAll("\n", "%0A")}`;
/** The one message for a silent GitHub. */
export const silent = (error: Error, title: string): string => line(`${title}. Start the run again`, `${error.message}. It is not your mistake.`);

if (import.meta.main) {
  const [path = "", missing] = process.argv.slice(2);
  try {
    process.stdout.write(fileAtGitHub(path));
  } catch (error) {
    const no = error instanceof NotThere;
    console.error(no ? line("Nothing is signed", missing ?? error.message) : silent(error as Error, "Could not be checked, so nothing is signed"));
    process.exitCode = no ? 1 : 2;
  }
}
