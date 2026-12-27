// Our own kinds of file, such as app.yaml: `company-specs` knows them, and compares them with all others as they are on main.
import { checkRepository, kindOfPlace, readRepository } from "@pavedroads/company-specs";
import { type Finding, page } from "./finding.ts";

type Files = Record<string, string>;      // "product-api-refunds/app.yaml" and its text

/** Refuses only what this change adds. What was wrong before is shown, and holds nothing up. `name` is the one of the repository, and main may still know an app under the one of before. */
export async function checkKinds(folder: string, name: string, onMain: () => Promise<Files>): Promise<{ found: Finding[]; notes: string[] }> {
  const mine: Files = {};
  for (const [file, text] of Object.entries(readRepository(folder, name))) if (kindOfPlace(file)) mine[file] = text;      // an example or starter code lies somewhere else, and is no file of the company
  if (Object.keys(mine).length === 0) return { found: [], notes: [] };
  const short = (file: string): string => file.startsWith(`${name}/`) ? file.slice(name.length + 1) : file;
  const { problems, notes } = checkRepository(await onMain(), name, mine);
  return {
    found: problems.map(({ file, line, message, about, page: more }) => {
      const here = file.startsWith(`${name}/`), says = [message, about].filter(Boolean).join(" ");      // a change can also break a file of somebody else
      return { ...(here ? { file: short(file), line } : {}), title: "Not as this kind of file is written", says: here ? says : `${file} line ${line}: ${says}`, page: more ?? page("kinds-of-file") };
    }),
    notes: notes.filter(({ file }) => file.startsWith(`${name}/`)).map(({ file, line, message }) => `${short(file)} line ${line}: ${message}`),
  };
}
