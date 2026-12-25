// The whole of app.yml, played from a merge to the draft: under which name an app's image is made, signed, found and written down.
import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import { fakeGitHub } from "../../draft/test/fake-github.ts";
import { lineOf } from "../../draft/notes.ts";
import { play, sh } from "./play.ts";
import { DIGEST, made, place, proof } from "./stand-in.ts";

const VERSIONS = "app: [v1.1.0, v1.2.0]\ntool: [v1.0.1]\nrepository: [v1.0.1]\n";

/** One merge. `event` is the name of the repository when it was merged, `now` its name in each job, `signature` the one that GitHub writes into the signature. */
async function build(t: TestContext, { event, now, signature = event, led, answers = {} }: { event: string; now?: string[]; signature?: string; led?: string; answers?: Record<string, string> }) {
  const github = await fakeGitHub(led);
  t.after(() => github.close());
  const run = await play(t, { name: event, now, commit: github.merge("Points for each purchase"), github: github.url, answers: { ...made(t), "build-versions.yaml": VERSIONS, proof: proof("java-25", "base", `pavedroads/${signature}`), compare: "right\n", parts: "{}\n", ...answers } });
  const body = github.releases.map(r => r.body).join("\n");
  return { ...run, body, drafts: github.releases.map(r => r.tag_name), images: new Set([...`${run.asked}${run.signed.join("\n")}${body}`.matchAll(/ghcr\.io\/pavedroads\/(?!images\/)([a-z-]+)/g)].map(([, name]) => name)) };
}
/** The line that a person copies from the page of a version, typed where `gh` knows the signature. */
const typed = (t: TestContext, body: string, signature: string) => {
  const [line = "no line"] = body.match(/^gh attestation verify oci:.*$/m) ?? [];
  const { work, env } = place(t, { proof: proof("", "", `pavedroads/${signature}`) });
  return sh(line, work, env()).then(({ status }) => ({ line, status }));
};

describe("app.yml, from a merge to the draft", { concurrency: true }, () => {
  it("A new app", async t => {
    const { asked, signed, images, drafts, body, request } = await build(t, { event: "product-api-loyalty" });
    const image = `ghcr.io/pavedroads/product-api-loyalty@${DIGEST}`, { line, status } = await typed(t, body, "product-api-loyalty");
    assert.match(asked, /--output type=image,name=ghcr\.io\/pavedroads\/product-api-loyalty:git-\w{40},push=true/);
    assert.deepEqual([signed, drafts, lineOf(body, "Image")], [[image, image], ["v1.0.0"], image]);
    assert.match(line, new RegExp(`^gh attestation verify oci://${image} --repo pavedroads/product-api-loyalty --cert-identity \\S+/app\\.yml@refs/tags/v1\\.2\\.0 `));
    assert.equal(status, 0, line);
    assert.deepEqual([...images], ["product-api-loyalty"], "no other name stands anywhere");
    assert.deepEqual(request, { apiVersion: "pavedroads.dev/v1", kind: "Request", ask: "image", image: DIGEST });
  });
  // Nobody has seen yet which name GitHub gives to a job, and which to a signature, while a repository gets another one. So each pair has to end well.
  for (const last of ["app-api-payments", "product-api-payments"]) for (const signature of ["app-api-payments", "product-api-payments"])
    it(`A new name in the middle of a build: the last job is told ${last}, and the signature says ${signature}`, async t => {
      const { signed, images, drafts, body } = await build(t, { event: "app-api-payments", now: ["app-api-payments", "app-api-payments", last], signature, led: "app-api-payments" });
      const image = `ghcr.io/pavedroads/app-api-payments@${DIGEST}`, { line, status } = await typed(t, body, signature);
      assert.deepEqual([signed, drafts, lineOf(body, "Image"), [...images]], [[image, image], ["v1.0.0"], image, ["app-api-payments"]], "it stays where it was pushed");
      assert.equal(status, 0, line);
    });
  it("Started again under a new name", async t => {
    const { asked, signed, drafts, body } = await build(t, { event: "app-api-payments", now: ["product-api-payments", "product-api-payments", "product-api-payments"], signature: "app-api-payments", led: "app-api-payments", answers: { find: DIGEST } });
    assert.doesNotMatch(asked, /docker buildx build/);
    assert.deepEqual([signed, drafts, lineOf(body, "Image")], [[], ["v1.0.0"], `ghcr.io/pavedroads/app-api-payments@${DIGEST}`], "the first image, with its first signature");
    const { line, status } = await typed(t, body, "app-api-payments");
    assert.equal(status, 0, line);
  });
});
