// Production Planner — Plan page: Packaging splits (Work orders step).
//
// Upload the pallet split document (.xlsx or .csv), check what was read
// (Gen4 or Tap per pallet can be changed), then save it. Saved splits are
// kept as a record; leftover pallets (part-packed on an earlier day) show
// with how many they need to top up. The Packing bench packs from them.
//
// Starts once the management PIN is in (the "planner-unlocked" event).
import {
  collection, doc, onSnapshot, setDoc, deleteDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, friendlyError } from "./session.js";
import {
  PRODUCT_LABEL, COMMS_LABEL, palletComms, readSheetFile, readPalletSplit, splitChecks, palletInfo, splitStatus,
  leftoverPallets, splitName, pallet3dHtml, palletHeightMm, heightText, layerCount, perLayer,
  repeatedEfds, dayKey, dayLabel
} from "./pallets.js";

const ACTOR = "Management";
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));
const TICK = '<svg class="ps-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2L12 3zM12 10v5M12 18h.01"/></svg>';
const FILE = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="var(--ok)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';

const state = { splits: [], loaded: false, error: "", draft: null, readError: "", saving: false, selectedId: null };
let els = null;

const createdDay = split => split.createdDay || (split.createdAt?.toDate ? dayKey(split.createdAt.toDate()) : "");
const newestFirst = (a, b) => String(createdDay(b)).localeCompare(String(createdDay(a)))
  || (b.createdAt?.toMillis?.() ?? Date.now()) - (a.createdAt?.toMillis?.() ?? Date.now());

function stat(label, valueHtml, extraClass = "") {
  return `<div class="stat"><div class="label">${label}</div><div class="value ${extraClass}">${valueHtml}</div></div>`;
}
const naValue = text => text && !/^n\/?a$/i.test(text) ? escapeHtml(text) : escapeHtml(text || "–");
const naClass = text => text && !/^n\/?a$/i.test(text) ? "" : "na";

function tagFor(info) {
  if (info.state === "done") return '<span class="tag t-ok">Done</span>';
  if (info.state === "leftover") return `<span class="tag t-amber">Leftover · Top up ${info.topUp}</span>`;
  if (info.state === "packing") return `<span class="tag t-amber">Packing ${info.packed}/${info.total}</span>`;
  return '<span class="tag t-grey">Waiting</span>';
}

function statusTag(split) {
  const status = splitStatus(split);
  return status === "done" ? '<span class="tag t-ok">Done</span>'
    : status === "packing" ? '<span class="tag t-amber">Packing</span>'
      : '<span class="tag t-grey">Waiting</span>';
}

