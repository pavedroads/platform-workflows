import assert from "node:assert/strict";
import { createServer, type ServerResponse } from "node:http";
import { describe, it, type TestContext } from "node:test";
import { Registry } from "../registry.ts";

/** A registry that does something else each time it is asked. After the last one it goes on with that. */
async function moody(t: TestContext, ...moods: ((answer: ServerResponse) => void)[]) {
  let asked = 0;
  const server = createServer((_, answer) => moods[Math.min(asked++, moods.length - 1)]!(answer));
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const registry = new Registry(`http://127.0.0.1:${(server.address() as { port: number }).port}`, undefined, { patience: 500, pause: 1 });
  return { document: () => registry.document("pavedroads/product-api-refunds", "latest"), times: () => asked };
}
const says = (status: number) => (answer: ServerResponse): void => void answer.writeHead(status).end("{}");
const nothing = (): void => { }, cut = (answer: ServerResponse): void => void answer.destroy();

describe("a registry that stumbles", () => {
  for (const [what, first] of [["hangs", nothing], ["is broken", says(503)], ["is busy", says(429)], ["cuts the line", cut]] as const) {
    it(`gets a second question when it ${what}`, async t => {
      const it = await moody(t, first, says(200));
      assert.equal((await it.document()).bytes.toString(), "{}");
      assert.equal(it.times(), 2);
    });
    it(`counts as silent when it ${what} twice`, async t => {
      const it = await moody(t, first);
      await assert.rejects(it.document(), /gave no answer|answers (503|429)/);
      assert.equal(it.times(), 2);
    });
  }
  it("is believed at once when it says that there is nothing", async t => {
    const it = await moody(t, says(404));
    await assert.rejects(it.document(), /answers 404/);
    assert.equal(it.times(), 1);
  });
  it("may not take the ten minutes of the job that signs", () => {
    const { patience, pause } = new Registry("https://ghcr.io");
    assert.ok(2 * patience + pause < 90_000);
  });
});
