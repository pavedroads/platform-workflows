// What does this repository make? An app makes one image, with the name of its repository. A tool says it in its tool.yaml, which two lines can fill:
//   images: {pave: ., portal: portal}     the name of each image, and the folder with its Dockerfile
//   files: [pave.tgz]                     what `npm run build` leaves in release/
// node image/plan.ts <app|tool> <repository> [<its tool.yaml>]     prints images=[…] and files=[…], for $GITHUB_OUTPUT, and the names and folders of the images once more by themselves
import { existsSync, readFileSync } from "node:fs";
import { parse } from "yaml";

export type Plan = { images: { name: string; folder: string }[]; files: string[] };
export class Wrong extends Error { }

const NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/, FOLDER = /^(?:\.|[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)$/, FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export function planOf(kind: string, repository: string, text = ""): Plan {
  if (kind === "app") return { images: [{ name: repository, folder: "." }], files: [] };
  const says = (parse(text) ?? {}) as { images?: Record<string, unknown>; files?: unknown[] };
  if (typeof says !== "object" || Array.isArray(says)) throw new Wrong("write images: and files:, or leave the file out");
  for (const key of Object.keys(says)) if (key !== "images" && key !== "files") throw new Wrong(`nobody knows the word "${key}". Write images: and files:`);
  if (typeof (says.images ?? {}) !== "object" || Array.isArray(says.images ?? {})) throw new Wrong("images: needs a name and a folder for each, for example {pave: .}");
  const images = Object.entries(says.images ?? {}).map(([name, folder]) => {
    if (!NAME.test(name) || name === "images") throw new Wrong(`"${name}" is no name for an image: small letters, digits and dashes`);
    const front = /^(product|app)-/.exec(name)?.[0];
    if (front) throw new Wrong(`"${name}" begins like the repository of an app, and an app's image has that name. Take ${front} off`);
    if (typeof folder !== "string" || !FOLDER.test(folder)) throw new Wrong(`${name}: "${folder}" is no folder of this repository`);
    return { name, folder };
  });
  if (!Array.isArray(says.files ?? [])) throw new Wrong("files: needs a list of names, for example [pave.tgz]");
  const files = (says.files ?? []).map(name => {
    if (typeof name !== "string" || !FILE.test(name)) throw new Wrong(`"${name}" is no name for a file: letters, digits, dots and dashes`);
    return name;
  });
  if (new Set(files).size !== files.length) throw new Wrong("a file stands there twice");
  return { images, files };
}

if (import.meta.main) {
  const [kind = "", repository = "", file = ""] = process.argv.slice(2);
  try {
    const { images, files } = planOf(kind, repository, file && existsSync(file) ? readFileSync(file, "utf8") : "");
    console.log(`images=${JSON.stringify(images)}\nfiles=${JSON.stringify(files)}\nnames=${JSON.stringify(images.map(i => i.name))}\nfolders=${JSON.stringify(Object.fromEntries(images.map(i => [i.name, i.folder])))}`);
  } catch (error) {
    console.error(`::error title=tool.yaml::${(error as Error).message.replaceAll("%", "%25").replaceAll("\n", "%0A")}`);
    process.exitCode = 1;
  }
}
