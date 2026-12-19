// Pallet split reading and pallet progress (public/js/pallets.js).
//
// Plain tests, no database. They build a small .xlsx laid out like the
// team's pallet split document (made-up numbers) and read it back.
// Run with:   node --test tests/pallets.test.mjs   (also part of npm run test:rules)

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  readSheetFile, readPalletSplit, splitChecks, palletInfo, splitStatus,
  leftoverPallets, pallet3dHtml, spotText, palletHeightMm, palletComms
} from "../public/js/pallets.js";

// ---------- A tiny .xlsx writer (zip of XML parts) ----------------------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = bytes => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function zip(files, compress) {
  const enc = new TextEncoder();
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = enc.encode(text), nameBytes = enc.encode(name);
    const data = compress ? await deflate(raw) : raw;
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(8, compress ? 8 : 0, true);
    head.setUint32(14, crc32(raw), true); head.setUint32(18, data.length, true); head.setUint32(22, raw.length, true);
    head.setUint16(26, nameBytes.length, true);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true); central.setUint16(4, 20, true); central.setUint16(6, 20, true);
    central.setUint16(10, compress ? 8 : 0, true); central.setUint32(16, crc32(raw), true);
    central.setUint32(20, data.length, true); central.setUint32(24, raw.length, true);
    central.setUint16(28, nameBytes.length, true); central.setUint32(42, offset, true);
    locals.push(new Uint8Array(head.buffer), nameBytes, data);
    centrals.push(new Uint8Array(central.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const size = centrals.reduce((n, part) => n + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(files).length, true); end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...locals, ...centrals, new Uint8Array(end.buffer)]);
}

// Cells as { "A1": "text" | number }; text goes to the shared strings.
async function xlsx(cells, { compress = true, merges = [] } = {}) {
  const shared = [];
  const rows = new Map();
  for (const [ref, value] of Object.entries(cells)) {
    const r = Number(ref.replace(/\D/g, ""));
    const cell = typeof value === "number"
      ? `<c r="${ref}"><v>${value}</v></c>`
      : `<c r="${ref}" t="s"><v>${shared.push(value) - 1}</v></c>`;
    rows.set(r, [...(rows.get(r) || []), cell]);
  }
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const sheetRows = [...rows.keys()].sort((a, b) => a - b).map(r => `<row r="${r}">${rows.get(r).join("")}</row>`).join("");
  const blob = await zip({
    "[Content_Types].xml": '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    "_rels/.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>',
    "xl/workbook.xml": '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId2" Type="sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${shared.map(s => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("")}</sst>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData>${merges.length ? `<mergeCells>${merges.map(m => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : ""}</worksheet>`
  }, compress);
  return { name: "Pallet split.xlsx", type: "", arrayBuffer: () => blob.arrayBuffer() };
}

// The team's layout: details at the top, P1/P2/P3 columns, accessories footer.
function sampleCells() {
  const cells = {
    A1: "Customer", B1: "Test Customer",
    A2: "Total Gen4 Units", B2: "20 Fusion Global",
    A3: "Total Tap Units", B3: "8 Fusion Global",
    A4: "Max no. of pallet", B4: 3,
    A7: "PO:NA", A8: "CO: NA",
    A10: "P1", B10: "P2", C10: "P3",
    A24: "Acc: Regular Sensors (x2) Extended Sensor (x1), 5m Power Cable (x1)& 9.2m Sensor Coax Cables (x3)"
  };
  for (let i = 0; i < 12; i++) cells[`A${11 + i}`] = 90001 + i;
  for (let i = 0; i < 8; i++) cells[`B${11 + i}`] = 90013 + i;
  for (let i = 0; i < 8; i++) cells[`C${11 + i}`] = 70001 + i;
  return cells;
}

const range = (start, n) => Array.from({ length: n }, (_, i) => String(start + i));

describe("reading the pallet split document", () => {
  for (const compress of [true, false]) {
    it(`reads the team's layout (${compress ? "compressed" : "stored"} .xlsx)`, async () => {
      const file = await xlsx(sampleCells(), { compress, merges: ["B1:C1", "B2:C2", "A24:E25"] });
      const split = readPalletSplit(await readSheetFile(file));
      assert.equal(split.customer, "Test Customer");
      assert.equal(split.gen4Qty, 20);
      assert.equal(split.gen4Note, "Fusion Global");
      assert.equal(split.tapQty, 8);
      assert.equal(split.maxPallets, 3);
      assert.equal(split.po, "NA");
      assert.equal(split.co, "NA");
      assert.deepEqual(split.pallets.map(p => [p.id, p.product, p.efds.length, p.comms]), [["P1", "gen4", 12, "global"], ["P2", "gen4", 8, "global"], ["P3", "tap", 8, "global"]]);
      assert.deepEqual(split.pallets[0].efds, range(90001, 12));
      assert.deepEqual(split.pallets[2].efds, range(70001, 8));
      assert.deepEqual(split.accessories, [
        { name: "Regular Sensors", qty: 2 }, { name: "Extended Sensor", qty: 1 },
        { name: "5m Power Cable", qty: 1 }, { name: "9.2m Sensor Coax Cables", qty: 3 }
      ]);
      assert.deepEqual(split.problems, []);
    });
  }

  it("reads the same layout saved as .csv", async () => {
    const grid = [];
    for (const [ref, value] of Object.entries(sampleCells())) {
      const r = Number(ref.replace(/\D/g, "")) - 1, c = ref.charCodeAt(0) - 65;
      (grid[r] ||= [])[c] = String(value).includes(",") ? `"${value}"` : String(value);
    }
    const text = Array.from(grid, row => Array.from(row || [], v => v ?? "").join(",")).join("\r\n");
    const split = readPalletSplit(await readSheetFile({ name: "split.csv", text: async () => text }));
    assert.deepEqual(split.pallets.map(p => [p.id, p.product, p.efds.length]), [["P1", "gen4", 12], ["P2", "gen4", 8], ["P3", "tap", 8]]);
    assert.equal(split.accessories.length, 4);
  });

  it("says when there are no pallet columns", async () => {
    const split = readPalletSplit(await readSheetFile(await xlsx({ A1: "Customer", B1: "Test" })));
    assert.equal(split.pallets.length, 0);
    assert.equal(split.problems.length, 1);
  });

  it("refuses files that aren't .xlsx or .csv", async () => {
    const file = { name: "old.xls", arrayBuffer: async () => new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]).buffer };
    await assert.rejects(readSheetFile(file));
  });
});

