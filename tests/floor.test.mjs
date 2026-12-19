// The 3D floor plan maths (public/js/floor3d.js): sizes and fit, units
// from job cards, where they sit, moving them, and the picture.
// Made-up data only. Run with: node --test tests/floor.test.mjs
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  floorSettings, settingsToStore, benchFit, unitTokens, jobComms, placeUnits, moveUnit,
  floorChecks, floor3dHtml, slotList, spaceCount, splitTokens, floorGeometry, rowGroups, slotCentre, palletSpots
} from "../public/js/floor3d.js";

const jobs = [
  { id: "b-job", day: "2099-01-02", customer: "Test Co", unitType: "gen4", commsType: "global", quantity: 16 },
  { id: "a-job", day: "2099-01-01", customer: "Test Co", unitType: "gen4", commsType: "verizon", quantity: 20 }
];

describe("layout and fit", () => {
  it("12 benches of 2.1 × 0.8 m, 3 Gen4 a bench, is 36 spaces", () => {
    const s = floorSettings();
    assert.equal(s.rows * s.perRow, 12);
    assert.equal(spaceCount(s), 36);
    assert.equal(slotList(s).length, 36);
    const fit = benchFit(s, "gen4");
    assert.equal(fit.gap, 2100 / 3 - 560);
    assert.equal(fit.max, 3);
    assert.ok(fit.roomy);
  });

  it("flags too many per bench, too little space and too deep", () => {
    assert.equal(benchFit({ perBench: 4 }, "gen4").fits, false);
    const tight = benchFit({ perBench: 3, minGap: 200 }, "gen4");
    assert.ok(tight.fits && !tight.roomy);
    assert.ok(benchFit({ benchDepth: 400 }, "gen4").deep);
  });

  it("bad numbers fall back and only known fields are saved", () => {
    const s = floorSettings({ rows: 99, perBench: "x", sizes: { gen4: { l: 600 } } });
    assert.equal(s.rows, 4);
    assert.equal(s.perBench, 3);
    assert.equal(s.sizes.gen4.l, 600);
    assert.deepEqual(Object.keys(settingsToStore(s)).sort(), ["aisle", "benchDepth", "benchGap", "benchLength", "minGap", "perBench", "perRow", "rows", "sizes"]);
  });
});

describe("units at Hardware Check", () => {
  it("one unit per card quantity, oldest card first, with its colour", () => {
    const tokens = unitTokens(jobs);
    assert.equal(tokens.length, 36);
    assert.equal(tokens[0].id, "a-job:1");
    assert.equal(tokens[0].comms, "verizon");
    assert.equal(tokens[35].id, "b-job:16");
    assert.equal(tokens[35].comms, "global");
  });

  it("a unit with no comms (like Solar) has no colour", () => {
    assert.equal(jobComms({ unitKey: "solar", unitType: "gen4", commsType: "global" }), null);
    assert.equal(jobComms({ unitType: "tap", commsType: "verizon" }), "verizon");
  });

  it("units fill the benches in order and the rest wait", () => {
    const tokens = unitTokens([...jobs, { id: "c-job", day: "2099-01-03", unitType: "gen4", commsType: "global", quantity: 4 }]);
    const placed = placeUnits(tokens, {}, floorSettings());
    assert.equal(placed.at.size, 36);
    assert.equal(placed.waiting.length, 4);
    assert.equal(placed.where.get("a-job:1"), "b1s1");
    assert.equal(placed.where.get("a-job:4"), "b2s1");
  });
});

