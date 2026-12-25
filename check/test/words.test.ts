import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

test("Every line that checks an image names main: a test copy of a pull request carries our signature too", () => {
  const pages = ["README.md", ...readdirSync("docs").filter(name => name.endsWith(".md")).map(name => `docs/${name}`)];
  const lines = pages.flatMap(page => readFileSync(page, "utf8").split("\n").filter(line => line.includes("attestation verify oci://")).map(line => `${page}: ${line}`));
  assert.ok(lines.length > 0, "no page shows how to check an image");
  for (const line of lines) assert.match(line, / --repo pavedroads\/\S+ .*--source-ref refs\/heads\/main/, line);
});