// The split itself: figures, checks, pallets in 3D, EFD numbers, accessories.
// A draft (just read from a file) can change customer and Gen4/Tap per pallet.
function splitHtml(split, { draft = false } = {}) {
  const today = dayKey();
  const packed = split.packed || {};
  const checks = splitChecks(split, state.splits);
  const pallets = split.pallets || [];
  const longest = Math.max(0, ...pallets.map(p => p.efds.length));
  const accDone = split.accDone || {};

  const head = draft
    ? `<div><h3>Pallet split</h3><span class="ps-file">${FILE}${escapeHtml(split.fileName || "")}</span></div>
       <div class="ps-actions"><button type="button" class="secondary" data-ps-cancel>Cancel</button>
       <button type="button" data-ps-save ${saveBlocked(split) ? "disabled" : ""}>${state.saving ? "Saving…" : "Save split"}</button></div>`
    : `<div><h3>Pallet split · ${escapeHtml(splitName(split))}</h3>${split.fileName ? `<span class="ps-file">${FILE}${escapeHtml(split.fileName)}<small>· ${escapeHtml(dayLabel(createdDay(split)))}</small></span>` : ""}</div>
       <div class="ps-actions"><button type="button" class="danger" data-ps-delete="${escapeHtml(split.id)}">Delete</button></div>`;

  const customer = draft
    ? stat("Customer", `<input type="text" maxlength="80" value="${escapeHtml(split.customer)}" data-ps-customer aria-label="Customer" />`)
    : stat("Customer", escapeHtml(split.customer));
  const total = (qty, note) => qty == null ? "–" : `${qty}${note ? ` <small>${escapeHtml(note)}</small>` : ""}`;

  const palletCards = pallets.map((pallet, index) => {
    const info = palletInfo(split, pallet, today);
    const count = pallet.efds.length;
    const layers = layerCount(pallet.product, count);
    const per = pallet.product === "tap" && count < perLayer("tap") ? `${count} of ${perLayer("tap")}` : perLayer(pallet.product);
    const comms = palletComms(split, pallet);
    const right = draft
      ? `<div class="ps-segs"><div class="ps-seg" role="group" aria-label="${escapeHtml(pallet.id)} product">${["gen4", "tap"].map(product =>
        `<button type="button" aria-pressed="${pallet.product === product}" data-ps-product="${product}" data-ps-index="${index}">${PRODUCT_LABEL[product]}</button>`).join("")}</div>
        <div class="ps-seg" role="group" aria-label="${escapeHtml(pallet.id)} comms">${["global", "verizon"].map(key =>
        `<button type="button" aria-pressed="${comms === key}" data-ps-comms="${key}" data-ps-index="${index}">${COMMS_LABEL[key]}</button>`).join("")}</div></div>`
      : tagFor(info);
    return `<article class="ps-pallet">
      <div class="ps-pallet-head"><div><b>${escapeHtml(pallet.id)}</b><span>${[PRODUCT_LABEL[pallet.product], COMMS_LABEL[comms]].filter(Boolean).join(" · ")} · ${count}</span></div>${right}</div>
      <div class="ps-thumb">${pallet3dHtml({ id: pallet.id, product: pallet.product, comms, efds: pallet.efds, packed: pallet.efds.filter(e => packed[e]), width: 340, height: 250, chrome: false, fit: "stacked" })}</div>
      <div class="ps-facts"><span><b>${layers}</b> ${layers === 1 ? "layer" : "layers"}</span><span><b>${per}</b> per layer</span><span><b>${heightText(palletHeightMm(pallet.product, count))}</b> high</span><span><b>${escapeHtml(pallet.efds[0])}–${escapeHtml(pallet.efds[count - 1])}</b></span></div>
    </article>`;
  }).join("");

  const efdRows = Array.from({ length: longest }, (_, row) => `<tr>${pallets.map(pallet => {
    const efd = pallet.efds[row];
    if (!efd) return "<td></td>";
    return packed[efd] ? `<td class="pk">${escapeHtml(efd)}${TICK}</td>` : `<td>${escapeHtml(efd)}</td>`;
  }).join("")}</tr>`).join("");

  const accessories = (split.accessories || []).map((item, i) => `<div><span>${escapeHtml(item.name)}</span><span>${accDone[i] ? TICK : ""} <b>${item.qty ? `× ${item.qty}` : ""}</b></span></div>`).join("");

  return `<div class="ps-detail">
    <div class="ps-detail-head">${head}</div>
    <div class="figures ps-figs">
      ${customer}
      ${stat("Gen4", total(split.gen4Qty, split.gen4Note))}
      ${stat("Tap", total(split.tapQty, split.tapNote))}
      ${stat("Pallets", `${pallets.length}${split.maxPallets ? ` <small>max ${split.maxPallets}</small>` : ""}`)}
      ${stat("PO", naValue(split.po), naClass(split.po))}
      ${stat("CO", naValue(split.co), naClass(split.co))}
    </div>
    <div class="ps-checks">${checks.map(check => `<span class="ps-check ${check.ok ? "" : check.warn ? "warn" : "bad"}">${check.ok ? TICK : ALERT}${escapeHtml(check.text)}</span>`).join("")}</div>
    <div class="ps-pallets">${palletCards}</div>
    <div class="ps-lower">
      <div class="ps-efd-wrap"><h3>EFD numbers</h3><div><table class="ps-table ps-efds">
        <thead><tr>${pallets.map(p => `<th scope="col">${escapeHtml(p.id)} · ${PRODUCT_LABEL[p.product]}</th>`).join("")}</tr></thead>
        <tbody>${efdRows}</tbody></table></div></div>
      ${accessories ? `<div class="ps-acc-wrap"><h3>Accessories</h3><div class="ps-acc">${accessories}</div></div>` : ""}
    </div>
  </div>`;
}

