import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appRepository, componentTypes, plain, tools } from "@pavedroads/company-specs/words";
import { place } from "../../image/test/stand-in.ts";
import { kindOf, wrong } from "../version.ts";

const TEXT = "# Security adds one here\napp: [v1.4.2, \"v1.4.3\"]\ntool: [v1.0.0]\nrepository: [v1.0.0]\n";
const ACCEPTED = (): string => TEXT;
const called = (file: string, at: string): string => `pavedroads/platform-workflows/.github/workflows/${file}.yml@${at}`;

describe("which file, and which version", () => {
  it("knows every kind of repository by its name", () =>
    assert.deepEqual(["product-api-refunds", "product-web-merchant-app", "platform-cli", "security-scanning", "platform-images", "company-org", ".github", "team-checkout", "no-name-of-ours"].map(kindOf), ["app", "app", "tool", "tool", "repository", "repository", "repository", "repository", "app"]));
  it("says of each name what the words of company-specs say", () => {
    for (const name of tools) assert.equal(kindOf(name), "tool", name);
    for (const name of plain) assert.equal(kindOf(name), "repository", name);
    for (const type of componentTypes) assert.equal(kindOf(appRepository(type, "loyalty")), "app", type);
  });
  it("The wrong file", () => {
    const calls = (file: string) => wrong(file, "pavedroads/product-api-loyalty", called(file, "refs/tags/v1.4.2"), ACCEPTED);
    assert.equal(calls("app"), undefined);
    assert.equal(calls("tool"), "pavedroads/product-api-loyalty is an app. Call app.yml here, not tool.yml.");
  });
  it("Dependabot is early", () => {
    assert.match(wrong("app", "pavedroads/product-api-refunds", called("app", "refs/tags/v1.5.0"), ACCEPTED)!, /^v1\.5\.0 waits for Security/);
    assert.equal(wrong("app", "pavedroads/product-api-refunds", called("app", "refs/tags/v1.5.0"), () => TEXT.replace("v1.4.2", "v1.5.0")), undefined);
  });
  it("lets the accepted ones through", () => {
    for (const version of ["v1.4.2", "v1.4.3"]) assert.equal(wrong("app", "pavedroads/product-api-refunds", called("app", `refs/tags/${version}`), ACCEPTED), undefined);
  });
  it("takes no version of another file, and none that only begins like one", () => {
    assert.match(wrong("tool", "pavedroads/platform-cli", called("tool", "refs/tags/v1.4.2"), ACCEPTED)!, /waits for Security/);
    assert.match(wrong("app", "pavedroads/product-api-refunds", called("app", "refs/tags/v1.4"), ACCEPTED)!, /no published version/);
  });
  it("refuses a branch, a commit and an empty list", () => {
    for (const at of ["refs/heads/main", "refs/heads/v1.4.2", "0".repeat(40), "refs/pull/4/merge"]) assert.match(wrong("app", "pavedroads/product-api-refunds", called("app", at), ACCEPTED)!, /no published version/);
    for (const list of ["", "app: []", "tool: [v1.4.2]"]) assert.match(wrong("app", "pavedroads/product-api-refunds", called("app", "refs/tags/v1.4.2"), () => list)!, /waits for Security/);
  });
  it("looks at the version of repository.yml only where nothing else is called", () => {
    assert.match(wrong("repository", "pavedroads/company-handbook", called("repository", "refs/tags/v1.1.0"), ACCEPTED)!, /waits for Security/);
    assert.match(wrong("repository", "pavedroads/company-handbook", called("repository", "refs/heads/main"), ACCEPTED)!, /no published version/);
    assert.equal(wrong("repository", "pavedroads/company-handbook", called("repository", "refs/tags/v1.0.0"), ACCEPTED), undefined);
    assert.equal(wrong("repository", "pavedroads/product-api-refunds", called("repository", "refs/tags/v1.1.0"), ACCEPTED), undefined);
  });
  it("sends an app and a tool to the right file", () => {
    assert.match(wrong("app", "pavedroads/platform-cli", called("app", "refs/tags/v1.4.2"), ACCEPTED)!, /pavedroads\/platform-cli is a tool\. Call tool\.yml here/);
    assert.match(wrong("tool", "pavedroads/product-api-refunds", called("tool", "refs/tags/v1.0.0"), ACCEPTED)!, /is an app\. Call app\.yml here/);
  });
  it("says what to do when GitHub does not name the accepted versions, and shows no stack of our program", t => {
    const { status, says } = place(t, { silent: "gh: Service Unavailable (HTTP 503)\n" }).ran(process.execPath, "lock/version.ts", ["app", "pavedroads/product-api-refunds", called("app", "refs/tags/v1.4.2")]);
    assert.equal(status, 2);
    assert.match(says, /^::error title=Could not be checked\. Start the run again::GitHub did not give us .*build-versions\.yaml \(gh: Service Unavailable \(HTTP 503\)\)\. It is not your mistake\.\n$/);
  });
});
