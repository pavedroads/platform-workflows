// Is this repository in the right shared file, and has Security added the version that was called?
//   node lock/version.ts <app|tool|repository> <owner/repository> <the file that was called, with its version>
import { execFileSync } from "node:child_process";

const TOOLS = ["pave", "golden-paths", "workflows", "clusters", "guardrails", "porthos", "agents"];
const PLAIN = [".github", "deployments", "handbook", "images", "org", "specs", "porthos-results"];

/** What a repository is, by its name. Nobody can choose it in a pull request. */
export const kindOf = (name: string): "app" | "tool" | "repository" => TOOLS.includes(name) ? "tool" : PLAIN.includes(name) || name.startsWith("team-") ? "repository" : "app";

/** Nothing when all is right, or what to do now. */
export function wrong(kind: string, repository: string, called: string, accepted: () => string): string | undefined {
  const right = kindOf(repository.split("/").at(-1)!);
  if (kind === "repository" && right !== "repository") return undefined;      // app.yml and tool.yml call it first, and look at their own version themselves
  if (kind !== right) return `${repository} is ${{ app: "an app", tool: "a tool", repository: "neither an app nor a tool" }[right]}. Call ${right}.yml here, not ${kind}.yml.`;
  const version = called.match(/@refs\/tags\/(v\d+\.\d+\.\d+)$/)?.[1];
  if (!version) return "This is no published version of the shared build, so it checks and signs nothing. Call it by its version, for example @v1.0.0.";
  const versions = accepted().match(new RegExp(`^${kind}: *\\[([^\\]]*)\\]`, "m"))?.[1]?.split(",").map(v => v.replace(/["' ]/g, "")) ?? [];
  if (!versions.includes(version)) return `${version} waits for Security. Until then, take the version before it. The list: github.com/pavedroads/guardrails/blob/main/build-versions.yaml`;
  return undefined;
}

if (import.meta.main) {
  const [kind = "", repository = "", called = ""] = process.argv.slice(2);
  const list = (): string => execFileSync("gh", ["api", "repos/pavedroads/guardrails/contents/build-versions.yaml", "-H", "Accept: application/vnd.github.raw+json"], { encoding: "utf8" });
  const no = wrong(kind, repository, called, list);
  if (no) { console.log(`::error title=Not this way::${no}`); process.exitCode = 1; }
}
