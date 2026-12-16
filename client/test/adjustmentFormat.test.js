import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyChanges,
  changeLabel,
  changesByDay,
  dayMinutesWith,
  emptyDayAfter,
  equipmentChoices,
  formProblem,
  missedBanner,
  missedChoices,
  tickedSummary,
  timeChoices,
  toPreviewBody,
  toVersionBody,
  versionMeta,
} from "../src/features/programmes/adjustmentFormat.js";

const ex = (name, sets = 3, restSeconds = 90) => ({ pattern: "squat", exerciseId: 1, name, sets, reps: "8", restSeconds });
const schedule = [
  { weekday: "mon", title: "Upper", exercises: [ex("Bench Press", 4, 120), ex("Lateral Raises")] },
  { weekday: "thu", title: "Lower", exercises: [ex("Squats")] },
];
const changes = [
  { id: "trim:mon:0", type: "trim", weekday: "mon", index: 0, before: { name: "Bench Press", sets: 4, restSeconds: 120 }, after: { sets: 3, restSeconds: 60 } },
  { id: "remove:mon:1", type: "remove", weekday: "mon", index: 1, before: { name: "Lateral Raises" } },
];

test("equipment choices: what a generated programme has, everything for a custom one", () => {
  assert.deepEqual(
    equipmentChoices({ answers: { equipment: ["bench", "barbell"] } }).map((e) => e.value),
    ["barbell", "bench"],
  );
  assert.equal(equipmentChoices({ source: "custom" }).length, 7);
});

test("time choices are shorter than the longest day", () => {
  // Mon: 5 + 4 × 165 s + 3 × 135 s = 22.75 min → 25.
  assert.deepEqual(timeChoices(schedule), [20]);
});

test("missed choices put the missed days first, with their dates", () => {
  const choices = missedChoices(schedule, [{ weekday: "thu", date: "2026-12-10" }]);
  assert.deepEqual(choices.map((c) => [c.weekday, c.missedOn]), [["thu", "2026-12-10"], ["mon", null]]);
});

test("each kind says what still needs choosing, and builds its request", () => {
  assert.match(formProblem("equipment", { missingEquipment: [] }), /equipment/);
  assert.equal(formProblem("time", { sessionMinutes: 30 }), null);
  assert.deepEqual(toPreviewBody("missed", { weekday: "wed", toWeekday: null }), { kind: "missed", weekday: "wed" });
  assert.deepEqual(toPreviewBody("missed", { weekday: "wed", toWeekday: "sat" }), { kind: "missed", weekday: "wed", toWeekday: "sat" });
  const proposal = { inputs: { kind: "time", sessionMinutes: 20 }, baseVersion: 3, changes };
  assert.deepEqual(toVersionBody(proposal, ["remove:mon:1"]), {
    kind: "time",
    sessionMinutes: 20,
    accept: ["remove:mon:1"],
    baseVersion: 3,
  });
});

test("applyChanges makes only the given changes and leaves the input alone", () => {
  const after = applyChanges(schedule, [changes[0]]);
  assert.deepEqual(after[0].exercises.map((e) => [e.name, e.sets, e.restSeconds]), [["Bench Press", 3, 60], ["Lateral Raises", 3, 90]]);
  assert.equal(schedule[0].exercises[0].sets, 4);
  const moved = applyChanges(schedule, [{ type: "move", weekday: "mon", after: { weekday: "fri" } }]);
  assert.deepEqual(moved.map((d) => d.weekday), ["thu", "fri"]);
});

test("changes are grouped by day and labelled before → after", () => {
  assert.deepEqual(changesByDay(schedule, changes).map((g) => [g.weekday, g.changes.length]), [["mon", 2]]);
  assert.deepEqual(changeLabel(changes[0]), { name: "Bench Press", detail: "4 → 3 sets · rest 120 s → 60 s" });
  assert.deepEqual(changeLabel(changes[1]), { name: "Lateral Raises", detail: "dropped" });
  assert.deepEqual(changeLabel({ type: "swap", before: { name: "Squats" }, after: { name: "Goblet Squat" } }), {
    name: "Squats",
    detail: "→ Goblet Squat",
  });
});

test("a day's minutes follow the ticked changes", () => {
  assert.equal(dayMinutesWith(schedule, changes, [], "mon"), 25);
  assert.equal(dayMinutesWith(schedule, changes, ["trim:mon:0", "remove:mon:1"], "mon"), 15);
  assert.equal(tickedSummary(1, 2), "1 of 2 changes ticked");
});

test("ticking every exercise of a day away is caught before saving", () => {
  const all = [{ id: "remove:thu:0", type: "remove", weekday: "thu", index: 0 }];
  assert.match(emptyDayAfter(schedule, all, ["remove:thu:0"]), /Thursday would have no exercises left/);
  assert.equal(emptyDayAfter(schedule, all, []), null);
});

test("version rows say why and when", () => {
  const date = () => "5 Dec 2026";
  assert.equal(versionMeta({ reason: "equipment", changes: [{}, {}], createdAt: "x" }, date), "Equipment · 2 changes · 5 Dec 2026");
  assert.equal(versionMeta({ reason: "created", changes: [], createdAt: "x" }, date), "First version · 5 Dec 2026");
});

test("the missed banner shows the newest missed day and a pattern", () => {
  assert.equal(missedBanner({ missed: [] }), null);
  const banner = missedBanner({
    missed: [{ weekday: "wed", title: "Pull", date: "2026-12-09" }],
    history: [{ weekday: "wed", missed: 3, planned: 4 }],
  });
  assert.equal(banner.title, "You missed Pull on Wed 9 Dec");
  assert.match(banner.detail, /missed Wednesday 3 of the last 4 weeks/);
});
