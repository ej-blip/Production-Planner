// Production Planner — 3D floor plans (Hardware Check benches first).
//
// Pure module, no Firebase: the bench layout and its sizes, where each unit
// sits (bench and space), moving a unit, the fit checks, where the pallets
// stand, and the 3D picture. The live card is js/floor-bench.js; styles in
// css/floor3d.css.
//
// The floor: rows of benches running front to back. From the left wall, one
// row on its own, then rows back to back in pairs, with an aisle between
// each. Benches are numbered from the right-hand row, front to back, and the
// units take the spaces in that order, so EFD numbers run right to left.
//
// Units come from the open packaging split (one per EFD number, with its
// pallet) or, with no split, from the job cards at Hardware Check (a card of
// 20 Gen4 Verizon is 20 units "jobId:1" … "jobId:20"). Global units are
// green, Verizon red, anything else grey.

export const FLOOR_DEFAULTS = {
  rows: 4, perRow: 3,
  benchLength: 2100, benchDepth: 800, benchHeight: 900,
  benchGap: 150, aisle: 2000,
  perBench: 3, minGap: 100,
  // Unit sizes on the bench (mm): placeholders until confirmed (TASKS.md).
  sizes: {
    gen4: { l: 560, w: 420, h: 200 },
    tap: { l: 320, w: 320, h: 260 },
    other: { l: 450, w: 400, h: 200 }
  }
};
export const PRODUCT_NAME = { gen4: "Gen4", tap: "Tap", other: "Other" };
export const COMMS_NAME = { global: "Global", verizon: "Verizon" };
const SHORT = { gen4: "G4", tap: "TAP", other: "" };
const MAX_UNITS = 600;

// Pallets (mm, to confirm, see TASKS.md). js/pallets.js uses these too.
export const PALLET_MM = { size: 1165, deck: 150, gap: 12, maxHeight: 1500 };
export const PALLET_BOX = { gen4: { perLayer: 2, h: 225 }, tap: { perLayer: 9, h: 330 } };
// Tap boxes fill the outside of the 3 × 3 first; the middle goes last.
export const TAP_CELLS = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2], [1, 1]];

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));
const whole = (value, min, max, fallback) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};

// ---------------------------------------------------------------------
// Layout and sizes
// ---------------------------------------------------------------------
export const SETTING_LIMITS = {
  rows: [1, 8], perRow: [1, 10], benchLength: [500, 6000], benchDepth: [300, 3000],
  benchGap: [0, 5000], aisle: [300, 6000], perBench: [1, 12], minGap: [0, 2000]
};
export const SIZE_LIMITS = { l: [50, 3000], w: [50, 3000], h: [20, 2000] };

export function floorSettings(data) {
  const src = data || {};
  const out = { benchHeight: FLOOR_DEFAULTS.benchHeight, sizes: {} };
  for (const [key, [min, max]] of Object.entries(SETTING_LIMITS)) out[key] = whole(src[key], min, max, FLOOR_DEFAULTS[key]);
  for (const product of Object.keys(FLOOR_DEFAULTS.sizes)) {
    const given = src.sizes?.[product] || {}, fallback = FLOOR_DEFAULTS.sizes[product];
    out.sizes[product] = Object.fromEntries(Object.entries(SIZE_LIMITS)
      .map(([key, [min, max]]) => [key, whole(given[key], min, max, fallback[key])]));
  }
  return out;
}

// What gets saved for the layout (the stored doc never holds benchHeight).
export function settingsToStore(settings) {
  const s = floorSettings(settings);
  const out = { sizes: s.sizes };
  for (const key of Object.keys(SETTING_LIMITS)) out[key] = s[key];
  return out;
}

export const benchCount = s => s.rows * s.perRow;
export const spaceCount = s => benchCount(s) * s.perBench;

// Spaced evenly: each unit sits in the middle of an equal share of the bench.
// gap = space between two units; max = most that fit with at least minGap.
export function benchFit(settings, product) {
  const s = floorSettings(settings);
  const unit = s.sizes[product] || s.sizes.other;
  const gap = Math.floor(s.benchLength / s.perBench - unit.l);
  const max = Math.max(0, Math.floor(s.benchLength / (unit.l + s.minGap)));
  const deep = unit.w > s.benchDepth;
  return { gap, max, deep, fits: gap >= 0 && !deep, roomy: gap >= s.minGap && !deep };
}

// ---------------------------------------------------------------------
// Units from job cards
// ---------------------------------------------------------------------
export function commsFromText(text) {
  const t = String(text || "").toLowerCase();
  if (/verizon|\bvz\b/.test(t)) return "verizon";
  if (/global|\bgl\b/.test(t)) return "global";
  return null;
}