describe("moving units", () => {
  const s = floorSettings();
  const tokens = unitTokens(jobs);

  it("moving one unit keeps every other unit where it was", () => {
    const before = placeUnits(tokens, {}, s);
    const spots = moveUnit(before, "a-job:1", "wait");
    const after = placeUnits(tokens, spots, s);
    assert.equal(after.where.get("a-job:1"), "wait");
    assert.equal(after.at.has("b1s1"), false);
    for (const t of tokens.slice(1)) assert.equal(after.where.get(t.id), before.where.get(t.id), t.id);
  });

  it("dropping on another unit swaps them; dropping on its own space does nothing", () => {
    const before = placeUnits(tokens, {}, s);
    const spots = moveUnit(before, "a-job:1", "b12s3");
    const after = placeUnits(tokens, spots, s);
    assert.equal(after.where.get("a-job:1"), "b12s3");
    assert.equal(after.where.get("b-job:16"), "b1s1");
    assert.equal(moveUnit(before, "a-job:1", "b1s1"), null);
    assert.equal(moveUnit(before, "a-job:1", "b99s1"), null);
  });

  it("a new card's units go to free spaces, not over saved ones", () => {
    const first = placeUnits(tokens.slice(0, 20), {}, s);
    const spots = moveUnit(first, "a-job:1", "b12s3");
    const later = placeUnits(tokens, spots, s);
    assert.equal(later.where.get("a-job:1"), "b12s3");
    assert.equal(later.at.size, 36);
    assert.equal(later.waiting.length, 0);
  });

  it("checks count spaces and spacing", () => {
    const texts = floorChecks(s, tokens).map(c => c.text);
    assert.deepEqual(texts, ["36 spaces · 36 units", "Gen4 · 140 mm apart"]);
    const over = floorChecks(s, unitTokens([{ id: "x", unitType: "gen4", commsType: "global", quantity: 40 }]));
    assert.equal(over[0].text, "36 spaces · 4 waiting");
    assert.equal(over[0].warn, true);
  });
});

