// Unit tests for the programme adjustment rules (4.8). Pure functions, no database.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyChanges,
  emptiedDay,
  findMissed,
  missedPatternNote,
  moveOptions,
  proposeEquipment,
  proposeMove,
  proposeTime,
  summarise,
  weekdayOf,
} from "../src/modules/programmes/programme.adjust.js";
import { estimateDayMinutes } from "../src/modules/programmes/programme.rules.js";

const ex = (pattern, exerciseId, name, sets = 3, restSeconds = 90) => ({
  pattern,
  exerciseId,
  name,
  sets,
  reps: "8-10",
  restSeconds,
});

const generated = (schedule, answers = {}) => ({
  source: "generated",
  answers: {
    goal: "build_muscle",
    experience: "beginner",
    equipment: ["barbell", "dumbbells", "bench"],
    daysPerWeek: 3,
    sessionMinutes: 60,
    ...answers,
  },
  schedule,
});

const benchDay = {
  weekday: "mon",
  title: "Push",
  exercises: [
    ex("horizontal_push", 73, "Bench Press"),
    ex("vertical_push", 566, "Shoulder Press, Barbell"),
    ex(null, 92, "Cable Fly"),
  ],
};

test("equipment: an exercise needing the missing item is swapped within its pattern", () => {
  const { changes, answers } = proposeEquipment(generated([benchDay]), ["bench"]);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].id, "swap:mon:0");
  // Dumbbell Bench Press also needs a bench, so the next option is Dumbbell Push-Up.
  assert.deepEqual(changes[0].after, { exerciseId: 801, name: "Dumbbell Push-Up" });
  assert.match(changes[0].why, /needs a bench/);
  assert.match(changes[0].why, /same horizontal push movement with dumbbells/);
  assert.deepEqual(answers.equipment, ["barbell", "dumbbells"]);
});

test("equipment: with nothing left but bodyweight, the swap says so", () => {
  const programme = generated([benchDay], { equipment: ["barbell", "bench"] });
  const { changes } = proposeEquipment(programme, ["barbell", "bench"]);
  assert.deepEqual(changes.map((c) => c.after.name), ["Push-Up", "Pike Push-Ups"]);
  assert.match(changes[0].why, /with just your bodyweight/);
});

test("equipment: with no option left, the exercise is dropped", () => {
  const day = { weekday: "tue", title: "Pull", exercises: [ex("deadlift", 184, "Deadlifts"), ex("core", 458, "Plank")] };
  const { changes } = proposeEquipment(generated([day], { equipment: ["barbell"] }), ["barbell"]);
  assert.equal(changes[0].type, "remove");
  assert.match(changes[0].why, /no other deadlift exercise works without it/);
});

test("equipment: exercises added by hand get a note, not a guess", () => {
  const { notes } = proposeEquipment(generated([benchDay]), ["bench"]);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /You added Cable Fly yourself/);
});

test("equipment: nothing to change still explains why", () => {
  const { changes, notes } = proposeEquipment(generated([benchDay]), ["kettlebell"]);
  assert.equal(changes.length, 0);
  assert.match(notes[0], /None of your planned exercises use a kettlebell/);
});

test("equipment: a custom programme assumes any equipment not marked missing", () => {
  const custom = { source: "custom", schedule: [benchDay] };
  const { changes, answers } = proposeEquipment(custom, ["barbell"]);
  assert.deepEqual(changes.map((c) => c.after.name), ["Dumbbell Bench Press", "Shoulder Press, Dumbbells"]);
  assert.equal(answers, undefined);
});

test("time: a day that already fits is left alone", () => {
  const { changes, notes, days } = proposeTime(generated([benchDay]), 60);
  assert.equal(changes.length, 0);
  assert.match(notes[0], /already fits in 60 minutes/);
  assert.equal(days[0].minutesBefore, days[0].minutesAfter);
});

test("time: rest is cut first, last exercise first, and stops once the day fits", () => {
  const day = {
    weekday: "wed",
    title: "Legs",
    exercises: [ex("squat", 615, "Squats", 4, 180), ex("hinge", 507, "Romanian Deadlift", 4, 120), ex("calves", 2661, "Dumbbell Calf Raise", 3, 90)],
  };
  assert.equal(estimateDayMinutes(day.exercises), 40); // 37.75 min, rounded up to 5
  const { changes, days, answers } = proposeTime(generated([day]), 35);
  // Calf raise rest 90 -> 60 saves 1.5 min (still 40); RDL 120 -> 60 saves 4 more: 32.25, so 35 fits.
  assert.deepEqual(changes.map((c) => c.id), ["trim:wed:1", "trim:wed:2"]);
  assert.deepEqual(changes[0].after, { sets: 4, restSeconds: 60 });
  assert.match(changes[0].why, /Shorter rest comes first because it keeps all your sets, and it helps Wed fit in 35 minutes/);
  assert.equal(days[0].minutesAfter, 35);
  assert.equal(answers.sessionMinutes, 35);
});

test("time: then sets come off, never below 2, then the last exercise is dropped", () => {
  const day = {
    weekday: "fri",
    title: "Full body",
    exercises: [ex("squat", 615, "Squats", 4, 60), ex("horizontal_push", 73, "Bench Press", 4, 60), ex("core", 458, "Plank", 3, 60)],
  };
  const { changes, days } = proposeTime(generated([day]), 15);
  assert.ok(changes.every((c) => c.type !== "trim" || c.after.sets >= 2));
  assert.ok(changes.some((c) => c.type === "remove"));
  assert.ok(changes.some((c) => c.type === "trim" && /fewer/.test(c.why)));
  assert.ok(days[0].minutesAfter <= 15);
  const after = applyChanges([day], changes);
  assert.ok(after[0].exercises.length >= 1);
});