export function unitKind(job) {
  const key = String(job.unitKey || "").toLowerCase();
  if (key) return key.includes("tap") ? "tap" : key.includes("gen4") ? "gen4" : "other";
  return job.unitType === "tap" ? "tap" : job.unitType === "gen4" ? "gen4" : "other";
}

export function jobComms(job) {
  const fromKey = commsFromText(job.commsKey);
  if (fromKey) return fromKey;
  if (unitKind(job) === "other") return null; // e.g. Solar: no comms
  return commsFromText(job.commsType);
}

export function unitTokens(jobs) {
  const sorted = (jobs || []).slice()
    .sort((a, b) => String(a.day || "").localeCompare(String(b.day || "")) || String(a.id).localeCompare(String(b.id)));
  const out = [];
  for (const job of sorted) {
    const qty = Math.max(0, Math.floor(Number(job.quantity) || 0));
    const product = unitKind(job), comms = jobComms(job);
    for (let i = 1; i <= qty && out.length < MAX_UNITS; i++) {
      out.push({ id: `${job.id}:${i}`, jobId: job.id, product, comms, customer: job.customer || "" });
    }
  }
  return out;
}

export function unitName(token) {
  return [PRODUCT_NAME[token.product], COMMS_NAME[token.comms]].filter(Boolean).join(" · ");
}

// Units from a packaging split: one per EFD number not yet packed. Each has
// its own space (home = its place in the split), so packing one leaves the
// others where they are.
// pallets: [{ id, product, comms, efds }], packed: { efd: stamp }
export function splitTokens(pallets, packed = {}) {
  const out = [], seen = new Set();
  let home = 0;
  for (const pallet of pallets || []) {
    const product = pallet.product === "tap" ? "tap" : "gen4";
    for (const efd of pallet.efds || []) {
      if (!seen.has(efd) && !packed[efd] && out.length < MAX_UNITS) {
        out.push({ id: efd, efd, pallet: pallet.id, product, comms: pallet.comms || null, home });
      }
      seen.add(efd);
      home++;
    }
  }
  return out;
}

// ---------------------------------------------------------------------
// Where units sit: spots = { unitId: "b4s2" | "wait" }
// ---------------------------------------------------------------------
export const slotId = (bench, slot) => `b${bench}s${slot}`;
export function parseSlot(id) {
  const match = /^b(\d{1,3})s(\d{1,2})$/.exec(String(id || ""));
  return match ? { bench: Number(match[1]), slot: Number(match[2]) } : null;
}
export function slotList(settings) {
  const s = floorSettings(settings), out = [];
  for (let bench = 1; bench <= benchCount(s); bench++) {
    for (let slot = 1; slot <= s.perBench; slot++) out.push(slotId(bench, slot));
  }
  return out;
}

// Saved spots first. Then, units with a home (from a split) go to it; other
// units fill the free spaces in bench order. What doesn't fit (or was put
// aside) is waiting. A split's units past the last space wait too, so
// packing one never moves another along.
export function placeUnits(tokens, spots, settings) {
  const slots = slotList(settings);
  const valid = new Set(slots);
  const saved = spots || {};
  const at = new Map(), where = new Map(), loose = [];
  for (const token of tokens) {
    const spot = saved[token.id];
    if (spot === "wait") where.set(token.id, "wait");
    else if (valid.has(spot) && !at.has(spot)) { at.set(spot, token); where.set(token.id, spot); }
    else loose.push(token);
  }
  const rest = [];
  for (const token of loose) {
    const home = token.home == null ? null : slots[token.home];
    if (home && !at.has(home)) { at.set(home, token); where.set(token.id, home); }
    else if (token.home != null && token.home >= slots.length) where.set(token.id, "wait");
    else rest.push(token);
  }
  let next = 0;
  for (const token of rest) {
    while (next < slots.length && at.has(slots[next])) next++;
    if (next < slots.length) { at.set(slots[next], token); where.set(token.id, slots[next]); next++; }
    else where.set(token.id, "wait");
  }
  return { slots, at, where, waiting: tokens.filter(t => where.get(t.id) === "wait") };
}

// Moving one unit saves where every unit is now, so nothing else shuffles.
// Dropping on a unit swaps the two. Returns the new spots, or null.
export function moveUnit(placement, unitId, target) {
  const from = placement.where.get(unitId);
  if (!from || !target || from === target) return null;
  const spots = Object.fromEntries(placement.where);
  if (target === "wait") {
    spots[unitId] = "wait";
    return spots;
  }
  if (!placement.slots.includes(target)) return null;
  const other = placement.at.get(target);
  spots[unitId] = target;
  if (other && other.id !== unitId) spots[other.id] = from;
  return spots;
}

