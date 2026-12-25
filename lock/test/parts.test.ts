import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { readDockerfile } from "../base-lock.ts";
import { withBase } from "../parts.ts";

const D = "sha256:" + "a".repeat(64), BASE = "sha256:" + "b".repeat(64);
const recipe = readDockerfile(`FROM ghcr.io/pavedroads/images/java-25:2026.12.24@${BASE}\nCOPY build/app.jar /app/\nENTRYPOINT ["/usr/bin/java", "-jar", "/app/app.jar"]\n`);
const list = (change: (l: any) => void = () => { }): string => {
  const it = {
    spdxVersion: "SPDX-2.3", SPDXID: "SPDXRef-DOCUMENT", name: "image.tar",
    packages: [{ SPDXID: "SPDXRef-Root", name: "image.tar", checksums: [{ algorithm: "SHA256", checksumValue: D.slice(7) }] }, { SPDXID: "SPDXRef-Jackson", name: "jackson-databind" }],
    relationships: [{ spdxElementId: "SPDXRef-DOCUMENT", relationshipType: "DESCRIBES", relatedSpdxElement: "SPDXRef-Root" }],
  };
  change(it);
  return JSON.stringify(it);
};
const image = { name: "ghcr.io/pavedroads/product-api-refunds", digest: D };

describe("the parts list", () => {
  test("names the base", () => {
    const out = JSON.parse(withBase(list(), image, recipe)), base = out.packages.find((p: any) => p.SPDXID === "SPDXRef-Base");
    assert.equal(base.checksums[0].checksumValue, BASE.slice(7));
    assert.deepEqual(out.relationships.at(-1), { spdxElementId: "SPDXRef-Root", relationshipType: "DESCENDANT_OF", relatedSpdxElement: "SPDXRef-Base" });
    assert.equal(out.name, image.name);
  });
  const lies: [string, (l: any) => void, RegExp][] = [
    ["about another image", l => { l.packages[0].checksums[0].checksumValue = "c".repeat(64); }, /another image/], ["without a digest", l => { delete l.packages[0].checksums; }, /another image/],
    ["about two images", l => { l.relationships.push({ ...l.relationships[0], relatedSpdxElement: "SPDXRef-Jackson" }); }, /about one image/], ["with no part", l => { l.packages.pop(); }, /names no part/],
    ["of another kind", l => { l.spdxVersion = "SPDX-3.0"; }, /not SPDX 2.3/], ["with a base already", l => { l.packages.push({ SPDXID: "SPDXRef-Base" }); }, /names a base already/],
    ["too long for the clusters", l => { l.comment = "x".repeat(9 * 1024 * 1024); }, /read no more than/],
  ];
  for (const [what, change, says] of lies) test(`is refused ${what}`, () => { assert.throws(() => withBase(list(change), image, recipe), says); });
});
