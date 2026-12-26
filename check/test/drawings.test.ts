// The drawings and their pictures. The pictures here are made by hand, with the same mark inside that draw.io leaves. `made-by-draw.io.png` is a real one.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { crc32, deflateRawSync, deflateSync } from "node:zlib";
import { checkRepository } from "../check.ts";
import { checkDrawings, insidePicture, readDrawing } from "../drawings.ts";
import { makeRepository } from "./repository.ts";

type Box = { id: string; label: string; link?: string; covers?: string; also?: string; inside?: string };
type Arrow = [from: string, to: string];
const safe = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const inside = (boxes: Box[], arrows: Arrow[] = []): string => `<mxGraphModel dx="1" dy="2"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${boxes.map(({ id, label, link, covers, also, inside: frame = "1" }) => link || covers || also
  ? `<UserObject label="${safe(label)}"${link ? ` link="${safe(link)}"` : ""}${covers ? ` covers="${covers}"` : ""}${also ? ` also="${also}"` : ""} id="${id}"><mxCell style="rounded=1;" vertex="1" parent="${frame}"><mxGeometry x="1" y="2" width="3" height="4" as="geometry"/></mxCell></UserObject>`
  : `<mxCell id="${id}" value="${safe(label)}" style="rounded=1;" vertex="1" parent="${frame}"><mxGeometry x="1" y="2" width="3" height="4" as="geometry"/></mxCell>`).join("")}${arrows.map(([from, to], k) =>
  `<mxCell id="arrow-${k}" value="" edge="1" parent="1" source="${from}" target="${to}"><mxGeometry relative="1" as="geometry"/></mxCell>`).join("")}</root></mxGraphModel>`;
const drawing = (boxes: Box[], arrows?: Arrow[]): string => `<mxfile host="app.diagrams.net"><diagram id="d" name="One">${inside(boxes, arrows)}</diagram></mxfile>`;
const packed = (boxes: Box[], arrows?: Arrow[]): string => `<mxfile host="Electron"><diagram id="d" name="One">${deflateRawSync(encodeURIComponent(inside(boxes, arrows))).toString("base64")}</diagram></mxfile>`;

const chunk = (kind: string, data: Buffer): Buffer => {
  const [size, sum, body] = [Buffer.alloc(4), Buffer.alloc(4), Buffer.concat([Buffer.from(kind, "latin1"), data])];
  size.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, sum]);
};
const picture = (source?: string): Buffer => Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", Buffer.alloc(13)),
  ...(source === undefined ? [] : [chunk("zTXt", Buffer.concat([Buffer.from("mxGraphModel\0\0", "latin1"), deflateSync(encodeURIComponent(source))]))]), chunk("IEND", Buffer.alloc(0))]);

const look = (files: Record<string, string | Buffer>, name = "company-specs", company?: Record<string, string>) => checkDrawings(Object.keys(files), path => Buffer.from(files[path]!), name, company);
const says = (files: Record<string, string | Buffer>): string[] => look(files).found.map(f => `${f.file}: ${f.title}. ${f.says}`);
/** One drawing with its picture, and whatever else lies in the repository. */
const one = (source: string, more: Record<string, string> = {}): string[] => says({ "docs/drawings/way.drawio": source, "docs/drawings/way.png": picture(source), ...more });

describe("a drawing and its picture", () => {
  const before = drawing([{ id: "a", label: "Pave" }, { id: "b", label: "<b>The cell maker</b><br>turns files into cells" }], [["a", "b"]]);

  it("The picture was made from this drawing", () => assert.deepEqual(one(before), []));
  it("Somebody changes the drawing and forgets the picture", () => {
    const [first, ...more] = says({ "docs/drawings/way.drawio": before.replace("cell maker", "release controller"), "docs/drawings/way.png": picture(before) });
    assert.match(first!, /^docs\/drawings\/way\.png: The picture is not the one of its drawing\. docs\/drawings\/way\.drawio changed, and the picture did not\. Look at "The release controller"\. Export it again/);
    assert.equal(more.length, 0);
  });
  it("sees a box that moved, a box that went, and an arrow that leads somewhere else", () => {
    for (const now of [before.replace('x="1" y="2"', 'x="90" y="2"'), drawing([{ id: "a", label: "Pave" }]), before.replace('source="a" target="b"', 'source="b" target="a"')])
      assert.equal(says({ "way.drawio": now, "way.png": picture(before) }).length, 1);
  });
  it("does not mind how draw.io writes it down", () => {
    const [a, b] = [[{ id: "a", label: "Pave" }, { id: "b", label: "GitHub" }], [["a", "b"]] as Arrow[]];
    assert.deepEqual(says({ "way.drawio": drawing(a, b), "way.png": picture(packed(a, b)) }), []);
    assert.deepEqual(says({ "way.drawio": drawing(a, b), "way.png": picture(drawing(a, b).replace('dx="1" dy="2"', 'dx="700" dy="20"').replace("<root>", "\n  <root>\n")) }), []);
    assert.deepEqual(says({ "way.drawio": drawing(a, b), "way.svg": `<svg xmlns="http://www.w3.org/2000/svg" width="1" content="${safe(drawing(a, b)).replaceAll(">", "&gt;")}"><g/></svg>` }), []);
  });
  it("asks for a picture, and for a copy of the drawing in it", () => {
    assert.match(says({ "way.drawio": before }).join(), /There is no way\.png beside it/);
    assert.match(says({ "way.drawio": before, "way.png": picture() }).join(), /holds no copy of way\.drawio/);
    assert.deepEqual(says({ "slides.drawio": before, "slides.pdf": "%PDF" }), []);
  });
  it("refuses a drawing that nobody can read in a pull request, or that lives in a picture alone", () => {
    const source = packed([{ id: "a", label: "Pave" }]);
    assert.match(one(source).join(), /A drawing that nobody can read/);
    assert.match(says({ "way.drawio.png": picture(before) }).join(), /way\.drawio\.png: A drawing hides in a picture\. .* save it as way\.drawio too/);
    assert.deepEqual(says({ "photo.png": picture() }), []);
  });
  it("reads a picture that draw.io itself made", () => {
    const text = insidePicture(readFileSync(join(import.meta.dirname, "made-by-draw.io.png")))!;
    assert.deepEqual([...readDrawing(text).shapes.values()].map(s => s.words).filter(Boolean), ["contracts/ é", "B"]);
  });
});