export function floorChecks(settings, tokens) {
  const s = floorSettings(settings);
  const spaces = spaceCount(s), count = tokens.length;
  const checks = [count <= spaces
    ? { ok: true, text: `${spaces} spaces · ${count} units` }
    : { ok: false, warn: true, text: `${spaces} spaces · ${count - spaces} waiting` }];
  const products = [...new Set(tokens.map(t => t.product))];
  if (!products.length) products.push("gen4");
  for (const product of products) {
    const fit = benchFit(s, product), name = PRODUCT_NAME[product];
    if (fit.deep) checks.push({ ok: false, text: `${name} · deeper than the bench` });
    else if (!fit.fits) checks.push({ ok: false, text: `${name} · ${s.perBench} don't fit · max ${fit.max}` });
    else if (!fit.roomy) checks.push({ ok: false, warn: true, text: `${name} · ${fit.gap} mm apart` });
    else checks.push({ ok: true, text: `${name} · ${fit.gap} mm apart` });
  }
  return checks;
}


// ---------------------------------------------------------------------
// Floor geometry (mm). x runs left to right, y back to front.
// ---------------------------------------------------------------------
const MARGIN = 400, BACK_GAP = 100, SLAB = 50, FRONT_PAD = 450, STRIP_GAP = 400;

// Rows from the left wall: one on its own, then pairs back to back.
export function rowGroups(rows) {
  const groups = [[0]];
  for (let r = 1; r < rows; r += 2) groups.push(r + 1 < rows ? [r, r + 1] : [r]);
  return groups;
}

// Benches are numbered from the right-hand row, front to back.
export function floorGeometry(settings) {
  const s = floorSettings(settings);
  const rowLength = s.perRow * s.benchLength + (s.perRow - 1) * s.benchGap;
  const groups = [], aisles = [], rowX = [];
  let x = MARGIN;
  rowGroups(s.rows).forEach((rows, i) => {
    if (i) { aisles.push({ x, y: MARGIN, w: s.aisle, l: rowLength }); x += s.aisle; }
    const x0 = x;
    rows.forEach((r, k) => { if (k) x += BACK_GAP; rowX[r] = x; x += s.benchDepth; });
    groups.push({ rows, x: x0, w: x - x0 });
  });
  const benches = [];
  for (let fromRight = 0; fromRight < s.rows; fromRight++) {
    const r = s.rows - 1 - fromRight;
    for (let k = 0; k < s.perRow; k++) {
      benches.push({
        n: benches.length + 1, row: fromRight + 1,
        x: rowX[r], y: MARGIN + (s.perRow - 1 - k) * (s.benchLength + s.benchGap),
        w: s.benchDepth, l: s.benchLength
      });
    }
  }
  const front = MARGIN + rowLength;
  return { benches, groups, aisles, rowLength, front, width: x + MARGIN, depth: front + 2 * FRONT_PAD + PALLET_MM.size };
}

// Centre of a unit's space (mm). Space 1 is at the front end of the bench.
export function slotCentre(settings, geometry, id) {
  const s = floorSettings(settings), spot = parseSlot(id);
  const bench = spot && spot.slot <= s.perBench && geometry.benches[spot.bench - 1];
  if (!bench) return null;
  const share = s.benchLength / s.perBench;
  return { x: bench.x + bench.w / 2, y: bench.y + bench.l - share * (spot.slot - 0.5), share };
}