describe("3D floor", () => {
  it("draws every bench space and every placed unit in its colour", () => {
    const s = floorSettings();
    const tokens = unitTokens(jobs);
    const placement = placeUnits(tokens, {}, s);
    for (const view of ["3d", "top"]) {
      const { html, tags } = floor3dHtml({ settings: s, tokens, placement, view, width: 900, height: 560 });
      assert.equal((html.match(/data-slot="/g) || []).length, 36);
      assert.equal((html.match(/data-unit="/g) || []).length, 36);
      assert.equal((html.match(/c-verizon/g) || []).length, 20);
      assert.equal((html.match(/c-global/g) || []).length, 16);
      assert.equal(tags.length, 12);
      for (const tag of tags) assert.ok(tag.x > 0 && tag.x < 900 && tag.y > 0 && tag.y < 560, JSON.stringify(tag));
    }
  });
});

// A made-up packaging split: 36 Gen4 Global on 3 pallets of 12.
const efds = Array.from({ length: 36 }, (_, i) => String(90000 + i));
const splitPallets = [0, 1, 2].map(p => ({ id: `P${p + 1}`, product: "gen4", comms: "global", efds: efds.slice(p * 12, p * 12 + 12) }));

describe("the Hardware Check floor", () => {
  const s = floorSettings();
  const g = floorGeometry(s);

  it("4 rows of 3: one on its own, two back to back, one on its own", () => {
    assert.deepEqual(rowGroups(4), [[0], [1, 2], [3]]);
    assert.deepEqual(rowGroups(1), [[0]]);
    assert.deepEqual(rowGroups(5), [[0], [1, 2], [3, 4]]);
    assert.equal(g.benches.length, 12);
    assert.equal(g.aisles.length, 2);
  });

  it("bench 1 is the right-hand row's front bench; numbers run front to back, then right to left", () => {
    const [b1, b2, b3, b4] = g.benches;
    assert.ok(b1.y > b2.y && b2.y > b3.y, "front to back");
    assert.equal(b1.x, b3.x);
    assert.ok(b4.x < b1.x, "next row to the left");
    assert.equal(Math.max(...g.benches.map(b => b.x)), b1.x);
    const first = slotCentre(s, g, "b1s1"), second = slotCentre(s, g, "b1s2");
    assert.ok(first.y > second.y, "space 1 at the front end");
  });
});

describe("units from a packaging split", () => {
  const s = floorSettings();

  it("EFD numbers take the spaces in order, right to left", () => {
    const tokens = splitTokens(splitPallets);
    assert.equal(tokens.length, 36);
    const placed = placeUnits(tokens, {}, s);
    assert.equal(placed.where.get("90000"), "b1s1");
    assert.equal(placed.where.get("90003"), "b2s1");
    assert.equal(placed.where.get("90035"), "b12s3");
    assert.equal(tokens[12].pallet, "P2");
  });

  it("a packed unit leaves the bench and nothing else moves", () => {
    const before = placeUnits(splitTokens(splitPallets), {}, s);
    const after = placeUnits(splitTokens(splitPallets, { 90000: "2099-01-01T08:00:00", 90013: "2099-01-01T08:01:00" }), {}, s);
    assert.equal(after.at.size, 34);
    assert.equal(after.at.has("b1s1"), false);
    assert.equal(after.where.has("90000"), false);
    for (const [id, spot] of after.where) assert.equal(spot, before.where.get(id), id);
  });

  it("more EFD numbers than spaces: the rest wait, and stay waiting as others are packed", () => {
    const big = [{ id: "P1", product: "gen4", comms: "global", efds: Array.from({ length: 40 }, (_, i) => String(91000 + i)) }];
    const placed = placeUnits(splitTokens(big, { 91000: "2099-01-01T08:00:00" }), {}, s);
    assert.equal(placed.waiting.length, 4);
    assert.equal(placed.at.has("b1s1"), false);
  });

  it("a repeated EFD number is one unit", () => {
    const twice = [{ id: "P1", product: "gen4", efds: ["1001", "1002"] }, { id: "P2", product: "gen4", efds: ["1002", "1003"] }];
    assert.deepEqual(splitTokens(twice).map(t => t.id), ["1001", "1002", "1003"]);
  });
});

describe("where the pallets stand", () => {
  const s = floorSettings();
  const g = floorGeometry(s);
  let home = 0;
  const withHomes = list => list.map(p => ({ ...p, homes: p.efds.map(() => home++) }));

  it("P1 in the right-hand aisle, P2 in front of the middle rows, P3 in the left-hand aisle", () => {
    home = 0;
    const { spots, depth } = palletSpots(s, g, withHomes(splitPallets));
    const [right, left] = [g.aisles[1], g.aisles[0]];
    assert.equal(spots[0].x, right.x + right.w / 2);
    assert.equal(spots[0].front, false);
    const middle = g.groups[1];
    assert.equal(spots[1].x, middle.x + middle.w / 2);
    assert.ok(spots[1].front && spots[1].y > g.front);
    assert.equal(spots[2].x, left.x + left.w / 2);
    assert.equal(depth, g.depth);
  });

  it("extra pallets share the aisles, then line up across the front", () => {
    home = 0;
    const many = withHomes(Array.from({ length: 9 }, (_, i) => ({ id: `P${i + 1}`, efds: [String(92000 + i)] })));
    const { spots, depth } = palletSpots(s, g, many);
    assert.equal(spots[3].x, spots[0].x, "P4 in the right-hand aisle too");
    assert.ok(Math.abs(spots[3].y - spots[0].y) > 1165);
    const seen = new Set(spots.map(sp => `${Math.round(sp.x)},${Math.round(sp.y)}`));
    assert.equal(seen.size, 9, "no two pallets on one spot");
    assert.ok(depth > g.depth, "the floor grows for another line");
  });
});

describe("3D floor with pallets", () => {
  const s = floorSettings();
  const packed = ["90005", "90000"];
  const pallets = splitPallets.map(p => ({ ...p, packed: packed.filter(e => p.efds.includes(e)) }));
  const tokens = splitTokens(splitPallets, { 90000: "x", 90005: "x" });
  const placement = placeUnits(tokens, {}, s);

  it("shows units to tap, pallet numbers and pallet plates", () => {
    const { html, slots } = floor3dHtml({ settings: s, tokens, placement, pallets, view: "3d", width: 1100, height: 800 });
    assert.equal((html.match(/data-unit="/g) || []).length, 34);
    assert.equal((html.match(/data-fl-efd="/g) || []).length, 36);
    assert.equal((html.match(/data-fl-efd="[^"]+" aria-pressed="true"/g) || []).length, 2);
    assert.equal((html.match(/data-fl-pallet="/g) || []).length, 3);
    assert.match(html, /aria-label="Pack 90001 on P1"/);
    assert.match(html, />2\/12 packed</);
    assert.equal(slots.length, 36);
    for (const slot of slots) assert.ok(slot.x > 0 && slot.x < 1100 && slot.y > 0 && slot.y < 800, JSON.stringify(slot));
  });

  it("from the top, no pallet numbers; picking a pallet dims the others", () => {
    const top = floor3dHtml({ settings: s, tokens, placement, pallets, view: "top", width: 1100, height: 800 });
    assert.equal((top.html.match(/data-fl-efd="/g) || []).length, 0);
    const picked = floor3dHtml({ settings: s, tokens, placement, pallets, view: "3d", focus: "P2", width: 1100, height: 800 });
    assert.equal((picked.html.match(/class="fl-hit[^"]*dim/g) || []).length, 34 - 12);
    assert.match(picked.html, /class="fl-ptag on/);
  });
});
