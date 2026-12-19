// Fills the local practice database (Firebase emulator) with starter data and
// made-up PINs. Never touches the live database.
//
//   Terminal 1:  npm run practice        (starts the practice database)
//   Terminal 2:  npm run practice:seed   (run once after it starts)
//   Then open    http://localhost:8765/?practice=1
//
// Practice PINs (made up, only valid in the practice database):
//   management  practice-manager
//   bench       practice-bench
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { Timestamp, doc, setDoc } from "firebase/firestore";
import { STAFF, CONFIG_PRESETS } from "../public/js/starter-data.js";

const PINS = { "practice-manager": "management", "practice-bench": "bench" };
const PRACTICE_HARDWARE = [["practice-hw-verizon", "verizon", 20], ["practice-hw-global", "global", 16]];
const pad = n => String(n).padStart(2, "0");
const date = new Date();
const today = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const env = await initializeTestEnvironment({
  projectId: "demo-production-planner",
  firestore: { host: "127.0.0.1", port: 8080 }
});

await env.withSecurityRulesDisabled(async context => {
  const db = context.firestore();
  const now = Timestamp.now();
  for (const [pin, role] of Object.entries(PINS)) {
    await setDoc(doc(db, "pins", pin), { role, updatedAt: now });
  }
  for (const { key, ...person } of STAFF) {
    await setDoc(doc(db, "staff", key), { ...person, active: true, createdAt: now, updatedAt: now });
  }
  for (const { key, ...preset } of CONFIG_PRESETS) {
    await setDoc(doc(db, "configPresets", key), { ...preset, notes: "", active: true, updatedAt: now });
  }
  // Made-up units waiting at Hardware Check, for the 3D floor plan.
  for (const [id, commsType, quantity] of PRACTICE_HARDWARE) {
    await setDoc(doc(db, "jobs", id), {
      customer: "Practice Co", unitType: "gen4", commsType, simType: "", configKey: "blue",
      quantity, stage: "hardware", day: today, createdAt: now, createdBy: "Practice", updatedAt: now, updatedBy: "Practice"
    });
  }
  // A made-up packaging split for them: 36 Gen4 Global, EFD 50000–50035 on P1–P3.
  const efds = Array.from({ length: 36 }, (_, i) => String(50000 + i));
  await setDoc(doc(db, "packSplits", "practice-split"), {
    customer: "Practice Co", fileName: "practice-split.csv", po: "PO-PRACTICE", co: "",
    gen4Qty: 36, gen4Note: "Gen4 Global", tapQty: 0, tapNote: "", maxPallets: 3, accessories: [],
    pallets: [0, 1, 2].map(p => ({ id: `P${p + 1}`, product: "gen4", comms: "global", efds: efds.slice(p * 12, p * 12 + 12) })),
    packed: {}, palletsDone: {}, accDone: {}, createdDay: today,
    createdAt: now, createdBy: "Practice", updatedAt: now, updatedBy: "Practice"
  });
});

await env.cleanup();
console.log(`Practice database ready: ${STAFF.length} staff, ${CONFIG_PRESETS.length} colours, 2 practice PINs, 36 units at Hardware Check, 1 packaging split.`);
