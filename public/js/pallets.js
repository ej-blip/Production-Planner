// Production Planner — pallet splits (no Firebase in here).
//
// Words used here are the team's own:
//   pallet split document – the spreadsheet: customer, totals, PO/CO, and
//                           columns P1, P2… of EFD numbers (one per unit)
//   packaging split       – how the EFD numbers sit on the pallets
//   leftover pallet       – a part-packed pallet carried over to another day
//   top up                – adding new units to a leftover pallet
//
// Exports:
//   readSheetFile(file)         → rows of cell text from an .xlsx or .csv file
//   readPalletSplit(rows)       → { customer, gen4Qty, tapQty, …, pallets, problems }
//   splitChecks(split, others)  → [{ ok, warn, text }] shown as pills
//   palletInfo(split, pallet, today) → progress of one pallet
//   splitStatus(split)          → "waiting" | "packing" | "done"
//   leftoverPallets(splits, today)
//   pallet3dHtml(options)       → the 3D pallet picture as HTML
//   spotText / spotOf / palletHeightMm / layerCount / perLayer / dayKey / dayLabel

import { commsFromText, PALLET_MM, PALLET_BOX, TAP_CELLS } from "./floor3d.js";

export const PRODUCT_LABEL = { gen4: "Gen4", tap: "Tap" };
export const COMMS_LABEL = { global: "Global", verizon: "Verizon" };
export const MAX_HEIGHT_MM = PALLET_MM.maxHeight;

// Pallet and box sizes in mm live in floor3d.js (to confirm, see TASKS.md).
const PAL = PALLET_MM.size, DECK = PALLET_MM.deck, GAP = PALLET_MM.gap, EXP = 110;
const BOX = PALLET_BOX;

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));

// ---------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------
const pad = n => String(n).padStart(2, "0");
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export function stampNow(date = new Date()) {
  return `${dayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function dayLabel(key, { weekday = false } = {}) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(key || ""));
  if (!m) return "";
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${weekday ? WEEKDAYS[date.getDay()] + " " : ""}${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

// ---------------------------------------------------------------------
// Pallet rules
// ---------------------------------------------------------------------
export const perLayer = product => BOX[product].perLayer;
export const layerCount = (product, count) => Math.max(1, Math.ceil(count / perLayer(product)));
export const palletHeightMm = (product, count) => DECK + layerCount(product, count) * BOX[product].h;
export const heightText = mm => `${(mm / 1000).toFixed(2)} m`;

export function spotOf(product, index) {
  if (product === "gen4") return { layer: Math.floor(index / 2) + 1, side: (index % 2) + 1 };
  const cell = TAP_CELLS[index % 9];
  return { layer: Math.floor(index / 9) + 1, row: cell[1] + 1, col: cell[0] + 1 };
}
export function spotText(product, index, count) {
  const spot = spotOf(product, index);
  if (product === "gen4") return `Layer ${spot.layer} · Side ${spot.side}`;
  const layer = layerCount(product, count) > 1 ? `Layer ${spot.layer} · ` : "";
  return `${layer}Row ${spot.row} · Col ${spot.col}`;
}

// ---------------------------------------------------------------------
// Reading the file
// ---------------------------------------------------------------------
export async function readSheetFile(file) {
  const name = String(file?.name || "").toLowerCase();
  if (name.endsWith(".csv") || file?.type === "text/csv") return parseCsv(await file.text());
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readXlsx(bytes);
  throw new Error("This file can't be read. Use .xlsx or .csv.");
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const src = String(text).replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(v => v.trim()));
}

// A small .xlsx reader: the file is a zip of XML parts. Only the first
// sheet's cell text is needed.
async function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("This file can't be read.");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const entries = new Map();
  const decoder = new TextDecoder();
  for (let n = 0; n < count && view.getUint32(at, true) === 0x02014b50; n++) {
    const nameLength = view.getUint16(at + 28, true);
    entries.set(decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)), {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true)
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return {
    names: [...entries.keys()],
    async text(name) {
      const entry = entries.get(name);
      if (!entry) return null;
      const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
      const data = bytes.subarray(start, start + entry.size);
      if (entry.method === 0) return decoder.decode(data);
      if (entry.method !== 8) throw new Error("This file can't be read.");
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return decoder.decode(new Uint8Array(await new Response(stream).arrayBuffer()));
    }
  };
}

const xmlText = s => String(s)
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const runText = xml => [...String(xml).replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
  .map(m => xmlText(m[1])).join("");
const attr = (tag, name) => (new RegExp(`\\s${name}="([^"]*)"`).exec(tag) || [])[1];