describe("checks", () => {
  it("passes a good split and flags repeats, totals and height", async () => {
    const split = readPalletSplit(await readSheetFile(await xlsx(sampleCells())));
    assert.ok(splitChecks(split).every(check => check.ok));

    const bad = structuredClone(split);
    bad.pallets[1].efds[0] = "90001";
    bad.pallets[0].efds.push("90099", "90098");
    const texts = splitChecks(bad).filter(check => !check.ok).map(check => check.text);
    assert.ok(texts.some(t => t.startsWith("Repeats · 90001")));
    assert.ok(texts.some(t => t.startsWith("Order 20 Gen4 + 8 Tap")));
    assert.ok(texts.some(t => t === "Over 1.50 m · P1"));

    const other = { id: "old", pallets: [{ id: "P1", product: "gen4", efds: ["90005"] }] };
    assert.ok(splitChecks(split, [other]).some(check => check.text === "On another split · 90005"));
  });

  it("works out heights and spots", () => {
    assert.equal(palletHeightMm("gen4", 12), 1500);
    assert.equal(palletHeightMm("gen4", 8), 1050);
    assert.equal(palletHeightMm("tap", 8), 480);
    assert.equal(spotText("gen4", 6, 12), "Layer 4 · Side 1");
    assert.equal(spotText("tap", 8, 9), "Row 2 · Col 2");
    assert.equal(spotText("tap", 9, 12), "Layer 2 · Row 1 · Col 1");
  });
});

describe("progress", () => {
  const pallet = { id: "P1", product: "gen4", efds: range(90001, 12) };
  const split = { id: "s1", customer: "Test", pallets: [pallet, { id: "P2", product: "gen4", efds: range(90013, 8) }], packed: {}, palletsDone: {}, accDone: {} };
  range(90001, 6).forEach((efd, i) => { split.packed[efd] = `2026-12-10T09:0${i}:00`; });

  it("a part-packed pallet from an earlier day is a leftover to top up", () => {
    const info = palletInfo(split, pallet, "2026-12-11");
    assert.equal(info.state, "leftover");
    assert.equal(info.topUp, 6);
    assert.equal(info.started, "2026-12-10");
    assert.equal(info.next, "90007");
    assert.equal(info.today, 0);
    assert.equal(leftoverPallets([split], "2026-12-11").length, 1);
    assert.equal(splitStatus(split), "packing");
  });

  it("on the day it was started it is still packing, not leftover", () => {
    const info = palletInfo(split, pallet, "2026-12-10");
    assert.equal(info.state, "packing");
    assert.equal(info.today, 6);
    assert.equal(info.lastToday, "90006");
  });

  it("topping up counts today's units and finishing clears the leftover", () => {
    const topped = structuredClone(split);
    range(90007, 6).forEach((efd, i) => { topped.packed[efd] = `2026-12-11T08:1${i}:00`; });
    const full = palletInfo(topped, pallet, "2026-12-11");
    assert.equal(full.today, 6);
    assert.equal(full.leftover, false);
    assert.equal(full.next, null);
    topped.palletsDone = { P1: "2026-12-11", P2: "2026-12-11" };
    assert.equal(palletInfo(topped, pallet, "2026-12-11").state, "done");
    assert.equal(splitStatus(topped), "done");
  });
});

describe("3D pallet", () => {
  it("draws every box with its EFD number", () => {
    const html = pallet3dHtml({ id: "P3", product: "tap", efds: range(70001, 8), packed: ["70001"], width: 340, height: 250 });
    assert.equal((html.match(/class="p3d-box"/g) || []).length, 8);
    for (const efd of range(70001, 8)) assert.ok(html.includes(`>${efd}<`), efd);
    assert.ok(html.includes("Packed 1"));
    assert.ok(html.includes("Next 70002"));
  });
});

describe("Global and Verizon colours", () => {
  it("a pallet's own setting wins, else the sheet's note", () => {
    const split = { gen4Note: "Fusion Verizon", tapNote: "" };
    assert.equal(palletComms(split, { product: "gen4" }), "verizon");
    assert.equal(palletComms(split, { product: "gen4", comms: "global" }), "global");
    assert.equal(palletComms(split, { product: "tap" }), null);
  });

  it("packed boxes are green for Global, red for Verizon, grey when not known", () => {
    const draw = comms => pallet3dHtml({ id: "P1", product: "gen4", comms, efds: range(90001, 4), packed: ["90001"], width: 340, height: 250 });
    assert.ok(draw("global").includes("#22c55e"));
    assert.ok(draw("verizon").includes("#ef4444") && !draw("verizon").includes("#22c55e"));
    assert.ok(draw(null).includes("#94a3b8") && draw(null).includes("c-other"));
  });
});