// Where the pallets stand. In turn from the right: the aisle between two
// groups of rows, the front of a back-to-back pair, the next aisle, and so
// on; then the back half of each aisle, the front of rows on their own, and
// then a line across the front. A pallet alone in an aisle stands level
// with its units.
// pallets: [{ id, homes: [space index…] }] → { spots: [{ id, x, y, front }], depth }
export function palletSpots(settings, geometry, pallets) {
  const s = floorSettings(settings), g = geometry, PAL = PALLET_MM.size;
  const frontY = g.front + FRONT_PAD + PAL / 2;
  const aisleFits = s.aisle >= PAL + 100 && g.rowLength >= PAL + 200;
  const twoFit = aisleFits && g.rowLength >= 2 * PAL + 600;
  const main = [], second = [], singles = [];
  for (let i = g.groups.length - 1; i >= 0; i--) {
    const group = g.groups[i];
    (group.rows.length > 1 ? main : singles).push({ kind: "front", x: group.x + group.w / 2, y: frontY });
    if (i > 0 && aisleFits) {
      const aisle = g.aisles[i - 1], x = aisle.x + aisle.w / 2;
      main.push({ kind: "aisle", aisle: i - 1, x });
      if (twoFit) second.push({ kind: "aisle", aisle: i - 1, x });
    }
  }
  const choices = [...main, ...second, ...singles];
  const spots = (pallets || []).map((p, i) => ({ id: p.id, ...(choices[i] || { kind: "strip" }) }));

  // Pallets in an aisle: level with their units (two share it front and back).
  const slots = slotList(s), slotY = slots.map(id => slotCentre(s, g, id).y);
  const middle = MARGIN + g.rowLength / 2;
  const centre = p => {
    const ys = (p.homes || []).filter(i => i < slotY.length).map(i => slotY[i]);
    return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : middle;
  };
  const lo = MARGIN + PAL / 2 + 100, hi = g.front - PAL / 2 - 100;
  const clamp = y => Math.min(hi, Math.max(lo, y));
  const byAisle = new Map();
  spots.forEach((spot, i) => {
    if (spot.kind !== "aisle") return;
    spot.c = centre(pallets[i]);
    byAisle.set(spot.aisle, [...(byAisle.get(spot.aisle) || []), spot]);
  });
  for (const list of byAisle.values()) {
    if (list.length === 1) list[0].y = clamp(list[0].c);
    else {
      list.sort((a, b) => b.c - a.c);
      list[0].y = clamp(MARGIN + g.rowLength * 0.75);
      list[1].y = clamp(MARGIN + g.rowLength * 0.25);
    }
  }

  // The rest: a line across the front, right to left, more lines as needed.
  const usedFront = spots.filter(spot => spot.kind === "front").map(spot => spot.x);
  const xsFor = row => {
    const xs = [];
    if (g.width < 2 * MARGIN + PAL) xs.push(g.width / 2);
    else for (let x = g.width - MARGIN - PAL / 2; x >= MARGIN + PAL / 2 - 0.5; x -= PAL + 300) xs.push(x);
    return row ? xs : xs.filter(x => !usedFront.some(u => Math.abs(u - x) < PAL + 200));
  };
  const need = spots.filter(spot => spot.kind === "strip").length;
  const line = [];
  for (let row = 0; line.length < need && row < 60; row++) xsFor(row).forEach(x => line.push({ x, y: frontY + row * (PAL + STRIP_GAP), row }));
  let k = 0, rows = 1;
  spots.forEach(spot => {
    if (spot.kind !== "strip") return;
    const at = line[k++];
    Object.assign(spot, { kind: "front", x: at.x, y: at.y });
    rows = Math.max(rows, at.row + 1);
  });
  return {
    spots: spots.map(spot => ({ id: spot.id, x: spot.x, y: spot.y, front: spot.kind === "front" })),
    depth: g.front + 2 * FRONT_PAD + rows * PAL + (rows - 1) * STRIP_GAP
  };
}

// ---------------------------------------------------------------------
// 3D picture (CSS 3D, orthographic like the pallet)
// ---------------------------------------------------------------------
const UNIT_PAINT = {
  global: { top: "#4ade80", lit: "#22c55e", shade: "#16a34a", bc: "rgba(220, 252, 231, 0.85)" },
  verizon: { top: "#f87171", lit: "#ef4444", shade: "#dc2626", bc: "rgba(254, 226, 226, 0.85)" },
  other: { top: "#cbd5e1", lit: "#94a3b8", shade: "#64748b", bc: "rgba(241, 245, 249, 0.85)" }
};
const UNIT_DIM = {
  global: { top: "rgba(74, 222, 128, 0.2)", lit: "rgba(34, 197, 94, 0.16)", shade: "rgba(22, 163, 74, 0.14)", bc: "rgba(187, 247, 208, 0.35)" },
  verizon: { top: "rgba(248, 113, 113, 0.2)", lit: "rgba(239, 68, 68, 0.16)", shade: "rgba(220, 38, 38, 0.14)", bc: "rgba(254, 202, 202, 0.35)" },
  other: { top: "rgba(203, 213, 225, 0.2)", lit: "rgba(148, 163, 184, 0.16)", shade: "rgba(100, 116, 139, 0.14)", bc: "rgba(241, 245, 249, 0.35)" }
};
const PAINT = {
  frame: { lit: "rgba(103, 232, 249, 0.05)", shade: "rgba(103, 232, 249, 0.03)", bc: "rgba(103, 232, 249, 0.38)" },
  slab: { top: "#1e40af", lit: "#2563eb", shade: "#1d4ed8", bc: "rgba(103, 232, 249, 0.75)" },
  deck: { top: "rgba(30, 58, 138, 0.95)", lit: "rgba(30, 58, 138, 0.95)", shade: "rgba(23, 37, 84, 0.95)", bc: "rgba(103, 232, 249, 0.75)" },
  ghost: { top: "rgba(37, 70, 160, 0.94)", lit: "rgba(30, 58, 138, 0.94)", shade: "rgba(23, 37, 84, 0.94)", bc: "rgba(103, 232, 249, 0.85)" },
  ghostOn: { top: "rgba(59, 100, 210, 0.95)", lit: "rgba(45, 80, 180, 0.95)", shade: "rgba(30, 58, 138, 0.95)", bc: "#ffffff" },
  ghostDim: { top: "rgba(30, 58, 138, 0.55)", lit: "rgba(30, 58, 138, 0.5)", shade: "rgba(23, 37, 84, 0.5)", bc: "rgba(103, 232, 249, 0.3)" }
};
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const ENV = 15; // the "to pack" block sits just outside the boxes