function colIndex(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

async function readXlsx(bytes) {
  const zip = await unzip(bytes);
  let sheetPath = null;
  const workbook = await zip.text("xl/workbook.xml");
  const rels = await zip.text("xl/_rels/workbook.xml.rels");
  const firstSheet = workbook && /<sheet\b[^>]*>/.exec(workbook);
  const relId = firstSheet && (/\s(?:\w+:)?id="([^"]+)"/.exec(firstSheet[0]) || [])[1];
  if (relId && rels) {
    const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(tag => attr(tag, "Id") === relId);
    const target = rel && attr(rel, "Target");
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }
  if (!sheetPath || !zip.names.includes(sheetPath)) {
    sheetPath = zip.names.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  }
  const sheet = sheetPath && await zip.text(sheetPath);
  if (!sheet) throw new Error("This file can't be read.");
  const sharedXml = await zip.text("xl/sharedStrings.xml");
  const shared = sharedXml ? [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => runText(m[1])) : [];

  const rows = [];
  for (const m of sheet.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const ref = /\sr="([A-Z]+)(\d+)"/.exec(m[1]);
    if (!ref) continue;
    const type = attr(m[1], "t") || "n";
    const inner = m[2] || "";
    const raw = (/<v>([\s\S]*?)<\/v>/.exec(inner) || [])[1];
    let text = "";
    if (type === "s") text = shared[Number(raw)] ?? "";
    else if (type === "inlineStr") text = runText(inner);
    else if (type === "str") text = xmlText(raw ?? "");
    else if (type === "b") text = raw === "1" ? "TRUE" : "FALSE";
    else if (type === "n" && raw != null) {
      const num = Number(raw);
      text = Number.isFinite(num) ? (Number.isInteger(num) ? String(num) : String(Number(num.toPrecision(12)))) : raw;
    }
    const r = Number(ref[2]) - 1, c = colIndex(ref[1]);
    (rows[r] ||= [])[c] = String(text).trim();
  }
  return Array.from(rows, row => Array.from(row || [], v => v ?? ""));
}

// ---------------------------------------------------------------------
// Reading the pallet split
// ---------------------------------------------------------------------
const EFD = /^[A-Za-z]{0,3}\d{3,12}$/;

function numberAndNote(text) {
  const m = /^(\d+)\s*(.*)$/.exec(String(text || "").trim());
  return m ? { qty: Number(m[1]), note: m[2].trim() } : { qty: null, note: String(text || "").trim() };
}

export function readAccessories(text) {
  const items = [];
  for (const m of String(text || "").matchAll(/([^,&()]+?)\s*\(\s*x\s*(\d+)\s*\)/gi)) {
    const name = m[1].replace(/^[\s,&]*(?:and\s+)?/i, "").trim();
    if (name) items.push({ name: name.slice(0, 80), qty: Number(m[2]) });
  }
  if (!items.length && String(text || "").trim()) items.push({ name: String(text).trim().slice(0, 80), qty: 0 });
  return items.slice(0, 30);
}

