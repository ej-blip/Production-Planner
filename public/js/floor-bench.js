// Production Planner — the Hardware Check floor card (bench screen).
//
// A live 3D floor plan of the Hardware Check benches: rows of benches front
// to back, aisles between, and the pallets the units will be packed on.
//
// With an open packaging split (uploaded on the Plan page), each EFD number
// is a unit on a bench, in order from the right-hand row, and its pallet
// stands nearby with its EFD numbers on it. Tap a unit when it is packed: it
// leaves the bench and shows packed on its pallet. Tap it on the pallet to
// take it off again. Ticks go in the split's packed list, the same one the
// Packing bench uses, so several teams can tick on one screen or many.
// With no open split, the units are the job cards at Hardware Check.
//
// Drag a unit to another space (or onto another unit to swap, or to
// Waiting to put it aside). Each bench can have a name on it. Layout holds
// the bench and unit sizes.
//
// Saved in floorPlans/{area}: sizes, spots { unitId: "b4s2" | "wait" },
// people { benchNumber: staffKey } for peopleDay. Packed EFD numbers:
// packSplits/{id}.packed { efd: "YYYY-MM-DDThh:mm:ss" }.
//
// startFloorCard(card, { actor, area, stage, title }) → stop function
import {
  collection, doc, getDocs, onSnapshot, query, where, setDoc, updateDoc, serverTimestamp, deleteField, FieldPath
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, friendlyError } from "./session.js";
import {
  floorSettings, settingsToStore, unitTokens, splitTokens, unitName, placeUnits, moveUnit, floorChecks, benchFit,
  floor3dHtml, benchCount, spaceCount, PRODUCT_NAME, COMMS_NAME, SETTING_LIMITS, SIZE_LIMITS, TURN
} from "./floor3d.js";
import { dayKey, stampNow, palletComms, splitStatus, splitName, allEfds } from "./pallets.js";

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));
const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2L12 3zM12 10v5M12 18h.01"/></svg>';
const TURN_LEFT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v6h6"/><path d="M5.5 15a8 8 0 1 0 1.9-8.3L4 10"/></svg>';
const TURN_RIGHT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4v6h-6"/><path d="M18.5 15a8 8 0 1 1-1.9-8.3L20 10"/></svg>';

const LAYOUT_FIELDS = [
  ["rows", "Rows"], ["perRow", "Benches per row"], ["benchLength", "Bench length (mm)"], ["benchDepth", "Bench depth (mm)"],
  ["perBench", "Units per bench"], ["minGap", "Space between (mm)"], ["benchGap", "Gap between benches (mm)"], ["aisle", "Aisle (mm)"]
];
const SIZE_FIELDS = [["gen4", "l", "Gen4 length (mm)"], ["gen4", "w", "Gen4 width (mm)"], ["tap", "l", "Tap length (mm)"], ["tap", "w", "Tap width (mm)"]];

