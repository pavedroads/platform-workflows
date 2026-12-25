// Puts the base into the parts list (SPDX 2.3), because GitHub's build record has no place for it.
// The list comes from the job before, so it is a claim: it has to be about this very image.
import { type Recipe, Refused } from "./base-lock.ts";

const LARGEST = 8 * 1024 * 1024; // GitHub's action takes 16 MB, the check in the clusters reads no more than 10 MB

export function withBase(text: string, image: { name: string; digest: string }, base: Recipe): string {
  const list = JSON.parse(text);
  if (list.spdxVersion !== "SPDX-2.3" || list.SPDXID !== "SPDXRef-DOCUMENT" || !Array.isArray(list.packages) || !Array.isArray(list.relationships)) throw new Refused("the parts list is not SPDX 2.3");
  const about = list.relationships.filter((r: any) => r.spdxElementId === "SPDXRef-DOCUMENT" && r.relationshipType === "DESCRIBES").map((r: any) => r.relatedSpdxElement);
  const root = about.length === 1 ? list.packages.find((p: any) => p.SPDXID === about[0]) : undefined;
  if (!root) throw new Refused("the parts list has to be about one image");
  if (!root.checksums?.some((c: any) => c.algorithm === "SHA256" && `sha256:${c.checksumValue}` === image.digest)) throw new Refused("the parts list is about another image");
  if (list.packages.length < 2) throw new Refused("the parts list names no part");
  if (list.packages.some((p: any) => p.SPDXID === "SPDXRef-Base")) throw new Refused("the parts list names a base already");

  const purl = (name: string, digest: string, tag = ""): string => `pkg:oci/${name.split("/").at(-1)}@${encodeURIComponent(digest)}?repository_url=${encodeURIComponent(name)}${tag && `&tag=${tag}`}`;
  const container = (name: string, digest: string, tag?: string): object => ({
    name, checksums: [{ algorithm: "SHA256", checksumValue: digest.slice(7) }], primaryPackagePurpose: "CONTAINER",
    externalRefs: [{ referenceCategory: "PACKAGE-MANAGER", referenceType: "purl", referenceLocator: purl(name, digest, tag) }],
  });
  list.name = image.name;
  Object.assign(root, container(image.name, image.digest));
  list.packages.push({ SPDXID: "SPDXRef-Base", versionInfo: base.day, downloadLocation: "NOASSERTION", filesAnalyzed: false, supplier: "NOASSERTION", ...container(base.base.split(":")[0]!, base.digest, base.day) });
  list.relationships.push({ spdxElementId: about[0], relationshipType: "DESCENDANT_OF", relatedSpdxElement: "SPDXRef-Base" });

  const out = JSON.stringify(list);
  if (Buffer.byteLength(out) > LARGEST) throw new Refused(`the parts list has ${Buffer.byteLength(out)} bytes, and the clusters read no more than ${LARGEST}`);
  return out;
}