test("missed: moves to the free day that keeps the most rest, soonest first on ties", () => {
  const programme = generated(
    [
      { weekday: "mon", title: "A", exercises: [] },
      { weekday: "wed", title: "B", exercises: [] },
      { weekday: "fri", title: "C", exercises: [] },
    ],
    { trainingDays: undefined },
  );
  // Without Wed, the days are Mon and Fri. Every free day sits next to one of them
  // (a 1-day gap), so it's a tie and the soonest after Wednesday wins.
  assert.deepEqual(moveOptions(programme, "wed").slice(0, 2), ["thu", "sat"]);
  const { changes } = proposeMove(programme, "wed");
  assert.equal(changes[0].id, "move:wed");
  assert.equal(changes[0].after.weekday, "thu");
  assert.match(changes[0].why, /B moves from Wed to Thu/);
});

test("missed: a generated programme prefers its own training days and keeps them valid", () => {
  const programme = generated(
    [
      { weekday: "mon", title: "A", exercises: [] },
      { weekday: "wed", title: "B", exercises: [] },
    ],
    { daysPerWeek: 2, trainingDays: ["mon", "wed"] },
  );
  // No free training day: any free weekday is offered, and trainingDays follows the move.
  const { changes, answers } = proposeMove(programme, "wed", "fri");
  assert.equal(changes[0].after.weekday, "fri");
  assert.deepEqual(answers.trainingDays, ["mon", "fri"]);
});

test("missed: no free day means no change, with a note", () => {
  const schedule = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((weekday) => ({ weekday, title: weekday, exercises: [] }));
  const { changes, notes } = proposeMove({ source: "custom", schedule }, "wed");
  assert.equal(changes.length, 0);
  assert.match(notes[0], /no free day/);
});

test("applyChanges makes only the accepted changes and keeps days Monday first", () => {
  const schedule = [
    benchDay,
    { weekday: "wed", title: "Legs", exercises: [ex("squat", 615, "Squats"), ex("core", 458, "Plank")] },
  ];
  const result = applyChanges(schedule, [
    { type: "swap", weekday: "mon", index: 0, after: { exerciseId: 1551, name: "Push-Up" } },
    { type: "remove", weekday: "mon", index: 1 },
    { type: "trim", weekday: "mon", index: 2, after: { sets: 2, restSeconds: 60 } },
    { type: "move", weekday: "mon", after: { weekday: "sat" } },
  ]);
  assert.deepEqual(result.map((d) => d.weekday), ["wed", "sat"]);
  assert.deepEqual(result[1].exercises.map((e) => [e.name, e.sets]), [["Push-Up", 3], ["Cable Fly", 2]]);
  // The input is not changed.
  assert.equal(benchDay.exercises[0].name, "Bench Press");
  assert.equal(benchDay.weekday, "mon");
});

test("emptiedDay finds a day left with no exercises", () => {
  assert.equal(emptiedDay([{ weekday: "mon", exercises: [] }]).weekday, "mon");
  assert.equal(emptiedDay([{ weekday: "mon", exercises: [{}] }]), null);
});

test("weekdayOf reads a date's weekday", () => {
  assert.equal(weekdayOf("2026-12-16"), "wed");
  assert.equal(weekdayOf("2026-12-20"), "sun");
});

test("findMissed: a day is done if its workout happened any time that week", () => {
  const schedule = [
    { weekday: "mon", title: "A", exercises: [] },
    { weekday: "wed", title: "B", exercises: [] },
  ];
  // Today is Wed 16 Dec. Last 7 days: Wed 9 .. Tue 15.
  const sessions = [
    { weekday: "mon", date: "2026-12-14" }, // Monday's, on time
    { weekday: "wed", date: "2026-12-11" }, // Wednesday's, done on Friday
  ];
  const { missed } = findMissed(schedule, sessions, "2026-12-16", "2026-11-01");
  assert.deepEqual(missed, []);

  const { missed: none } = findMissed(schedule, [], "2026-12-16", "2026-11-01");
  assert.deepEqual(none.map((m) => m.date), ["2026-12-14", "2026-12-09"]);
});

test("findMissed: ignores days before the programme existed, and counts a pattern", () => {
  const schedule = [{ weekday: "wed", title: "B", exercises: [] }];
  const { missed, history } = findMissed(schedule, [], "2026-12-16", "2026-12-10");
  assert.deepEqual(missed, []);
  assert.deepEqual(history, []);

  const long = findMissed(schedule, [{ weekday: "wed", date: "2026-11-25" }], "2026-12-16", "2026-11-01");
  assert.deepEqual(long.history, [{ weekday: "wed", title: "B", missed: 3, planned: 4 }]);
  assert.match(missedPatternNote(long.history, "wed"), /missed Wednesday's session 3 of the last 4 weeks/);
  assert.equal(missedPatternNote([{ weekday: "wed", missed: 1, planned: 4 }], "wed"), null);
});

test("summarise gives each version a short title", () => {
  assert.equal(summarise("equipment", { missingEquipment: ["barbell", "bench"] }), "Adjusted for no barbell and bench");
  assert.equal(summarise("time", { sessionMinutes: 45 }), "Fitted into 45 minutes per session");
  assert.equal(
    summarise("missed", {}, [{ weekday: "wed", before: { title: "Pull" }, after: { weekday: "thu" } }]),
    "Moved Pull from Wed to Thu",
  );
});