export function startFloorCard(card, { actor = "Hardware Check", area = "hardware", stage = "hardware", title = "Hardware Check" } = {}) {
  const ref = doc(db, "floorPlans", area);
  const ui = {
    view: "3d", angle: TURN.start, focus: null, splitId: null, layoutOpen: false, error: "",
    drag: null, dirty: false, slots: [], reach: 40, lastTap: { efd: null, at: 0 }, lastUndo: 0
  };
  let data = null, exists = false, loaded = false;
  let jobs = [], splits = [], staff = new Map(), planPeople = [];
  let day = dayKey();
  let stopAssignments = () => {};

  const settings = () => floorSettings(data);
  const names = () => (data?.peopleDay === day ? data.people || {} : {});
  const personName = key => {
    const person = staff.get(key);
    return person ? (person.firstName || person.name || key) : key;
  };

  // ---- Which units ------------------------------------------------------
  // Splits still being packed, plus any finished today; oldest first (as on
  // the Packing bench).
  function openSplits() {
    const today = dayKey();
    return splits
      .filter(split => splitStatus(split) !== "done" || Object.values(split.palletsDone || {}).includes(today))
      .sort((a, b) => String(a.createdDay || "").localeCompare(String(b.createdDay || "")) || a.id.localeCompare(b.id));
  }
  function currentSplit() {
    const list = openSplits();
    return list.find(s => s.id === ui.splitId) || list[0] || null;
  }
  const splitPallets = split => split.pallets.map(p => ({ id: p.id, product: p.product, comms: palletComms(split, p), efds: p.efds || [] }));
  const tokens = (split = currentSplit()) => (split ? splitTokens(splitPallets(split), split.packed || {}) : unitTokens(jobs));
  const placementFor = (split = currentSplit()) => placeUnits(tokens(split), data?.spots, settings());

  // Each pallet with its packed EFD numbers in the order they were packed.
  function picturePallets(split) {
    const packed = split.packed || {};
    return splitPallets(split).map(p => ({
      ...p,
      packed: p.efds.filter(e => packed[e])
        .sort((a, b) => String(packed[a]).localeCompare(String(packed[b])) || p.efds.indexOf(a) - p.efds.indexOf(b))
    }));
  }

  // The last EFD number packed today, for Undo.
  function lastPacked(split) {
    const today = dayKey();
    const mine = new Set(allEfds(split));
    return Object.entries(split.packed || {})
      .filter(([efd, at]) => mine.has(efd) && String(at).slice(0, 10) === today)
      .sort((a, b) => String(b[1]).localeCompare(String(a[1])))[0]?.[0] || null;
  }

  function productsText(pallets) {
    const counts = new Map();
    pallets.forEach(p => {
      const key = [PRODUCT_NAME[p.product === "tap" ? "tap" : "gen4"], COMMS_NAME[p.comms]].filter(Boolean).join(" · ");
      counts.set(key, (counts.get(key) || 0) + p.efds.length);
    });
    return [...counts].map(([key, n]) => `${n} ${key}`).join(", ");
  }

  // ---- Drawing ----------------------------------------------------------
  function viewSize() {
    const width = Math.max(320, card.clientWidth - 34);
    const narrow = window.matchMedia("(max-width: 860px)").matches;
    return { w: Math.round(width), h: Math.round(Math.min(900, Math.max(narrow ? 460 : 520, width * 0.64 + 90))) };
  }

  function staffOptions(current) {
    const people = [...staff.entries()]
      .filter(([, p]) => p.active !== false)
      .map(([key, p]) => ({ key, name: p.firstName || p.name || key }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const onBench = people.filter(p => planPeople.includes(p.key));
    const rest = people.filter(p => !planPeople.includes(p.key));
    const option = p => `<option value="${escapeHtml(p.key)}"${p.key === current ? " selected" : ""}>${escapeHtml(p.name)}</option>`;
    return `<option value="">–</option>`
      + (onBench.length ? `<optgroup label="${escapeHtml(title)}">${onBench.map(option).join("")}</optgroup><optgroup label="Everyone">${rest.map(option).join("")}</optgroup>` : rest.map(option).join(""));
  }

  function layoutHtml(s) {
    const field = (key, label, value, [min, max]) => `<label><span>${label}</span><input type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${value}" data-fl-field="${key}" /></label>`;
    const fits = ["gen4", "tap"].map(p => `${PRODUCT_NAME[p]} ${benchFit(s, p).max}`).join(" · ");
    return `<form class="fl-layout" data-fl-layout>
      <div class="fl-layout-head"><h3>Layout</h3><span class="fl-most" data-fl-most>Most per bench · ${fits}</span></div>
      <div class="fl-fields">
        ${LAYOUT_FIELDS.map(([key, label]) => field(key, label, s[key], SETTING_LIMITS[key])).join("")}
        ${SIZE_FIELDS.map(([product, dim, label]) => field(`${product}.${dim}`, label, s.sizes[product][dim], SIZE_LIMITS[dim])).join("")}
      </div>
      <div class="fl-layout-actions"><button type="button" class="secondary" data-fl-cancel>Cancel</button><button type="submit">Save</button></div>
    </form>`;
  }

  function readLayout(form) {
    const s = settings();
    const next = { ...settingsToStore(s) };
    next.sizes = JSON.parse(JSON.stringify(next.sizes));
    form.querySelectorAll("[data-fl-field]").forEach(input => {
      const [key, dim] = input.dataset.flField.split(".");
      if (dim) next.sizes[key][dim] = Number(input.value);
      else next[key] = Number(input.value);
    });
    return settingsToStore(next);
  }

  // Live updates wait while a name list or a layout box is in use, so a
  // snapshot doesn't close the picker or wipe what's being typed.
  function busy() {
    const active = document.activeElement;
    return !!ui.drag || (active && card.contains(active) && /^(SELECT|INPUT)$/.test(active.tagName));
  }

  function render(force = false) {
    if (ui.drag || (!force && busy())) { ui.dirty = true; return; }
    ui.dirty = false;
    const typed = {};
    card.querySelectorAll("[data-fl-field]").forEach(input => { typed[input.dataset.flField] = input.value; });
    card.classList.toggle("hidden", !loaded);
    if (!loaded) return;
    const s = settings();
    const list = openSplits();
    const split = currentSplit();
    ui.splitId = split?.id || null;
    const units = tokens(split);
    const placement = placeUnits(units, data?.spots, s);
    const pallets = split ? picturePallets(split) : [];
    if (ui.focus && !pallets.some(p => p.id === ui.focus)) ui.focus = null;
    const total = split ? new Set(allEfds(split)).size : units.length;
    const packedCount = pallets.reduce((n, p) => n + p.packed.length, 0);
    const size = viewSize();
    const people = names();
    const subtitle = split
      ? [productsText(pallets), `${benchCount(s)} benches`, `${pallets.length} pallets`].filter(Boolean).join(" · ")
      : `${benchCount(s)} benches · ${(s.benchLength / 1000).toFixed(1)} × ${(s.benchDepth / 1000).toFixed(1)} m`;
    const picture = floor3dHtml({
      settings: s, tokens: units, placement, pallets, view: ui.view, angle: ui.angle, focus: ui.focus,
      width: size.w, height: size.h, title, subtitle
    });
    ui.slots = picture.slots;
    ui.reach = picture.reach;

    const tags = picture.tags.map(tag => {
      const key = people[tag.bench] || "";
      return `<label class="fl-tag${key ? " named" : ""}" style="left:${tag.x}px;top:${tag.y}px">
        <b>B${tag.bench}</b>${key ? `<span>${escapeHtml(personName(key))}</span>` : ""}
        <select data-fl-bench="${tag.bench}" aria-label="Bench ${tag.bench}">${staffOptions(key)}</select>
      </label>`;
    }).join("");

    const count = comms => units.filter(t => (t.comms || "other") === comms).length;
    const empty = spaceCount(s) - placement.at.size;
    const legend = [
      ["global", COMMS_NAME.global, count("global")], ["verizon", COMMS_NAME.verizon, count("verizon")], ["other", "Other", count("other")]
    ].filter(([key, , n]) => n || key !== "other")
      .map(([key, label, n]) => `<span class="fl-key c-${key}"><i></i>${label} <b>${n}</b></span>`).join("")
      + (split ? `<span class="fl-key c-pack"><i></i>To pack <b>${total - packedCount}</b></span>` : "")
      + `<span class="fl-key c-empty"><i></i>Empty <b>${empty}</b></span>`
      + (picture.tags.length && s.rows > 1 ? '<span class="fl-key c-aisle"><i></i>Aisle</span>' : "");

    const checks = floorChecks(s, units).map(check => `<span class="ps-check ${check.ok ? "" : check.warn ? "warn" : "bad"}">${check.ok ? TICK : ALERT}${escapeHtml(check.text)}</span>`).join("");
    const waiting = placement.waiting.map(token => `<button type="button" class="fl-chip c-${token.comms || "other"}" data-unit="${escapeHtml(token.id)}" data-spot="wait">${escapeHtml(token.efd || PRODUCT_NAME[token.product])}<small>${escapeHtml(token.pallet || COMMS_NAME[token.comms] || "")}</small></button>`).join("");
    const canFill = planPeople.length > 0;
    const undo = split && lastPacked(split);

    const splitPicker = list.length > 1
      ? `<div class="pk-segs fl-splits" role="tablist" aria-label="Splits">${list.map(sp => `<button type="button" role="tab" aria-selected="${sp.id === split?.id}" data-fl-split="${escapeHtml(sp.id)}"><b>${escapeHtml(splitName(sp))}</b></button>`).join("")}</div>`
      : split ? `<span class="pk-split-name">${escapeHtml(splitName(split))}</span>` : "";

    const focused = ui.focus && pallets.find(p => p.id === ui.focus);
    const focusList = focused ? `
      <div class="fl-plist">
        <div class="fl-plist-head"><h3>${escapeHtml(focused.id)}</h3><span>${focused.packed.length}/${focused.efds.length}</span></div>
        <div class="fl-plist-chips">${focused.efds.map(efd => {
          const on = focused.packed.includes(efd);
          return `<button type="button" class="pk-chip${on ? ` packed c-${focused.comms || "other"}` : ""}" data-fl-efd="${escapeHtml(efd)}" aria-pressed="${on}"><span>${escapeHtml(efd)}</span>${on ? TICK : ""}</button>`;
        }).join("")}</div>
      </div>` : "";

    const figures = split
      ? `<span><b>${packedCount}<small>/${total}</small></b> Packed</span><span><b>${placement.at.size}</b> On benches</span>
         <span><b>${benchCount(s)}</b> Benches</span><span><b>${spaceCount(s)}</b> Spaces</span>`
      : `<span><b>${units.length}</b> Units</span><span><b>${benchCount(s)}</b> Benches</span>
         <span><b>${s.perBench}</b> Per bench</span><span><b>${spaceCount(s)}</b> Spaces</span>`;

    card.innerHTML = `
      <div class="bench-card-head fl-head"><h2>Floor</h2>${splitPicker}<div class="fl-figs">${figures}</div></div>
      <div class="fl-view" data-fl-view>
        ${picture.html}
        <div class="fl-tags">${tags}</div>
        <div class="pk-tools fl-tools">
          ${undo ? `<button type="button" class="fl-undo" data-fl-undo="${escapeHtml(undo)}">Undo ${escapeHtml(undo)}</button>` : ""}
          <div class="pk-views" role="group" aria-label="View">
            <button type="button" data-fl-mode="3d" aria-pressed="${ui.view === "3d"}">3D</button>
            <button type="button" data-fl-mode="top" aria-pressed="${ui.view === "top"}">Top</button>
          </div>
          <button type="button" class="pk-turn" data-fl-turn="-1" aria-label="Turn left" ${ui.view === "top" || ui.angle <= TURN.min ? "disabled" : ""}>${TURN_LEFT}</button>
          <button type="button" class="pk-turn" data-fl-turn="1" aria-label="Turn right" ${ui.view === "top" || ui.angle >= TURN.max ? "disabled" : ""}>${TURN_RIGHT}</button>
        </div>
      </div>
      ${focusList}
      <div class="fl-lower">
        <div class="fl-info">
          <div class="ps-checks">${checks}</div>
          <div class="fl-legend">${legend}</div>
        </div>
        <div class="fl-wait${placement.waiting.length ? "" : " empty"}" data-fl-wait>
          <div class="fl-wait-head"><h3>Waiting</h3><span>${placement.waiting.length}</span></div>
          <div class="fl-chips">${waiting}</div>
        </div>
        <div class="fl-actions">
          <button type="button" class="secondary" data-fl-open-layout aria-expanded="${ui.layoutOpen}">Layout</button>
          ${canFill ? '<button type="button" class="secondary" data-fl-fill>Fill names from plan</button>' : ""}
          <button type="button" class="secondary" data-fl-reset>Reset spaces</button>
        </div>
      </div>
      ${ui.layoutOpen ? layoutHtml(s) : ""}
      ${ui.error ? `<p class="pk-error" role="alert">${escapeHtml(ui.error)}</p>` : ""}`;
    card.querySelectorAll("[data-fl-field]").forEach(input => {
      if (typed[input.dataset.flField] !== undefined) input.value = typed[input.dataset.flField];
    });
  }

  // ---- Saving ---------------------------------------------------------
  async function save(fields) {
    ui.error = "";
    const stamp = { updatedAt: serverTimestamp(), updatedBy: actor };
    try {
      if (exists) await updateDoc(ref, { ...fields, ...stamp });
      else {
        await setDoc(ref, {
          area, ...settingsToStore(settings()), people: {}, peopleDay: day, spots: {},
          ...fields, createdAt: serverTimestamp(), ...stamp
        });
      }
    } catch (error) {
      ui.error = friendlyError(error);
      render();
    }
  }

  // Shown straight away; the snapshot confirms it.
  function saveSpots(spots) {
    data = { ...(data || {}), spots };
    render(true);
    return save({ spots });
  }

  function setName(bench, key) {
    const people = { ...names() };
    if (key) people[bench] = key; else delete people[bench];
    data = { ...(data || {}), people, peopleDay: day };
    render(true);
    return save({ people, peopleDay: day });
  }

  // Packed or not, in the split (the Packing bench sees it too). A quick
  // second tap on the same number (a double tap) only counts once.
  async function togglePacked(efd, { off = null } = {}) {
    const split = currentSplit();
    if (!split || !efd || !allEfds(split).includes(efd)) return;
    const now = Date.now();
    if (ui.lastTap.efd === efd && now - ui.lastTap.at < 600) return;
    ui.lastTap = { efd, at: now };
    const on = off ?? !!split.packed?.[efd];
    ui.error = "";
    try {
      await updateDoc(doc(db, "packSplits", split.id),
        new FieldPath("packed", efd), on ? deleteField() : stampNow(),
        "updatedAt", serverTimestamp(), "updatedBy", actor);
    } catch (error) {
      ui.error = friendlyError(error);
      render();
    }
  }

  // ---- Dragging units (a tap without moving packs it) -------------------
  function targetAt(x, y) {
    const hit = document.elementFromPoint(x, y);
    if (hit && card.contains(hit) && hit.closest("[data-fl-wait]")) return { spot: "wait", el: hit.closest("[data-fl-wait]") };
    const picture = card.querySelector(".f3d");
    if (!picture) return null;
    const box = picture.getBoundingClientRect();
    const lx = x - box.left, ly = y - box.top;
    if (lx < 0 || ly < 0 || lx > box.width || ly > box.height) return null;
    let best = null, bestGap = Infinity;
    ui.slots.forEach(slot => {
      const gap = Math.hypot(slot.x - lx, slot.y - ly);
      if (gap < bestGap) { bestGap = gap; best = slot; }
    });
    if (!best || bestGap > ui.reach) return null;
    return { spot: best.id, el: card.querySelector(`[data-slot="${best.id}"]`) };
  }

  function highlight(target) {
    card.querySelectorAll(".over").forEach(el => el.classList.remove("over"));
    target?.el?.classList.add("over");
  }

  function endDrag(drop) {
    const drag = ui.drag;
    ui.drag = null;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    drag?.ghost?.remove();
    highlight(null);
    card.classList.remove("fl-dragging");
    card.querySelector(".fl-lift")?.classList.remove("fl-lift");
    if (drop && drag && !drag.moved) {
      const token = tokens().find(t => t.id === drag.id);
      if (token?.efd) { if (ui.dirty) render(true); return togglePacked(token.efd); }
    }
    if (drop && drag?.moved) {
      const target = targetAt(drop.x, drop.y);
      const spots = target && moveUnit(placementFor(), drag.id, target.spot);
      if (spots) return saveSpots(spots);
    }
    if (ui.dirty) render(true);
  }

  function onMove(event) {
    const drag = ui.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    if (!drag.moved) {
      drag.moved = true;
      const token = tokens().find(t => t.id === drag.id);
      drag.ghost = document.createElement("div");
      drag.ghost.className = `fl-ghost c-${token?.comms || "other"}`;
      drag.ghost.textContent = token ? (token.efd || unitName(token)) : "";
      document.body.appendChild(drag.ghost);
      drag.source?.classList.add("fl-lift");
      card.classList.add("fl-dragging");
    }
    event.preventDefault();
    drag.ghost.style.transform = `translate(${event.clientX + 12}px, ${event.clientY - 34}px)`;
    highlight(targetAt(event.clientX, event.clientY));
  }
  const onUp = event => { if (ui.drag && event.pointerId === ui.drag.pointerId) endDrag({ x: event.clientX, y: event.clientY }); };
  const onCancel = () => endDrag(null);

  card.addEventListener("pointerdown", event => {
    if (event.button > 0 || ui.drag) return;
    const unit = event.target.closest("[data-unit]");
    if (!unit) return;
    event.preventDefault();
    ui.drag = { id: unit.dataset.unit, pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false, source: unit };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  });

  // ---- Buttons, names, layout ------------------------------------------
  card.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const d = button.dataset;
    if (d.unit) {
      // Taps are handled on pointer up; this is Enter or Space on a unit.
      if (event.detail === 0) {
        const token = tokens().find(t => t.id === d.unit);
        if (token?.efd) togglePacked(token.efd);
      }
      return;
    }
    if (d.flEfd) return togglePacked(d.flEfd);
    if (d.flUndo) {
      // A double tap on Undo only takes one off.
      if (Date.now() - ui.lastUndo < 600) return;
      ui.lastUndo = Date.now();
      return togglePacked(d.flUndo, { off: true });
    }
    if (d.flPallet) { ui.focus = ui.focus === d.flPallet ? null : d.flPallet; return render(true); }
    if (d.flSplit) { ui.splitId = d.flSplit; ui.focus = null; return render(true); }
    if (d.flMode) { ui.view = d.flMode; return render(true); }
    if (d.flTurn) {
      ui.angle = Math.max(TURN.min, Math.min(TURN.max, ui.angle + Number(d.flTurn) * TURN.step));
      return render(true);
    }
    if (d.flOpenLayout !== undefined) { ui.layoutOpen = !ui.layoutOpen; return render(true); }
    if (d.flCancel !== undefined) { ui.layoutOpen = false; return render(true); }
    if (d.flReset !== undefined) return saveSpots({});
    if (d.flFill !== undefined) {
      const people = {};
      planPeople.slice(0, benchCount(settings())).forEach((key, i) => { people[i + 1] = key; });
      data = { ...(data || {}), people, peopleDay: day };
      render(true);
      return save({ people, peopleDay: day });
    }
  });

  card.addEventListener("focusout", () => {
    setTimeout(() => { if (ui.dirty && !busy()) render(); }, 0);
  });

  card.addEventListener("change", event => {
    const select = event.target.closest("[data-fl-bench]");
    if (select) setName(Number(select.dataset.flBench), select.value);
  });

  card.addEventListener("input", event => {
    const form = event.target.closest("[data-fl-layout]");
    const most = form?.querySelector("[data-fl-most]");
    if (most) {
      const next = readLayout(form);
      most.textContent = `Most per bench · ${["gen4", "tap"].map(p => `${PRODUCT_NAME[p]} ${benchFit(next, p).max}`).join(" · ")}`;
    }
  });

  card.addEventListener("submit", event => {
    const form = event.target.closest("[data-fl-layout]");
    if (!form) return;
    event.preventDefault();
    const next = readLayout(form);
    data = { ...(data || {}), ...next };
    ui.layoutOpen = false;
    render(true);
    save(next);
  });

  // ---- Live data -------------------------------------------------------
  function watchPlan() {
    stopAssignments();
    planPeople = [];
    stopAssignments = onSnapshot(collection(db, "plans", day, "assignments"), snapshot => {
      const keys = [];
      snapshot.docs.forEach(entry => {
        const a = entry.data();
        if (a.station === stage && a.staffKey && !keys.includes(a.staffKey)) keys.push(a.staffKey);
      });
      planPeople = keys;
      render();
    }, () => { planPeople = []; render(); });
  }

  const stops = [
    onSnapshot(ref, snapshot => {
      exists = snapshot.exists();
      data = snapshot.data() || null;
      loaded = true;
      render();
    }, error => {
      loaded = true;
      ui.error = friendlyError(error);
      render();
    }),
    onSnapshot(query(collection(db, "jobs"), where("stage", "==", stage)), snapshot => {
      jobs = snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() }));
      render();
    }, () => {}),
    onSnapshot(collection(db, "packSplits"), snapshot => {
      splits = snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() }))
        .filter(split => Array.isArray(split.pallets) && split.pallets.length);
      render();
    }, () => { splits = []; render(); })
  ];
  getDocs(collection(db, "staff")).then(snapshot => {
    staff = new Map(snapshot.docs.map(entry => [entry.id, entry.data()]));
    render();
  }).catch(() => {});
  watchPlan();

  let resizeTimer = 0;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150); };
  window.addEventListener("resize", onResize);
  // A screen left on overnight: names are per day, and so is Undo.
  const dayTimer = setInterval(() => {
    if (dayKey() === day) return;
    day = dayKey();
    watchPlan();
    render();
  }, 60000);

  return () => {
    stops.forEach(stop => stop());
    stopAssignments();
    clearInterval(dayTimer);
    window.removeEventListener("resize", onResize);
  };
}