describe("a drawing stays true", () => {
  const link = (path: string): string => `https://github.com/pavedroads/company-specs/${path}`;

  it("A folder gets another name", () => {
    const source = drawing([{ id: "a", label: "The check", link: link("tree/main/check") }, { id: "b", label: "Words", link: link("blob/main/words.js#L3") }, { id: "c", label: "Pave", link: "https://github.com/pavedroads/platform-cli/tree/main/api" }]);
    assert.deepEqual(one(source, { "check/check.js": "", "words.js": "" }), []);
    assert.match(one(source, { "look/check.js": "", "words.js": "" }).join(), /"The check" leads to check, and there is no check here/);
  });
  it("Something new is not on the drawing", () => {
    const source = drawing([{ id: "z", label: "Contracts", covers: "contracts/*/" }, { id: "a", label: "app-file<br>what a team writes" }, { id: "b", label: "Run record" }]);
    assert.deepEqual(one(source, { "contracts/app-file/v1.json": "", "contracts/run-record/v1.json": "", "contracts/README.md": "" }), []);
    assert.match(one(source, { "contracts/app-file/v1.json": "", "contracts/run-record/v1.json": "", "contracts/evidence/v1.json": "" }).join(), /promises to show all of contracts\/\*\/: evidence is not on it/);
    assert.match(one(drawing([{ id: "z", label: "SEC-01 SEC-02", covers: "rules/*.yaml" }]), { "rules/sec-01.yaml": "", "rules/sec-02.yaml": "", "rules/sec-03.yaml": "" }).join(), /sec-03 is not on it/);
    assert.match(one(drawing([{ id: "z", label: "Rules", covers: "rules" }])).join(), /A promise that nobody can read/);
    // The whole folder has another name: a promise about nothing would always be kept.
    assert.match(one(source, { "forms/app-file/v1.json": "" }).join(), /all of contracts\/\*\/: there is nothing like that here any more/);
  });

  const app = "components:\n  api:\n    type: api\n    openTo: {public: [pay], merchant-app: [read]}\n    calls: [partner/card-processor]\n    uses: [db, payment-made]\n  recorder:\n    type: worker\n    calls: [ledger]\n    uses: [payment-made]\nresources:\n  db: {type: database}\n  payment-made: {type: topic}\n";
  const boxes: Box[] = [{ id: "p", label: "payments", covers: "app.yaml" }, ...["api", "recorder", "db", "payment-made", "merchant-app", "ledger"].map(name => ({ id: name, label: `${name}<br>and what it does` })), { id: "card", label: "Card processor" }, { id: "anybody", label: "A customer" }];
  const arrows: Arrow[] = [["anybody", "api"], ["merchant-app", "api"], ["api", "card"], ["api", "db"], ["api", "payment-made"], ["payment-made", "recorder"], ["recorder", "ledger"]];
  const hold = (yaml: string, b = boxes, a = arrows): string[] => one(drawing(b, a), { "app.yaml": yaml });

  it("A component joins the app", () => {
    assert.deepEqual(hold(app), []);
    assert.match(hold(app.replace("resources:", "  sender:\n    type: worker\n    calls: [ledger]\nresources:")).join(), /promises to show all of app\.yaml: sender is not on it\. Mend it/);
  });
  it("sees who may call whom, in both directions", () => {
    assert.match(hold(app.replace("merchant-app: [read]", "merchant-app: [read], ledger: [read]")).join(), /ledger calls api, and no arrow says so/);
    assert.match(hold(app, boxes, arrows.filter(([from]) => from !== "recorder")).join(), /recorder calls ledger, and no arrow says so/);
    assert.match(hold(app, boxes, [...arrows, ["recorder", "card"]]).join(), /an arrow from recorder to card processor, and app\.yaml knows none/);
    assert.match(hold(app, boxes, arrows.filter(([, to]) => to !== "db")).join(), /api uses db, and no arrow joins them/);
    assert.match(one(drawing(boxes, arrows)).join(), /there is no app\.yaml here/);
  });
  it("an arrow to a frame leads to each box in it", () => {
    const framed = boxes.map(box => box.id === "db" || box.id === "payment-made" ? { ...box, inside: "frame" } : box);
    const all: Arrow[] = [...arrows.filter(([, to]) => to !== "db" && to !== "payment-made"), ["api", "frame"]];
    assert.deepEqual(hold(app, [...framed, { id: "frame", label: "What it keeps" }], all), []);
  });
  it("a workflow gets one more job", () => {
    const jobs = "on: push\njobs:\n  plan: {}\n  look: {}\n  say: {}\n", source = drawing([{ id: "z", label: "look.yml", covers: ".github/workflows/look.yml" }, { id: "a", label: "Plan" }, { id: "b", label: "Look" }, { id: "c", label: "The one that signs", also: "say" }]);
    assert.deepEqual(one(source, { ".github/workflows/look.yml": jobs }), []);
    assert.match(one(source, { ".github/workflows/look.yml": `${jobs}  code: {}\n` }).join(), /all of \.github\/workflows\/look\.yml: code is not on it/);
  });
  it("knows exceptions, hidden folders, and the last star", () => {
    const files = { "apps/ledger/staging.yaml": "", "apps/ledger/production.yaml": "", "test/a.ts": "", ".github/workflows/ci.yml": "" };
    assert.deepEqual(one(drawing([{ id: "z", label: "staging, production", covers: "apps/*/*.yaml" }, { id: "y", label: "apps", covers: "*/ !test !docs" }]), files), []);
    assert.match(one(drawing([{ id: "z", label: "staging, production, apps", covers: "apps/*/*.yaml */ !docs" }]), { ...files, "apps/ledger/preview.yaml": "" }).join("\n"), /apps\/\*\/\*\.yaml: preview is not on it[^]*all of \*\/: test is not on it/);
  });
  it("Another repository has something new", () => {
    const source = drawing([{ id: "z", label: "api, recorder, merchant-app, card processor, ledger", covers: "product-api-payments:app.yaml" }, { id: "y", label: "platform-cli", covers: "company-org:repositories.yaml=platform" }]);
    const files = { "docs/drawings/way.drawio": source, "docs/drawings/way.png": picture(source), "README.md": "![What we answer for, and who meets it there](docs/drawings/way.png)" };
    const others = { "product-api-payments/app.yaml": app, "company-org/repositories.yaml": "platform-cli: platform\nteam-platform: platform\nsecurity-scanning: security\nold: {team: platform, retired: 2027-03-01}\n" };
    assert.deepEqual(look(files, "team-platform", others), { found: [], notes: [] });
    const { found, notes } = look(files, "team-platform", { "product-api-payments/app.yaml": app.replace("merchant-app: [read]", "merchant-app: [read], refunds: [read]"), "company-org/repositories.yaml": "platform-agents: platform\n" });
    assert.deepEqual([found, notes.length], [[], 2]);
    assert.match(notes.join("\n"), /product-api-payments:app\.yaml, and that is not so any more: refunds is not on it[^]*platform-agents is not on it/);
    assert.deepEqual(look(files, "team-platform").notes, []);      // nobody could be asked
  });
  it("Somebody can't see it", () => {
    const source = drawing([{ id: "a", label: "Pave" }]), files = { "docs/drawings/way.drawio": source, "docs/drawings/way.png": picture(source) };
    assert.match(says({ ...files, "README.md": "![way](docs/drawings/way.png)" }).join(), /README\.md: A drawing without words/);
    assert.deepEqual(says({ ...files, "docs/page.md": "![A box that is called Pave, and nothing else at all](drawings/way.png)" }), []);
  });
});

describe("in a repository", () => {
  const play = (t: TestContext, files: Record<string, string | Buffer>) => {
    const { folder, commit, first } = makeRepository(t), id = commit(files);
    return checkRepository(folder, `${first}..${id}`, () => new Map(), () => true, "company-specs");
  };
  it("looks at each drawing, and says when the first page has none", t => {
    const source = drawing([{ id: "a", label: "Check", link: "https://github.com/pavedroads/company-specs/tree/main/check" }]);
    const { found, notes } = play(t, { "docs/drawings/way.drawio": source, "docs/drawings/way.png": picture(source) });
    assert.deepEqual([found.map(f => f.title), notes], [["A drawing leads nowhere"], ["README.md shows no drawing yet. What would help somebody who opens this repository for the first time?"]]);
    assert.deepEqual(play(t, { "README.md": "# Something\n\nIt checks.\n\n![One box. It stands for the program that checks all of this](docs/drawings/way.png)\n", "check/a.ts": "", "docs/drawings/way.drawio": source, "docs/drawings/way.png": picture(source) }), { found: [], unknown: [], notes: [] });
  });
});