function saveBlocked(split) {
  return state.saving || !String(split.customer || "").trim() || !split.pallets?.length || repeatedEfds(split).length > 0;
}

function renderDraft() {
  els.error.textContent = state.readError;
  els.draft.classList.toggle("hidden", !state.draft);
  els.draft.innerHTML = state.draft ? splitHtml(state.draft, { draft: true }) : "";
}

function renderRecords() {
  if (state.error) {
    els.records.innerHTML = `<span class="empty">${escapeHtml(state.error)}</span>`;
    return;
  }
  if (!state.loaded) {
    els.records.innerHTML = '<span class="empty">Loading…</span>';
    return;
  }
  const splits = state.splits;
  if (!splits.length) {
    els.records.innerHTML = '<span class="empty">No packaging splits</span>';
    return;
  }
  if (!splits.some(s => s.id === state.selectedId)) {
    state.selectedId = (splits.find(s => splitStatus(s) !== "done") || splits[0]).id;
  }
  const today = dayKey();
  const rows = splits.map(split => {
    const pallets = split.pallets || [];
    const count = product => pallets.filter(p => p.product === product).reduce((n, p) => n + p.efds.length, 0);
    const all = pallets.reduce((n, p) => n + p.efds.length, 0);
    const packedCount = pallets.reduce((n, p) => n + p.efds.filter(e => split.packed?.[e]).length, 0);
    return `<tr data-ps-select="${escapeHtml(split.id)}" aria-selected="${split.id === state.selectedId}">
      <td><b>${escapeHtml(dayLabel(createdDay(split)))}</b></td><td>${escapeHtml(split.customer)}</td>
      <td>${count("gen4") || "–"}</td><td>${count("tap") || "–"}</td><td>${pallets.length}</td>
      <td>${packedCount}/${all}</td><td>${statusTag(split)}</td></tr>`;
  }).join("");
  const leftovers = leftoverPallets(splits, today);
  const leftoverCards = leftovers.map(({ split, pallet, info }) => `
    <div class="ps-leftover">
      <div class="ps-leftover-head"><div><b>${escapeHtml(pallet.id)}</b><span>${PRODUCT_LABEL[pallet.product]} · ${escapeHtml(splitName(split))}</span></div><span class="tag t-amber">Top up ${info.topUp}</span></div>
      <div class="ps-bar amber" aria-hidden="true">${pallet.efds.map(e => `<span class="${split.packed?.[e] ? "on" : ""}"></span>`).join("")}</div>
      <div class="ps-leftover-foot"><span>Since ${escapeHtml(dayLabel(info.started, { weekday: true }))}</span><span><b>${info.packed}/${info.total}</b> packed</span></div>
    </div>`).join("");
  const selected = splits.find(s => s.id === state.selectedId);
  els.records.innerHTML = `
    <div class="ps-records">
      <div class="ps-table-wrap"><table class="ps-table">
        <thead><tr><th scope="col">Uploaded</th><th scope="col">Customer</th><th scope="col">Gen4</th><th scope="col">Tap</th><th scope="col">Pallets</th><th scope="col">Packed</th><th scope="col">Status</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      ${leftovers.length ? `<div class="ps-side"><div class="ps-sub"><h3>Leftover pallets</h3><span>${leftovers.length}</span></div>${leftoverCards}</div>` : ""}
    </div>
    ${selected ? splitHtml(selected) : ""}`;
}