// Turning: −40° … 40° in steps of 20° (further round, the pallet numbers
// squash together).
export const TURN = { min: -40, max: 40, step: 20, start: 20 };

export function floorView(view, angle = TURN.start) {
  const top = view === "top";
  const tilt = top ? 0 : 52;
  const deg = top ? 0 : Math.max(TURN.min, Math.min(TURN.max, Number(angle) || 0));
  const r = Math.PI / 180;
  const ct = Math.cos(tilt * r), st = Math.sin(tilt * r), c = Math.cos(deg * r), s = Math.sin(deg * r);
  return {
    top, tilt, deg, s, c,
    project: (u, v, z) => [u * c - v * s, (u * s + v * c) * ct - z * st],
    seen: (nx, ny) => (nx * s + ny * c) * st > 0.01,
    lit: (nx, ny) => nx * c - ny * s > 0
  };
}

function sideTf(nx, ny, w, d, h) {
  const tx = ny, ty = -nx;
  const ox = nx === 1 ? w : nx === -1 ? 0 : tx < 0 ? w : 0;
  const oy = ny === 1 ? d : ny === -1 ? 0 : ty < 0 ? d : 0;
  return { width: nx !== 0 ? d : w, tf: `matrix3d(${tx},${ty},0,0,0,0,-1,0,${nx},${ny},0,0,${ox},${oy},${h},1)` };
}

const rangeText = efds => !efds.length ? "" : efds.length === 1 ? efds[0] : `${efds[0]}–${efds[efds.length - 1]}`;

