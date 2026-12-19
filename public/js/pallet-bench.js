// Production Planner — the Packing bench's pallet card.
//
// Shows the open packaging splits (pallet split documents uploaded on the
// Plan page). The next EFD number is up with a tick box: ticking it marks
// that box packed, and the layout and the 3D pallet fill in. A pallet left
// part-packed at the end of a day is a leftover pallet and shows "Top up"
// until it is full.
//
// startPalletCard(card, { actor }) → stop function
import {
  collection, doc, onSnapshot, updateDoc, serverTimestamp, deleteField, FieldPath
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, friendlyError } from "./session.js";
import {
  PRODUCT_LABEL, COMMS_LABEL, palletComms, pallet3dHtml, palletInfo, splitStatus, splitName, spotOf, spotText,
  layerCount, dayKey, dayLabel, stampNow
} from "./pallets.js";

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));
const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const TURN_LEFT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v6h6"/><path d="M5.5 15a8 8 0 1 0 1.9-8.3L4 10"/></svg>';
const TURN_RIGHT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4v6h-6"/><path d="M18.5 15a8 8 0 1 1-1.9-8.3L20 10"/></svg>';

export function startPalletCard(card, { actor = "Packing" } = {}) {
  const ui = { splitId: null, palletId: null, view: "stacked", turn: 0, focus: null, error: "", lastTick: 0 };
  let splits = [];
  let loaded = false;
  let shownDay = dayKey();

  // Splits still being packed, plus any finished today. Oldest first, so
  // leftover pallets from earlier splits come first.
  const visible = () => {
    const today = dayKey();
    return splits
      .filter(split => splitStatus(split) !== "done" || Object.values(split.palletsDone || {}).includes(today))
      .sort((a, b) => String(a.createdDay || "").localeCompare(String(b.createdDay || "")) || a.id.localeCompare(b.id));
  };

  function pick(list, today) {
    let split = list.find(s => s.id === ui.splitId);
    if (!split) {
      split = list.find(s => s.pallets.some(p => palletInfo(s, p, today).leftover)) || list[0];
      ui.splitId = split?.id || null;
      ui.palletId = null;
    }
    if (!split) return {};
    let pallet = split.pallets.find(p => p.id === ui.palletId);
    if (!pallet) {
      const infos = split.pallets.map(p => ({ p, info: palletInfo(split, p, today) }));
      pallet = (infos.find(x => x.info.leftover) || infos.find(x => x.info.state === "packing") ||
        infos.find(x => x.info.state !== "done") || infos[0]).p;
      ui.palletId = pallet.id;
    }
    return { split, pallet };
  }

  function viewSize() {
    const width = card.clientWidth - 34;
    if (window.matchMedia("(max-width: 860px)").matches) {
      const w = Math.max(280, width);
      return { w, h: Math.round(Math.min(560, w * 0.92)) };
    }
    const w = Math.round(Math.min(680, Math.max(380, width * 0.56)));
    return { w, h: Math.round(Math.min(680, Math.max(460, w * 1.0))) };
  }

  function layoutHtml(split, pallet, info) {
    const packed = split.packed || {};
    const tint = `c-${palletComms(split, pallet) || "other"}`;
    const chip = efd => {
      const state = packed[efd] ? "packed" : efd === info.next ? "next" : "todo";
      return `<button type="button" class="pk-chip ${state === "todo" ? "" : state} ${state === "packed" ? tint : ""}" data-pk-chip="${escapeHtml(efd)}" aria-pressed="${state === "packed"}">
        <span>${escapeHtml(efd)}</span>${state === "packed" ? TICK : state === "next" ? "<small>Next</small>" : ""}</button>`;
    };
    if (pallet.product === "gen4") {
      const layers = layerCount("gen4", pallet.efds.length);
      const rows = [];
      for (let layer = layers; layer >= 1; layer--) {
        const cells = [0, 1].map(side => pallet.efds[(layer - 1) * 2 + side]);
        rows.push(`<div class="pk-grid-row" style="grid-template-columns:36px repeat(2, minmax(0, 1fr))"><span>L${layer}</span>${cells.map(efd => efd ? chip(efd) : '<div class="pk-space">Space</div>').join("")}</div>`);
      }
      return `<div class="pk-grid"><div class="pk-grid-row heads" style="grid-template-columns:36px repeat(2, minmax(0, 1fr))"><span></span><span>Side 1</span><span>Side 2</span></div>${rows.join("")}</div>`;
    }
    const layers = layerCount("tap", pallet.efds.length);
    const blocks = [];
    for (let layer = layers; layer >= 1; layer--) {
      const at = {};
      pallet.efds.forEach((efd, i) => {
        const spot = spotOf("tap", i);
        if (spot.layer === layer) at[`${spot.row},${spot.col}`] = efd;
      });
      const rows = [1, 2, 3].map(row => `<div class="pk-grid-row" style="grid-template-columns:36px repeat(3, minmax(0, 1fr))"><span>R${row}</span>${[1, 2, 3]
        .map(col => at[`${row},${col}`] ? chip(at[`${row},${col}`]) : '<div class="pk-space">Space</div>').join("")}</div>`).join("");
      blocks.push(`${layers > 1 ? `<div class="pk-layer-name">Layer ${layer}</div>` : ""}${rows}`);
    }
    return `<div class="pk-grid"><div class="pk-grid-row heads" style="grid-template-columns:36px repeat(3, minmax(0, 1fr))"><span></span><span>C1</span><span>C2</span><span>C3</span></div>${blocks.join("")}</div>`;
  }

  function render() {
    shownDay = dayKey();
    const today = shownDay;
    const list = visible();
    card.classList.toggle("hidden", !loaded || (!list.length && !ui.error));
    if (!list.length) {
      card.innerHTML = ui.error ? `<p class="pk-error" role="alert">${escapeHtml(ui.error)}</p>` : "";
      return;
    }
    const { split, pallet } = pick(list, today);
    const info = palletInfo(split, pallet, today);
    const packed = split.packed || {};
    const comms = palletComms(split, pallet);
    const product = [PRODUCT_LABEL[pallet.product], COMMS_LABEL[comms]].filter(Boolean).join(" · ");

    const splitPicker = list.length > 1
      ? `<div class="pk-segs" role="tablist" aria-label="Splits">${list.map(s => `<button type="button" role="tab" aria-selected="${s.id === split.id}" data-pk-split="${escapeHtml(s.id)}"><b>${escapeHtml(splitName(s))}</b></button>`).join("")}</div>`
      : `<span class="pk-split-name">${escapeHtml(splitName(split))}</span>`;

    const tabs = split.pallets.map(p => {
      const pi = palletInfo(split, p, today);
      const count = pi.doneDay ? "Done" : `${pi.packed}/${pi.total}`;
      return `<button type="button" role="tab" aria-selected="${p.id === pallet.id}" data-pk-pallet="${escapeHtml(p.id)}">
        <b>${escapeHtml(p.id)}</b><span class="${pi.doneDay ? "done" : ""}">${count}</span>${pi.leftover ? '<span class="tag t-amber">Top up</span>' : ""}</button>`;
    }).join("");

    const size = viewSize();
    const picture = pallet3dHtml({
      id: pallet.id, product: pallet.product, comms, efds: pallet.efds, packed: pallet.efds.filter(e => packed[e]),
      focus: ui.focus, view: ui.view, turn: ui.turn, width: size.w, height: size.h
    });

    const then = info.todo.slice(1, 4);
    const nextRow = info.doneDay
      ? `<div class="pk-state"><i>${TICK}</i>Done · ${escapeHtml(dayLabel(info.doneDay))}</div>`
      : info.next
        ? `<button type="button" class="pk-next" role="checkbox" aria-checked="false" aria-label="${escapeHtml(info.next)} packed" data-pk-tick="${escapeHtml(info.next)}">
            <span class="pk-box-tick"></span>
            <span class="pk-next-text"><small>Next</small><b>${escapeHtml(info.next)}</b></span>
            <span class="pk-where">${escapeHtml(spotText(pallet.product, pallet.efds.indexOf(info.next), pallet.efds.length))}</span>
          </button>`
        : `<div class="pk-state"><i>${TICK}</i>All packed</div>`;

    const accessories = split.accessories || [];
    const accDone = split.accDone || {};
    const accCount = accessories.filter((_, i) => accDone[i]).length;

    card.innerHTML = `
      <div class="bench-card-head pk-head"><h2>Pallets</h2>${splitPicker}</div>
      <div class="pk-segs" role="tablist" aria-label="Pallets">${tabs}</div>
      <div class="pk-main">
        <div class="pk-view">
          ${picture}
          <div class="pk-tools">
            <div class="pk-views" role="group" aria-label="View">
              <button type="button" data-pk-view="stacked" aria-pressed="${ui.view === "stacked"}">Stacked</button>
              <button type="button" data-pk-view="layers" aria-pressed="${ui.view === "layers"}">Layers</button>
            </div>
            <button type="button" class="pk-turn" data-pk-turn="3" aria-label="Turn left">${TURN_LEFT}</button>
            <button type="button" class="pk-turn" data-pk-turn="1" aria-label="Turn right">${TURN_RIGHT}</button>
          </div>
        </div>
        <div class="pk-side">
          <section class="pk-box">
            <div class="pk-now-head">
              <div>
                <h3>${escapeHtml(pallet.id)} · ${product}</h3>
                ${info.leftover ? `<span class="tag t-amber">Leftover · ${escapeHtml(dayLabel(info.started, { weekday: true }))}</span>` : ""}
              </div>
              <div class="pk-figs">
                <div><b>${info.today}</b><span>Today</span></div>
                <div><b>${info.packed}<small>/${info.total}</small></b><span>Packed</span></div>
              </div>
            </div>
            <div class="pk-cells" aria-hidden="true">${pallet.efds.map(e => `<span class="${packed[e] ? `on c-${comms || "other"}` : e === info.next ? "next" : ""}"></span>`).join("")}</div>
            ${nextRow}
            <div class="pk-then">
              <span>${then.length && !info.doneDay ? `Then <b>${then.map(escapeHtml).join(" · ")}</b>` : ""}</span>
              ${info.lastToday && !info.doneDay ? `<button type="button" class="secondary" data-pk-undo="${escapeHtml(info.lastToday)}">Undo ${escapeHtml(info.lastToday)}</button>` : ""}
            </div>
          </section>
          <section class="pk-box">${layoutHtml(split, pallet, info)}</section>
          ${accessories.length ? `
          <section class="pk-box">
            <div class="pk-acc-head"><h3>Accessories</h3><span>${accCount}/${accessories.length}</span></div>
            <div class="pk-acc">${accessories.map((item, i) => `
              <button type="button" role="checkbox" aria-checked="${!!accDone[i]}" data-pk-acc="${i}">
                <i>${accDone[i] ? TICK : ""}</i><span>${escapeHtml(item.name)}</span>${item.qty ? `<b>×${item.qty}</b>` : ""}
              </button>`).join("")}
            </div>
          </section>` : ""}
          <div class="pk-done-row">
            ${info.doneDay
              ? `<span class="pk-done-label">Done</span><button type="button" class="secondary" data-pk-reopen>Reopen</button>`
              : `<button type="button" data-pk-done ${info.todo.length ? "disabled" : ""}>Pallet done</button>`}
          </div>
        </div>
      </div>
      <p class="pk-error" role="alert">${escapeHtml(ui.error)}</p>`;
  }

  async function write(split, ...fieldsAndValues) {
    ui.error = "";
    try {
      await updateDoc(doc(db, "packSplits", split.id), ...fieldsAndValues, "updatedAt", serverTimestamp(), "updatedBy", actor);
    } catch (error) {
      ui.error = friendlyError(error);
      render();
    }
  }

  const current = () => {
    const split = splits.find(s => s.id === ui.splitId);
    return { split, pallet: split?.pallets.find(p => p.id === ui.palletId) };
  };

  card.addEventListener("click", event => {
    const target = event.target.closest("button");
    if (!target || target.disabled) return;
    const { split, pallet } = current();
    const d = target.dataset;
    if (d.pkSplit) { ui.splitId = d.pkSplit; ui.palletId = null; ui.focus = null; return render(); }
    if (d.pkPallet) { ui.palletId = d.pkPallet; ui.focus = null; return render(); }
    if (d.pkView) { ui.view = d.pkView; return render(); }
    if (d.pkTurn) { ui.turn = (ui.turn + Number(d.pkTurn)) % 4; return render(); }
    if (!split || !pallet) return;
    if (d.pkTick) {
      // A quick second tap (a double tap) only counts once.
      if (Date.now() - ui.lastTick < 400) return;
      ui.lastTick = Date.now();
      return write(split, new FieldPath("packed", d.pkTick), stampNow());
    }
    if (d.pkUndo) return write(split, new FieldPath("packed", d.pkUndo), deleteField());
    if (d.pkChip) {
      const on = !!split.packed?.[d.pkChip];
      return write(split, new FieldPath("packed", d.pkChip), on ? deleteField() : stampNow());
    }
    if (d.pkAcc !== undefined) {
      const on = !!split.accDone?.[d.pkAcc];
      return write(split, new FieldPath("accDone", d.pkAcc), on ? deleteField() : dayKey());
    }
    if (d.pkDone !== undefined) return write(split, new FieldPath("palletsDone", pallet.id), dayKey());
    if (d.pkReopen !== undefined) return write(split, new FieldPath("palletsDone", pallet.id), deleteField());
  });

  // Pointing at a box in the layout lights it up in the 3D view. Only with a
  // mouse: on an iPad, changing the page on hover would swallow the tap.
  card.addEventListener("mouseover", event => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const chip = event.target.closest("[data-pk-chip]");
    const focus = chip ? chip.dataset.pkChip : null;
    if (focus === ui.focus) return;
    ui.focus = focus;
    render();
  });

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 150);
  });
  // A screen left on overnight moves to the new day (leftovers, Today).
  const dayTimer = setInterval(() => { if (dayKey() !== shownDay) render(); }, 60000);

  const stop = onSnapshot(collection(db, "packSplits"), snapshot => {
    splits = snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() }))
      .filter(split => Array.isArray(split.pallets) && split.pallets.length);
    loaded = true;
    render();
  }, error => {
    loaded = true;
    ui.error = friendlyError(error);
    render();
  });

  return () => { stop(); clearInterval(dayTimer); };
}