// Which pallets hold Gen4 and which Tap: the sheet lists the Gen4 pallets
// first, so pallets count as Gen4 until the Gen4 total is reached.
export function guessProducts(pallets, gen4Qty, tapQty) {
  if (!gen4Qty && tapQty) return pallets.map(() => "tap");
  if (!gen4Qty) return pallets.map(() => "gen4");
  let counted = 0;
  return pallets.map(pallet => {
    if (counted < gen4Qty) { counted += pallet.efds.length; return "gen4"; }
    return "tap";
  });
}

export function readPalletSplit(rows) {
  const grid = Array.isArray(rows) ? rows : [];
  const at = (r, c) => String(grid[r]?.[c] ?? "").trim();
  const cells = [];
  grid.forEach((row, r) => (row || []).forEach((v, c) => { if (String(v ?? "").trim()) cells.push({ r, c, v: String(v).trim() }); }));
  const rightOf = (r, c) => {
    for (let k = c + 1; k < (grid[r] || []).length; k++) if (at(r, k)) return at(r, k);
    return "";
  };
  const labelled = pattern => {
    const cell = cells.find(x => pattern.test(x.v));
    if (!cell) return "";
    const after = (pattern.exec(cell.v)[1] || "").trim();
    return after || rightOf(cell.r, cell.c);
  };

  const gen4 = numberAndNote(labelled(/^total\s*gen\s*4\s*units?\s*:?\s*(.*)$/i));
  const tap = numberAndNote(labelled(/^total\s*tap\s*units?\s*:?\s*(.*)$/i));
  const maxText = labelled(/^max\.?\s*(?:no\.?|number)?\s*(?:of\s*)?pallets?\s*:?\s*(.*)$/i);
  const accCell = cells.find(x => /^acc(?:essories)?\s*[:\-]/i.test(x.v));

  // Pallet columns: the row with the most P1, P2… headings.
  const heads = cells.filter(x => /^p\s*\d{1,2}$/i.test(x.v));
  const byRow = new Map();
  heads.forEach(x => byRow.set(x.r, [...(byRow.get(x.r) || []), x]));
  const headRow = [...byRow.values()].sort((a, b) => b.length - a.length)[0] || [];
  const pallets = headRow.sort((a, b) => a.c - b.c).map(head => {
    const efds = [];
    for (let r = head.r + 1; r < grid.length; r++) {
      const v = at(r, head.c).replace(/\s+/g, "");
      if (EFD.test(v)) efds.push(v);
      else if (v || efds.length) break;
    }
    return { id: `P${Number(head.v.replace(/\D/g, ""))}`, efds };
  }).filter(p => p.efds.length);

  const products = guessProducts(pallets, gen4.qty, tap.qty);
  const problems = [];
  if (!pallets.length) problems.push("No P1, P2… columns of EFD numbers found");

  return {
    customer: labelled(/^customer\s*:?\s*(.*)$/i).slice(0, 80),
    gen4Qty: gen4.qty, gen4Note: gen4.note.slice(0, 80),
    tapQty: tap.qty, tapNote: tap.note.slice(0, 80),
    maxPallets: numberAndNote(maxText).qty,
    po: labelled(/^p\.?o\.?\b\s*[:#]?\s*(.*)$/i).slice(0, 80),
    co: labelled(/^c\.?o\.?\b\s*[:#]?\s*(.*)$/i).slice(0, 80),
    accessories: accCell ? readAccessories(accCell.v.replace(/^acc(?:essories)?\s*[:\-]\s*/i, "")) : [],
    pallets: pallets.map((p, i) => {
      const comms = commsFromText(products[i] === "tap" ? tap.note : gen4.note);
      return { ...p, product: products[i], ...(comms ? { comms } : {}) };
    }),
    problems
  };
}

// ---------------------------------------------------------------------
// Checks, progress and status
// ---------------------------------------------------------------------
export function allEfds(split) {
  return (split.pallets || []).flatMap(p => p.efds || []);
}

export function repeatedEfds(split) {
  const seen = new Set(), repeats = new Set();
  allEfds(split).forEach(e => (seen.has(e) ? repeats.add(e) : seen.add(e)));
  return [...repeats];
}

const listShort = list => list.length > 3 ? `${list.slice(0, 3).join(", ")} +${list.length - 3}` : list.join(", ");

export function splitChecks(split, others = []) {
  const checks = [];
  const efds = allEfds(split);
  const count = product => (split.pallets || []).filter(p => p.product === product).reduce((n, p) => n + p.efds.length, 0);
  checks.push({ ok: efds.length > 0, text: `${efds.length} EFD numbers` });
  const repeats = repeatedEfds(split);
  checks.push(repeats.length ? { ok: false, text: `Repeats · ${listShort(repeats)}` } : { ok: true, text: "No repeats" });
  if (split.gen4Qty != null || split.tapQty != null) {
    const gen4 = count("gen4"), tap = count("tap");
    const matches = gen4 === (split.gen4Qty || 0) && tap === (split.tapQty || 0);
    checks.push(matches
      ? { ok: true, text: `Matches order · ${gen4} Gen4 + ${tap} Tap` }
      : { ok: false, warn: true, text: `Order ${split.gen4Qty || 0} Gen4 + ${split.tapQty || 0} Tap · Pallets ${gen4} + ${tap}` });
  }
  if (split.maxPallets && (split.pallets || []).length > split.maxPallets) {
    checks.push({ ok: false, warn: true, text: `${split.pallets.length} pallets · max ${split.maxPallets}` });
  }
  const tall = (split.pallets || []).filter(p => palletHeightMm(p.product, p.efds.length) > MAX_HEIGHT_MM);
  checks.push(tall.length
    ? { ok: false, warn: true, text: `Over 1.50 m · ${tall.map(p => p.id).join(", ")}` }
    : { ok: true, text: "All pallets ≤ 1.50 m" });
  const mine = new Set(efds);
  const elsewhere = [...new Set(others.filter(o => o.id !== split.id).flatMap(allEfds).filter(e => mine.has(e)))];
  if (elsewhere.length) checks.push({ ok: false, warn: true, text: `On another split · ${listShort(elsewhere)}` });
  return checks;
}

export function palletInfo(split, pallet, today = dayKey()) {
  const packed = split.packed || {};
  const total = pallet.efds.length;
  const packedEfds = pallet.efds.filter(e => packed[e]);
  const todo = pallet.efds.filter(e => !packed[e]);
  const days = packedEfds.map(e => String(packed[e]).slice(0, 10)).sort();
  const doneDay = split.palletsDone?.[pallet.id] || null;
  const started = days[0] || null;
  const todayEfds = packedEfds.filter(e => String(packed[e]).slice(0, 10) === today);
  const leftover = !doneDay && todo.length > 0 && !!started && started < today;
  const state = doneDay ? "done" : leftover ? "leftover" : packedEfds.length ? "packing" : "waiting";
  return {
    total, packed: packedEfds.length, todo, next: todo[0] || null,
    started, doneDay, leftover, state, topUp: leftover ? todo.length : 0,
    today: todayEfds.length,
    lastToday: todayEfds.sort((a, b) => String(packed[b]).localeCompare(String(packed[a])))[0] || null
  };
}

// Global or Verizon: set per pallet, else read from the sheet's totals note
// ("20 Fusion Global"). null when neither is known.
export function palletComms(split, pallet) {
  if (pallet.comms === "global" || pallet.comms === "verizon") return pallet.comms;
  return commsFromText(pallet.product === "tap" ? split.tapNote : split.gen4Note);
}

export function splitStatus(split) {
  const pallets = split.pallets || [];
  if (pallets.length && pallets.every(p => split.palletsDone?.[p.id])) return "done";
  return Object.keys(split.packed || {}).length || Object.keys(split.palletsDone || {}).length ? "packing" : "waiting";
}

export function leftoverPallets(splits, today = dayKey()) {
  return splits.flatMap(split => (split.pallets || [])
    .map(pallet => ({ split, pallet, info: palletInfo(split, pallet, today) }))
    .filter(item => item.info.leftover));
}

export function splitName(split) {
  const day = split.createdDay || (split.createdAt?.toDate ? dayKey(split.createdAt.toDate()) : "");
  return `${split.customer || "Split"}${day ? " " + dayLabel(day) : ""}`;
}

// ---------------------------------------------------------------------
// 3D pallet picture (CSS 3D; styles in css/pallets.css)
// ---------------------------------------------------------------------
// Packed boxes: green for Global, red for Verizon, grey when not known.
const PACKED = {
  global: { top: "#4ade80", lit: "#22c55e", shade: "#16a34a", bc: "rgba(220, 252, 231, 0.8)", ink: "#052e16" },
  verizon: { top: "#f87171", lit: "#ef4444", shade: "#dc2626", bc: "rgba(254, 226, 226, 0.8)", ink: "#450a0a" },
  other: { top: "#cbd5e1", lit: "#94a3b8", shade: "#64748b", bc: "rgba(241, 245, 249, 0.8)", ink: "#0f172a" }
};
const PAINT = {
  next: { top: "rgba(250, 204, 21, 0.5)", lit: "rgba(250, 204, 21, 0.42)", shade: "rgba(250, 204, 21, 0.34)", bc: "#fde047", ink: "#ffffff" },
  focus: { top: "rgba(255, 255, 255, 0.34)", lit: "rgba(255, 255, 255, 0.26)", shade: "rgba(255, 255, 255, 0.18)", bc: "#ffffff", ink: "#ffffff" },
  todo: { top: "rgba(103, 232, 249, 0.07)", lit: "rgba(103, 232, 249, 0.05)", shade: "rgba(103, 232, 249, 0.03)", bc: "rgba(103, 232, 249, 0.6)", ink: "#a5f3fc" }
};
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// options: { id, product, comms, efds, packed (Set or array), focus, view: "stacked"|"layers",
//            turn 0–3, width, height, chrome, fit: "stacked"|"both" }
export function pallet3dHtml(options) {
  const product = options.product === "tap" ? "tap" : "gen4";
  const efds = options.efds || [];
  const packedSet = options.packed instanceof Set ? options.packed : new Set(options.packed || []);
  const W = Number(options.width || 640), H = Number(options.height || 600);
  const exploded = options.view === "layers";
  const turn = ((Number(options.turn || 0) % 4) + 4) % 4;
  const chrome = options.chrome !== false;
  const fitStacked = options.fit === "stacked";
  const focus = options.focus || null;
  const next = efds.find(e => !packedSet.has(e)) || null;
  const comms = options.comms === "global" || options.comms === "verizon" ? options.comms : "other";

  const boxes = efds.map((efd, i) => {
    if (product === "gen4") {
      const d = (PAL - GAP) / 2, h = BOX.gen4.h, layer = Math.floor(i / 2);
      return { efd, x: 0, y: (i % 2) * (d + GAP), w: PAL, d, h, layer, z: DECK + layer * h };
    }
    const s = (PAL - 2 * GAP) / 3, h = BOX.tap.h, layer = Math.floor(i / 9), cell = TAP_CELLS[i % 9];
    return { efd, x: cell[0] * (s + GAP), y: cell[1] * (s + GAP), w: s, d: s, h, layer, z: DECK + layer * h };
  });
  const lift = b => (exploded ? (b.layer + 1) * EXP : 0);
  const topStacked = boxes.reduce((m, b) => Math.max(m, b.z + b.h), DECK);
  const topExploded = boxes.reduce((m, b) => Math.max(m, b.z + b.h + (b.layer + 1) * EXP), DECK);
  const Ht = Math.max(MAX_HEIGHT_MM, fitStacked ? topStacked : topExploded);
  const S = Math.min((0.84 * W) / (1.414 * PAL), (0.78 * H) / (0.707 * PAL + 0.866 * Ht));
  const px = v => Math.round(v * S * 100) / 100;
  const P = px(PAL);

  const deg = 45 + 90 * turn, ang = (deg * Math.PI) / 180, sa = Math.sin(ang), ca = Math.cos(ang);
  const seen = (nx, ny) => nx * sa + ny * ca > 0.01;
  const lit = (nx, ny) => nx * ca - ny * sa > 0;
  const fs = Math.round(Math.max(9, Math.min(18, 80 * S)));
  const covered = (b, nx, ny) => {
    const cx = b.x + b.w / 2 + nx * (b.w / 2 + GAP + 2), cy = b.y + b.d / 2 + ny * (b.d / 2 + GAP + 2);
    return boxes.some(o => o !== b && o.layer === b.layer && cx > o.x && cx < o.x + o.w && cy > o.y && cy < o.y + o.d);
  };
  const sideTf = (nx, ny, w, d, h) => {
    const tx = ny, ty = -nx;
    const ox = nx === 1 ? w : nx === -1 ? 0 : tx < 0 ? w : 0;
    const oy = ny === 1 ? d : ny === -1 ? 0 : ty < 0 ? d : 0;
    return { width: nx !== 0 ? d : w, tf: `matrix3d(${tx},${ty},0,0,0,0,-1,0,${nx},${ny},0,0,${ox},${oy},${h},1)` };
  };
  const topTf = (w, d, h) => {
    let X = [1, 0], best = -9;
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(c => {
      const score = c[0] * ca - c[1] * sa - 0.01 * (c[0] * sa + c[1] * ca);
      if (score > best) { best = score; X = c; }
    });
    const Y = [-X[1], X[0]];
    const along = v => (v[0] !== 0 ? w : d);
    const ox = X[0] < 0 || Y[0] < 0 ? w : 0, oy = X[1] < 0 || Y[1] < 0 ? d : 0;
    return { width: along(X), height: along(Y), tf: `matrix3d(${X[0]},${X[1]},0,0,${Y[0]},${Y[1]},0,0,0,0,1,0,${ox},${oy},${h},1)` };
  };
  const face = f => `<div class="p3d-f" style="width:${f.w}px;height:${f.h}px;transform:${f.tf};background:${f.bg};border-color:${f.bc};color:${f.ink};font-size:${fs}px">${f.text ? escapeHtml(f.text) : ""}</div>`;

  const order = boxes.slice().sort((a, b) => a.layer - b.layer || (a.x + a.y) - (b.x + b.y));
  const boxHtml = order.map(b => {
    const st = focus === b.efd ? "focus" : packedSet.has(b.efd) ? "packed" : b.efd === next ? "next" : "todo";
    const c = st === "packed" ? PACKED[comms] : PAINT[st], w = px(b.w), d = px(b.d), h = px(b.h);
    const solid = st === "packed";
    const faces = [];
    if (!solid) faces.push({ w, h: d, tf: "translateZ(0px)", bg: c.shade, bc: c.bc, ink: c.ink, text: "" });
    const open = SIDES.filter(([nx, ny]) => seen(nx, ny) && !covered(b, nx, ny))
      .sort((p, q) => (lit(q[0], q[1]) ? 1 : 0) - (lit(p[0], p[1]) ? 1 : 0));
    const labelSide = product === "gen4" && open.length ? open[0] : null;
    SIDES.forEach(([nx, ny]) => {
      if (solid && !seen(nx, ny)) return;
      const t = sideTf(nx, ny, w, d, h);
      const label = labelSide && labelSide[0] === nx && labelSide[1] === ny;
      faces.push({ w: t.width, h, tf: t.tf, bg: lit(nx, ny) ? c.lit : c.shade, bc: c.bc, ink: c.ink, text: label ? b.efd : "" });
    });
    const t = topTf(w, d, h);
    faces.push({ w: t.width, h: t.height, tf: t.tf, bg: c.top, bc: c.bc, ink: c.ink, text: product === "tap" ? b.efd : "" });
    return `<div class="p3d-box" style="left:${px(b.x)}px;top:${px(b.y)}px;width:${w}px;height:${d}px;transform:translateZ(${px(b.z + lift(b))}px)">${faces.map(face).join("")}</div>`;
  }).join("");

  const deckH = px(DECK), slat = P / 7;
  const deck = SIDES.filter(([nx, ny]) => seen(nx, ny)).map(([nx, ny]) => {
    const t = sideTf(nx, ny, P, P, deckH);
    return `<div class="p3d-deck" style="width:${t.width}px;height:${deckH}px;transform:${t.tf}"><span></span><span></span></div>`;
  }).join("") + `<div class="p3d-deck p3d-slats" style="width:${P}px;height:${P}px;transform:translateZ(${deckH}px);background-image:repeating-linear-gradient(90deg, transparent 0 ${(slat - 3).toFixed(2)}px, rgba(103, 232, 249, 0.55) ${(slat - 3).toFixed(2)}px ${slat.toFixed(2)}px)"></div>`;

  let envelope = "";
  if (!exploded && chrome) {
    const eh = px(MAX_HEIGHT_MM - DECK);
    envelope = SIDES.map(([nx, ny]) => {
      const t = sideTf(nx, ny, P, P, px(MAX_HEIGHT_MM));
      return `<div class="p3d-env" style="width:${t.width}px;height:${eh}px;transform:${t.tf}"></div>`;
    }).join("") + `<div class="p3d-env" style="width:${P}px;height:${P}px;transform:translateZ(${px(MAX_HEIGHT_MM)}px)"></div>`;
  }
  const axis = exploded
    ? `<div class="p3d-axis" style="height:${px(topExploded - DECK)}px;transform:matrix3d(1,0,0,0,0,0,-1,0,0,1,0,0,${P / 2},${P / 2},${px(topExploded)},1)"></div>`
    : "";

  const total = efds.length;
  const packedCount = efds.filter(e => packedSet.has(e)).length;
  const sceneTop = Math.round(H / 2 - P / 2 + (0.866 * px(exploded ? topExploded : Math.max(MAX_HEIGHT_MM, topStacked))) / 2 - (chrome ? 6 : 0));
  const label = `Pallet ${options.id || ""}, ${PRODUCT_LABEL[product]}, ${total} units, ${packedCount} packed`;
  const overlay = chrome ? `
    <span class="p3d-corner tl"></span><span class="p3d-corner tr"></span><span class="p3d-corner bl"></span><span class="p3d-corner br"></span>
    <div class="p3d-title"><b>${escapeHtml(options.id || "")}</b><span>${[PRODUCT_LABEL[product], COMMS_LABEL[comms]].filter(Boolean).join(" · ")} · ${total}</span></div>
    <div class="p3d-legend">
      <span class="p3d-key packed c-${comms}">Packed ${packedCount}</span>
      <span class="p3d-key next">Next ${escapeHtml(next || "–")}</span>
      <span class="p3d-key todo">To pack ${total - packedCount - (next ? 1 : 0)}</span>
    </div>
    <div class="p3d-height"><small>Height</small><b>${heightText(topStacked)} <small>/ 1.50 m</small></b></div>` : "";

  return `<div class="p3d" role="img" aria-label="${escapeHtml(label)}" style="width:${W}px;height:${H}px">
    <div class="p3d-scene" aria-hidden="true" style="left:${Math.round((W - P) / 2)}px;top:${sceneTop}px;width:${P}px;height:${P}px;transform:rotateX(60deg) rotateZ(${deg}deg)">
      <div class="p3d-grid" style="left:${-px(240)}px;top:${-px(240)}px;width:${px(PAL + 480)}px;height:${px(PAL + 480)}px;--step:${px(PAL / 7).toFixed(2)}px"></div>
      ${deck}${boxHtml}${envelope}${axis}
    </div>${overlay}
  </div>`;
}