// options: { settings, tokens, placement, pallets: [{ id, product, comms,
//            efds, packed: [efd… in the order they were packed] }],
//            view: "3d"|"top", angle, focus (pallet id), width, height,
//            title, subtitle }
// Returns { html, tags: [{ bench, x, y }], slots: [{ id, x, y }], reach,
// scale }: bench name tags and space centres are px inside the picture.
export function floor3dHtml(options) {
  const s = floorSettings(options.settings);
  const g = floorGeometry(s);
  const placement = options.placement;
  const v = floorView(options.view, options.angle);
  const W = Number(options.width || 900), H = Number(options.height || 600);
  const focus = options.focus || null;
  const PAL = PALLET_MM.size, DECK = PALLET_MM.deck, GAP = PALLET_MM.gap;
  const BH = s.benchHeight, share = s.benchLength / s.perBench;
  const esc = escapeHtml;

  // Pallets: each EFD's home space, then where the pallet stands.
  let home = 0;
  const pallets = (options.pallets || []).map(p => {
    const efds = p.efds || [];
    const box = PALLET_BOX[p.product === "tap" ? "tap" : "gen4"];
    const packedSet = new Set((p.packed || []).filter(e => efds.includes(e)));
    const done = [...packedSet];
    return {
      ...p, product: p.product === "tap" ? "tap" : "gen4", efds, box, done,
      todo: efds.filter(e => !packedSet.has(e)), homes: efds.map(() => home++),
      top: DECK + Math.max(1, Math.ceil(efds.length / box.perLayer)) * box.h
    };
  });
  const layout = palletSpots(s, g, pallets);
  pallets.forEach((p, i) => {
    const spot = layout.spots[i];
    Object.assign(p, { cx: spot.x, cy: spot.y, x: spot.x - PAL / 2, y: spot.y - PAL / 2, front: spot.front });
  });
  const FW = g.width, FD = layout.depth;

  // Fit the floor, the benches with units, and the pallets with their tags.
  const P0 = (x, y, z) => v.project(x - FW / 2, y - FD / 2, z);
  const tallest = Math.max(...Object.values(s.sizes).map(size => size.h));
  const pts = [[0, 0], [FW, 0], [0, FD], [FW, FD]].map(([x, y]) => P0(x, y, 0));
  g.benches.forEach(b => [[0, 0], [b.w, 0], [0, b.l], [b.w, b.l]].forEach(([x, y]) => pts.push(P0(b.x + x, b.y + y, v.top ? 0 : BH + tallest + 150))));
  pallets.forEach(p => {
    [[0, 0], [PAL, 0], [0, PAL], [PAL, PAL]].forEach(([x, y]) => pts.push(P0(p.x + x, p.y + y, v.top ? 0 : p.top + (p.front ? 0 : 700))));
    if (p.front) pts.push(P0(p.cx, p.y + PAL + 650, 0));
  });
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  // Pallet plates are a fixed size in px: fit again if one would spill over.
  const PLATE = 50;
  const plateAt = p => (p.front ? P0(p.cx, p.y + PAL + 150, 0) : P0(p.cx, p.cy, v.top ? 0 : p.top))[1];
  const area = { l: 16, r: W - 16, t: 78, b: H - 14 };
  let S = 1, ox = 0, oy = 0;
  for (let pass = 0; pass < 4; pass++) {
    S = Math.min((area.r - area.l) / (maxX - minX), (area.b - area.t) / (maxY - minY));
    ox = (area.l + area.r) / 2 - ((minX + maxX) / 2) * S;
    oy = (area.t + area.b) / 2 - ((minY + maxY) / 2) * S;
    const low = Math.max(-Infinity, ...pallets.filter(p => p.front).map(p => oy + plateAt(p) * S + 6 + PLATE));
    const high = Math.min(Infinity, ...pallets.filter(p => !p.front).map(p => oy + plateAt(p) * S - 12 - PLATE));
    if (low <= H - 10 && high >= 10) break;
    if (low > H - 10) area.b -= low - (H - 10) + 2;
    if (high < 10) area.t += 10 - high + 2;
  }
  const r2 = n => Math.round(n * 100) / 100;
  const px = n => r2(n * S);
  const scr = (x, y, z) => { const q = P0(x, y, z); return { x: r2(ox + q[0] * S), y: r2(oy + q[1] * S) }; };

  const box = (x, y, z, w, d, h, c) => {
    const Wp = px(w), Dp = px(d), Hp = px(h);
    let faces = "";
    SIDES.forEach(([nx, ny]) => {
      if (!v.seen(nx, ny)) return;
      const t = sideTf(nx, ny, Wp, Dp, Hp);
      faces += `<div class="f3d-f" style="width:${t.width}px;height:${Hp}px;transform:${t.tf};background:${v.lit(nx, ny) ? c.lit : c.shade};border-color:${c.bc}"></div>`;
    });
    if (c.top) faces += `<div class="f3d-f" style="width:${Wp}px;height:${Dp}px;transform:translateZ(${Hp}px);background:${c.top};border-color:${c.bc}"></div>`;
    return `<div class="f3d-box" style="left:${px(x)}px;top:${px(y)}px;width:${Wp}px;height:${Dp}px;transform:translateZ(${px(z)}px)">${faces}</div>`;
  };

  let scene = "", over = "";
  const slots = [];

  // Labels on top of the picture keep out of each other's way: units and
  // pallet numbers stay put, then each pallet plate and bench tag takes the
  // first of its places that covers the least.
  const taken = [];
  const rectAt = (x, y, w, h) => ({ l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 });
  const covered = rect => taken.reduce((sum, o) => sum + Math.max(0, Math.min(rect.r, o.r) - Math.max(rect.l, o.l)) * Math.max(0, Math.min(rect.b, o.b) - Math.max(rect.t, o.t)), 0)
    + (rect.l < 4 || rect.r > W - 4 || rect.t < 4 || rect.b > H - 4 ? 1e6 : 0);
  const pick = choices => {
    let best = choices[0], least = Infinity;
    for (const choice of choices) {
      const cost = covered(choice.rect);
      if (cost < least - 1) { least = cost; best = choice; }
      if (cost === 0) break;
    }
    taken.push(best.rect);
    return best;
  };

  // Benches: a see-through frame under a solid top.
  const benchTagChoices = [];
  g.benches.forEach(b => {
    if (!v.top) scene += box(b.x, b.y, 0, b.w, b.l, BH - SLAB, PAINT.frame);
    scene += box(b.x, b.y, BH - SLAB, b.w, b.l, SLAB, PAINT.slab);
    const mid = BH - SLAB / 2, near = v.deg >= 0 ? b.x + b.w : b.x, far = v.deg >= 0 ? b.x : b.x + b.w;
    const places = v.top
      ? [scr(b.x + b.w / 2, b.y + b.l, 0), scr(b.x + b.w / 2, b.y, 0)]
      : [scr(near, b.y + b.l / 2, mid), scr(near, b.y + b.l * 0.2, mid), scr(near, b.y + b.l * 0.8, mid), scr(b.x + b.w / 2, b.y + b.l, mid), scr(far, b.y + b.l / 2, mid)];
    benchTagChoices.push({ bench: b.n, places });
  });

  // Spaces (outlined while dragging) and the units on them.
  const counts = {};
  (options.tokens || []).forEach(t => { counts[t.product] = (counts[t.product] || 0) + 1; });
  const common = s.sizes[Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || "gen4"];
  slotList(s).forEach(id => {
    const c = slotCentre(s, g, id);
    const token = placement?.at.get(id);
    scene += `<div class="f3d-slot${token ? " filled" : ""}" data-slot="${id}" style="left:${px(c.x - s.benchDepth / 2)}px;top:${px(c.y - share / 2)}px;width:${px(s.benchDepth)}px;height:${px(share)}px;transform:translateZ(${px(BH) + 0.5}px)"><span style="width:${px(Math.min(s.benchDepth, common.w))}px;height:${px(Math.min(share, common.l))}px"></span></div>`;
    const at = scr(c.x, c.y, BH);
    slots.push({ id, x: at.x, y: at.y });
    if (!token) return;
    const size = s.sizes[token.product] || s.sizes.other;
    const l = Math.min(size.l, share), w = Math.min(size.w, s.benchDepth);
    const comms = UNIT_PAINT[token.comms] ? token.comms : "other";
    const dim = !!focus && token.pallet !== focus;
    scene += box(c.x - w / 2, c.y - l / 2, BH, w, l, size.h, (dim ? UNIT_DIM : UNIT_PAINT)[comms]);
    const t = scr(c.x, c.y, BH + size.h);
    taken.push(rectAt(t.x, t.y, 40, 26));
    const label = token.efd ? `Pack ${token.efd}${token.pallet ? ` on ${token.pallet}` : ""}` : unitName(token);
    over += `<button type="button" class="fl-hit c-${comms}${dim ? " dim" : ""}" data-unit="${esc(token.id)}" data-spot="${id}" aria-label="${esc(label)}" style="left:${t.x}px;top:${t.y}px"><b>${esc(token.efd || SHORT[token.product] || "")}</b>${token.pallet ? `<small>${esc(token.pallet)}</small>` : ""}</button>`;
  });

  // Pallets: packed boxes in the unit's colour, the rest one "to pack" block.
  pallets.forEach(p => {
    const dim = !!focus && focus !== p.id;
    const env = !focus ? PAINT.ghost : focus === p.id ? PAINT.ghostOn : PAINT.ghostDim;
    const comms = UNIT_PAINT[p.comms] ? p.comms : "other";
    const packedPaint = (dim ? UNIT_DIM : UNIT_PAINT)[comms];
    const per = p.box.perLayer, bh = p.box.h, layers = Math.max(1, Math.ceil(p.efds.length / per));
    const stackTop = DECK + layers * bh;
    const cellOf = i => {
      if (p.product === "gen4") { const gw = (PAL - GAP) / 2; return { x: (i % 2) * (gw + GAP), y: 0, w: gw, d: PAL }; }
      const sz = (PAL - 2 * GAP) / 3, cell = TAP_CELLS[i % 9];
      return { x: cell[0] * (sz + GAP), y: cell[1] * (sz + GAP), w: sz, d: sz };
    };
    scene += box(p.x, p.y, 0, PAL, PAL, DECK, PAINT.deck);
    p.done.concat(p.todo).forEach((efd, i) => {
      const cell = cellOf(i), z = DECK + Math.floor(i / per) * bh, packed = i < p.done.length;
      if (packed) scene += box(p.x + cell.x, p.y + cell.y, z, cell.w, cell.d, bh, packedPaint);
      if (!v.top && p.product === "gen4") {
        const t = scr(p.x + cell.x + cell.w / 2, p.y + PAL + (packed ? 0 : ENV), z + bh / 2);
        taken.push(rectAt(t.x, t.y, 34, 13));
        over += `<button type="button" class="fl-num${packed ? ` on c-${comms}` : ""}${dim ? " dim" : ""}" data-fl-efd="${esc(efd)}" aria-pressed="${packed}" aria-label="${esc(packed ? `${efd} packed on ${p.id}` : `Pack ${efd} on ${p.id}`)}" style="left:${t.x}px;top:${t.y}px">${esc(efd)}</button>`;
      }
    });
    const n = p.done.length, full = Math.floor(n / per), part = n % per;
    const zAbove = DECK + (full + (part ? 1 : 0)) * bh;
    if (part) {
      // The part-packed layer: its empty spaces.
      for (let i = n; i < (full + 1) * per; i++) {
        const cell = cellOf(i);
        const x0 = cell.x <= 0 ? -ENV : cell.x, y0 = cell.y <= 0 ? -ENV : cell.y;
        const x1 = cell.x + cell.w >= PAL - 0.5 ? PAL + ENV : cell.x + cell.w, y1 = cell.y + cell.d >= PAL - 0.5 ? PAL + ENV : cell.y + cell.d;
        const last = zAbove >= stackTop;
        scene += box(p.x + x0, p.y + y0, DECK + full * bh, x1 - x0, y1 - y0, bh + (last ? ENV : 0), last ? env : { ...env, top: "" });
      }
    }
    if (zAbove < stackTop) scene += box(p.x - ENV, p.y - ENV, zAbove, PAL + 2 * ENV, PAL + 2 * ENV, stackTop - zAbove + ENV, env);

  });

  // Pallet plates: above the pallet, in front of it, or behind it.
  const PW = 136, PH = 46;
  pallets.forEach(p => {
    const up = at => ({ x: at.x, y: r2(at.y - 12), below: false, rect: { l: at.x - PW / 2, r: at.x + PW / 2, t: at.y - 12 - PH, b: at.y - 12 } });
    const down = at => ({ x: at.x, y: r2(at.y + 6), below: true, rect: { l: at.x - PW / 2, r: at.x + PW / 2, t: at.y + 6, b: at.y + 6 + PH } });
    const above = up(scr(p.cx, p.cy, v.top ? 0 : p.top));
    const inFront = [150, 700, 1250].map(d => down(scr(p.cx, p.y + PAL + d, 0)));
    const behind = [150, 700, 1250].map(d => up(scr(p.cx, p.y - d, 0)));
    const aside = [-1, 1].map(side => down(scr(p.cx + side * (PAL / 2 + 300), p.y + PAL + 150, 0)));
    const spot = pick(p.front ? [inFront[0], ...aside, above, ...inFront.slice(1)] : [above, ...inFront, ...behind]);
    const on = focus === p.id;
    const range = rangeText(p.efds);
    over += `<button type="button" class="fl-ptag${on ? " on" : ""}${spot.below ? " below" : ""}" data-fl-pallet="${esc(p.id)}" aria-pressed="${on}" aria-label="${esc(`${p.id}, ${range}, ${p.done.length} of ${p.efds.length} packed`)}" style="left:${spot.x}px;top:${spot.y}px">
      <b>${esc(p.id)}</b><span><span>${esc(range)}</span><small>${p.done.length}/${p.efds.length} packed</small></span></button>`;
  });

  // Bench tags (the card puts a name list on each).
  const tags = benchTagChoices.map(({ bench, places }) => {
    const spot = pick(places.map(at => ({ x: at.x, y: at.y, rect: rectAt(at.x, at.y, 44, 18) })));
    return { bench, x: spot.x, y: spot.y };
  });

  const aisles = g.aisles.map(a => `<div class="f3d-aisle" style="left:${px(a.x)}px;top:${px(a.y)}px;width:${px(a.w)}px;height:${px(a.l)}px"></div>`).join("");
  const frontAt = scr(g.groups[0].x + g.groups[0].w / 2, FD - 260, 0);
  const SW = px(FW), SH = px(FD);
  const title = options.title ? `<div class="f3d-title"><b>${esc(options.title)}</b>${options.subtitle ? `<span>${esc(options.subtitle)}</span>` : ""}</div>` : "";
  const html = `<div class="f3d" style="width:${W}px;height:${H}px">
    <div class="f3d-scene" aria-hidden="true" style="left:${r2(ox - SW / 2)}px;top:${r2(oy - SH / 2)}px;width:${SW}px;height:${SH}px;transform:rotateX(${v.tilt}deg) rotateZ(${v.deg}deg)">
      <div class="f3d-grid" style="width:${SW}px;height:${SH}px;--step:${px(1000).toFixed(2)}px"></div>${aisles}${scene}
    </div>
    <span class="f3d-front" style="left:${frontAt.x}px;top:${frontAt.y}px">Front</span>
    <span class="p3d-corner tl"></span><span class="p3d-corner tr"></span><span class="p3d-corner bl"></span><span class="p3d-corner br"></span>
    ${title}
    <div class="f3d-over">${over}</div>
  </div>`;
  return { html, tags, slots, reach: Math.max(26, px(share) * 0.75), scale: S };
}
