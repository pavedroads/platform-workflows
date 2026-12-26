import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { place } from "./stand-in.ts";
import { planOf } from "../plan.ts";

describe("what a repository makes", () => {
  it("is handed on by name, and the folder of each name beside it", t => {
    const p = place(t, {});
    p.put("tool.yaml", "images: {pave: ., portal: portal}\n");
    assert.equal(p.ran(process.execPath, "image/plan.ts", ["tool", "platform-pave", "tool.yaml"]).says, `images=[{"name":"pave","folder":"."},{"name":"portal","folder":"portal"}]\nfiles=[]\nnames=["pave","portal"]\nfolders={"pave":".","portal":"portal"}\n`);
  });
  it("an app is one image with the name of its repository, whatever stands in a tool.yaml", () =>
    assert.deepEqual(planOf("app", "product-api-refunds", "images: {payments: .}"), { images: [{ name: "product-api-refunds", folder: "." }], files: [] }));
  it("a tool says it, and one without a file makes neither", () => {
    assert.deepEqual(planOf("tool", "platform-pave", "# remark\nimages: {pave: ., portal: portal}\nfiles: [pave.tgz]\n"), { images: [{ name: "pave", folder: "." }, { name: "portal", folder: "portal" }], files: ["pave.tgz"] });
    assert.deepEqual(planOf("tool", "platform-golden-paths"), { images: [], files: [] });
  });
  for (const [what, text, says] of [
    ["a way out of the repository", "images: {pave: ../secret}", /is no folder/], ["a whole path", "images: {pave: /etc}", /is no folder/], ["a hidden folder", "images: {pave: .github}", /is no folder/],
    ["one of our copies", "images: {images/node-26: .}", /is no name for an image/], ["the folder of our copies", "images: {images: .}", /is no name/], ["a command in a name", "images: {\"a b;c\": .}", /is no name/], ["the image of an app", "images: {product-api-loyalty: .}", /begins like the repository of an app/],
    ["a file with a way", "files: [../pave]", /is no name for a file/], ["a file twice", "files: [a, a]", /twice/], ["another word", "image: pave", /nobody knows the word "image"/], ["a list of images", "images: [pave]", /needs a name and a folder/],
  ] as const) it(`refuses ${what}`, () => assert.throws(() => planOf("tool", "platform-pave", text), says));
});