async function onFile() {
  const file = els.file.files[0];
  els.file.value = "";
  if (!file) return;
  state.readError = "";
  try {
    const read = readPalletSplit(await readSheetFile(file));
    if (read.problems.length) {
      state.draft = null;
      state.readError = `${file.name} · ${read.problems[0]}`;
    } else {
      state.draft = { ...read, fileName: file.name.slice(0, 200) };
    }
  } catch (error) {
    state.draft = null;
    state.readError = `${file.name} · ${error?.message || "This file can't be read."}`;
  }
  renderDraft();
}

async function saveDraft() {
  const draft = state.draft;
  if (!draft || saveBlocked(draft)) return;
  state.saving = true;
  renderDraft();
  try {
    const ref = doc(collection(db, "packSplits"));
    await setDoc(ref, {
      customer: String(draft.customer).trim().slice(0, 80),
      fileName: draft.fileName || "",
      po: draft.po || "", co: draft.co || "",
      gen4Qty: draft.gen4Qty ?? null, gen4Note: draft.gen4Note || "",
      tapQty: draft.tapQty ?? null, tapNote: draft.tapNote || "",
      maxPallets: draft.maxPallets ?? null,
      accessories: draft.accessories || [],
      pallets: draft.pallets.map(p => {
        const comms = palletComms(draft, p);
        return { id: p.id, product: p.product, efds: p.efds, ...(comms ? { comms } : {}) };
      }),
      packed: {}, palletsDone: {}, accDone: {},
      createdDay: dayKey(),
      createdAt: serverTimestamp(), createdBy: ACTOR,
      updatedAt: serverTimestamp(), updatedBy: ACTOR
    });
    state.draft = null;
    state.selectedId = ref.id;
  } catch (error) {
    state.readError = friendlyError(error);
  } finally {
    state.saving = false;
    renderDraft();
    renderRecords();
  }
}

async function removeSplit(id) {
  const split = state.splits.find(s => s.id === id);
  if (!split || !window.confirm(`Delete ${splitName(split)}?`)) return;
  try {
    await deleteDoc(doc(db, "packSplits", id));
  } catch (error) {
    state.readError = friendlyError(error);
    renderDraft();
  }
}

function start() {
  if (els) return;
  const card = document.getElementById("palletSplitsCard");
  if (!card) return;
  els = {
    file: document.getElementById("palletSplitFile"),
    error: document.getElementById("palletSplitError"),
    draft: document.getElementById("palletSplitDraft"),
    records: document.getElementById("palletSplitRecords")
  };
  document.getElementById("palletSplitUpload").addEventListener("click", () => els.file.click());
  els.file.addEventListener("change", onFile);
  els.draft.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.dataset.psCancel !== undefined) { state.draft = null; state.readError = ""; return renderDraft(); }
    if (button.dataset.psSave !== undefined) return saveDraft();
    if (button.dataset.psProduct) {
      state.draft.pallets[Number(button.dataset.psIndex)].product = button.dataset.psProduct;
      renderDraft();
    }
    if (button.dataset.psComms) {
      state.draft.pallets[Number(button.dataset.psIndex)].comms = button.dataset.psComms;
      renderDraft();
    }
  });
  els.draft.addEventListener("input", event => {
    if (event.target.matches("[data-ps-customer]") && state.draft) {
      state.draft.customer = event.target.value;
      const save = els.draft.querySelector("[data-ps-save]");
      if (save) save.disabled = saveBlocked(state.draft);
    }
  });
  els.records.addEventListener("click", event => {
    const remove = event.target.closest("[data-ps-delete]");
    if (remove) return removeSplit(remove.dataset.psDelete);
    const row = event.target.closest("[data-ps-select]");
    if (row) {
      state.selectedId = row.dataset.psSelect;
      renderRecords();
    }
  });
  onSnapshot(collection(db, "packSplits"), snapshot => {
    state.splits = snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() }))
      .filter(split => Array.isArray(split.pallets))
      .sort(newestFirst);
    state.loaded = true;
    state.error = "";
    renderRecords();
  }, error => {
    state.error = friendlyError(error);
    renderRecords();
  });
  renderRecords();
}

if (window.plannerUnlocked) start();
else window.addEventListener("planner-unlocked", start, { once: true });
