// Phase 3 (backend 0.8.1): the old fitness_getAll / fitness_logBatch actions on old Shrexy's tabs are gone.
// Run from the real .gs files in the simulated Sheets. The old tabs must be left exactly as they are, and must
// never be re-created, so Isaac can delete them from the Sheet later.
import { describe, it, expect, beforeEach } from "vitest";
import { createBackend } from "./sim/sheetsSim.js";

const KEY = "K".repeat(48);
let be;
const H = {
  DailyLog: ["Date", "Weight", "CompletionStatus", "Notes", "StatusManual"],
  ExerciseLog: ["Date", "ExerciseName", "SetNumber", "Reps", "Weight"],
  RunLog: ["Date", "Distance", "Time", "Pace"],
  CalendarNotes: ["Date", "Note"],
};
function seed(tab, rows, headers = H[tab]) {
  const sh = be.ss.insertSheet(tab);
  sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length) sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
  return sh;
}
const call = (action, extra = {}) => be.post({ key: KEY, action, ...extra });
const item = { action: "logDaily", data: { Date: "2026-11-03", Weight: 1, CompletionStatus: "None", Notes: "", StatusManual: "FALSE" } };
beforeEach(() => { be = createBackend({ key: KEY }); });

describe("old Shrexy's actions are retired", () => {
  it("fitness_getAll and fitness_logBatch are refused like any unknown action", () => {
    expect(call("fitness_getAll")).toEqual({ ok: false, error: "bad_request" });
    expect(call("fitness_logBatch", { items: [item] })).toEqual({ ok: false, error: "bad_request" });
  });
  it("the key is still checked first (a wrong key says auth, not bad_request)", () => {
    expect(be.post({ key: "wrong", action: "fitness_getAll" })).toEqual({ ok: false, error: "auth" });
  });
  it("the four old tabs are left exactly as they were", () => {
    seed("DailyLog", [["2026-11-02", 188, "Partial", "", "FALSE"]]);
    seed("ExerciseLog", [["2026-11-02", "Bench", 1, 8, 135]]);
    seed("RunLog", [["2026-11-01", 3.1, "x", "y"]]);
    seed("CalendarNotes", [["2026-11-03", "pickleball"]]);
    const before = Object.keys(H).map((t) => JSON.stringify(be.rows(t)));
    call("fitness_getAll"); call("fitness_logBatch", { items: [item] });
    expect(Object.keys(H).map((t) => JSON.stringify(be.rows(t)))).toEqual(before);
  });
  it("never re-creates an old tab that was deleted from the Sheet", () => {
    call("fitness_getAll"); call("fitness_logBatch", { items: [item] });
    call("sync", { items: [{ app: "fitness", collection: "daily", id: "d-2026-11-03", updatedAt: 5, createdAt: 5, deleted: 0, schemaVersion: 1, values: { Date: "2026-11-03" } }] });
    for (const t of Object.keys(H)) expect(be.ss.getSheetByName(t)).toBeNull();
  });
  it("reports the current backend version", () => {
    expect(call("ping")).toMatchObject({ ok: true, version: "0.9.0" });
  });
});
