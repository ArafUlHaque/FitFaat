import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDay,
  addExercise,
  answerPills,
  checkCustomSetup,
  checkDayTitle,
  dayMinutes,
  emptyDayProblem,
  isCustom,
  newCustomProgramme,
  nextDayTitle,
  removeDay,
  renameDay,
  toCustomBody,
  checkExerciseEdit,
  daysSummary,
  emptyAnswers,
  equipmentSummary,
  estimateDayMinutes,
  formatPlan,
  freeWeekdays,
  isStepComplete,
  matchSegments,
  moveDay,
  patternLabel,
  removeExercise,
  saveErrors,
  swapExercise,
  toApiAnswers,
  editableCopy,
  firstDayToShow,
  makeCurrent,
  toSaveBody,
  toUpdateBody,
  toggleDay,
  toggleEquipment,
  updateExercise,
} from "../src/features/programmes/programmeFormat.js";

const squat = {
  pattern: "squat",
  exerciseId: 615,
  name: "Squats",
  sets: 3,
  reps: "8-10",
  restSeconds: 90,
  alternatives: [
    { exerciseId: 203, name: "Dumbbell Goblet Squat" },
    { exerciseId: 1208, name: "Prisoner Squat" },
  ],
};
const plank = { pattern: "core", exerciseId: 458, name: "Plank", sets: 3, reps: "30s", restSeconds: 45, alternatives: [] };
const schedule = () => [
  { weekday: "mon", title: "Full body A", exercises: [squat, plank] },
  { weekday: "wed", title: "Full body B", exercises: [plank] },
];

test("each quiz step needs its answer before Continue", () => {
  const answers = emptyAnswers();
  for (let step = 1; step <= 5; step += 1) assert.equal(isStepComplete(step, answers), false);

  assert.equal(isStepComplete(1, { ...answers, goal: "build_muscle" }), true);
  assert.equal(isStepComplete(2, { ...answers, trainingDays: ["sat"] }), true);
  assert.equal(isStepComplete(3, { ...answers, experience: "beginner" }), true);
  assert.equal(isStepComplete(4, { ...answers, bodyweightOnly: true }), true, "bodyweight only is an answer");
  assert.equal(isStepComplete(4, { ...answers, equipment: ["dumbbells"] }), true);
  assert.equal(isStepComplete(5, { ...answers, sessionMinutes: 45 }), true);
});

test("days stay Monday first however they are picked", () => {
  let days = toggleDay([], "fri");
  days = toggleDay(days, "mon");
  days = toggleDay(days, "wed");
  assert.deepEqual(days, ["mon", "wed", "fri"]);
  assert.deepEqual(toggleDay(days, "wed"), ["mon", "fri"]);
  assert.equal(daysSummary(days), "Mon · Wed · Fri · 3 days a week");
  assert.equal(daysSummary(["sun"]), "Sun · 1 day a week");
});

test("equipment chips: items, Full gym and Bodyweight only", () => {
  const answers = emptyAnswers();
  const fullGym = toggleEquipment(answers, "full_gym");
  assert.equal(fullGym.equipment.length, 7);
  assert.equal(equipmentSummary(fullGym.equipment), "Full gym");
  assert.deepEqual(toggleEquipment({ ...answers, ...fullGym }, "full_gym").equipment, [], "Full gym again clears it");

  const bodyweight = toggleEquipment({ ...answers, equipment: ["barbell"] }, "bodyweight");
  assert.deepEqual(bodyweight, { equipment: [], bodyweightOnly: true }, "bodyweight only clears the items");
  assert.deepEqual(toggleEquipment({ ...answers, ...bodyweight }, "kettlebell"), {
    equipment: ["kettlebell"],
    bodyweightOnly: false,
  });

  assert.equal(equipmentSummary([]), "Bodyweight only");
  assert.equal(equipmentSummary(["barbell", "bench"]), "Barbell and Bench");
  assert.equal(equipmentSummary(["barbell", "dumbbells", "bench", "kettlebell"]), "Barbell, Dumbbells +2");
});

test("answers sent to the server leave out the page-only flag", () => {
  const answers = {
    goal: "get_stronger",
    trainingDays: ["tue", "thu"],
    experience: "advanced",
    equipment: [],
    bodyweightOnly: true,
    sessionMinutes: 60,
  };
  assert.deepEqual(toApiAnswers(answers), {
    goal: "get_stronger",
    experience: "advanced",
    equipment: [],
    trainingDays: ["tue", "thu"],
    sessionMinutes: 60,
  });
  assert.deepEqual(answerPills(answers), ["Get stronger", "Tue · Thu", "Advanced", "Bodyweight only", "60 min"]);
  // A saved programme made with only a day count still reads well.
  assert.equal(answerPills({ ...answers, trainingDays: undefined, daysPerWeek: 3 })[1], "3 days a week");
});

test("match segments come from the score out of 100", () => {
  assert.equal(matchSegments(100), 5);
  assert.equal(matchSegments(92), 5);
  assert.equal(matchSegments(75), 4);
  assert.equal(matchSegments(50), 3);
  assert.equal(matchSegments(0), 1, "a match always shows at least one segment");
});

test("plans, rest and minutes read like the server's estimate", () => {
  assert.equal(formatPlan(squat), "3 × 8-10 · 90 s rest");
  assert.equal(formatPlan({ ...squat, restSeconds: 180 }), "3 × 8-10 · 3 min rest");
  assert.equal(formatPlan({ ...squat, restSeconds: 0 }), "3 × 8-10 · No rest");
  // 5 min warm-up + 3 × (45 + 90) + 3 × (45 + 45) = 300 + 405 + 270 = 975 s = 16.25 min → 20.
  assert.equal(estimateDayMinutes([squat, plank]), 20);
  assert.equal(estimateDayMinutes([]), 5);
  assert.equal(patternLabel("horizontal_push"), "Chest");
  assert.equal(patternLabel(undefined), "Added");
});

test("the Edit exercise form rejects bad values", () => {
  assert.deepEqual(checkExerciseEdit({ sets: "4", reps: " 10-12 ", restSeconds: "60" }), {
    errors: {},
    value: { sets: 4, reps: "10-12", restSeconds: 60 },
  });
  const bad = checkExerciseEdit({ sets: "0", reps: "  ", restSeconds: "75" });
  assert.ok(bad.errors.sets);
  assert.ok(bad.errors.reps);
  assert.ok(bad.errors.restSeconds, "75 s isn't one of the choices");
  assert.ok(checkExerciseEdit({ sets: "11", reps: "8", restSeconds: "90" }).errors.sets);
  assert.ok(checkExerciseEdit({ sets: "2.5", reps: "8", restSeconds: "90" }).errors.sets);
  assert.ok(checkExerciseEdit({ sets: "3", reps: "x".repeat(21), restSeconds: "90" }).errors.reps);
});

test("swapping keeps the old exercise as an alternative", () => {
  const before = schedule();
  const after = swapExercise(before, "mon", 0, 1208);
  const swapped = after[0].exercises[0];
  assert.equal(swapped.name, "Prisoner Squat");
  assert.equal(swapped.sets, 3, "the plan stays");
  assert.deepEqual(
    swapped.alternatives.map((a) => a.exerciseId),
    [615, 203],
  );
  assert.equal(before[0].exercises[0].name, "Squats", "the old schedule is unchanged");
  assert.equal(swapExercise(before, "mon", 0, 999)[0].exercises[0].name, "Squats", "unknown alternative does nothing");
});

test("adding, editing and removing exercises only touches that day", () => {
  let s = addExercise(schedule(), "wed", { id: 73, name: "Bench Press" });
  assert.deepEqual(s[1].exercises[1], {
    exerciseId: 73,
    name: "Bench Press",
    sets: 3,
    reps: "8-12",
    restSeconds: 90,
    alternatives: [],
  });
  assert.equal(s[0].exercises.length, 2);

  s = updateExercise(s, "wed", 1, { sets: 5, reps: "5" });
  assert.equal(s[1].exercises[1].sets, 5);
  assert.equal(s[1].exercises[1].reps, "5");

  s = removeExercise(s, "mon", 0);
  assert.deepEqual(
    s[0].exercises.map((e) => e.name),
    ["Plank"],
  );
});

test("moving a day keeps the week in order and only uses free training days", () => {
  const moved = moveDay(schedule(), "mon", "fri");
  assert.deepEqual(
    moved.map((d) => d.weekday),
    ["wed", "fri"],
  );
  assert.equal(moved[1].title, "Full body A");
  assert.deepEqual(freeWeekdays(schedule(), ["mon", "wed", "fri", "sat"]), ["fri", "sat"]);
});

test("the save body has no alternatives and keeps the answers", () => {
  const answers = { ...emptyAnswers(), goal: "build_muscle", trainingDays: ["mon", "wed"], experience: "beginner", sessionMinutes: 45 };
  const withAdded = addExercise(schedule(), "wed", { id: 73, name: "Bench Press" });
  const body = toSaveBody({ templateKey: "full-body-foundations", name: "  My plan ", schedule: withAdded }, answers);

  assert.equal(body.name, "My plan");
  assert.equal(body.answers.bodyweightOnly, undefined);
  assert.equal(body.schedule[0].exercises[0].alternatives, undefined);
  assert.equal(body.schedule[0].exercises[0].pattern, "squat");
  assert.equal("pattern" in body.schedule[1].exercises[1], false, "an added exercise has no pattern");
});

test("server errors land on the right exercise row", () => {
  const details = {
    "schedule[1].exercises[0].reps": "reps is required",
    "schedule[1].exercises[0].sets": "sets must be 1 to 10",
    name: "name must be 1 to 60 characters",
  };
  assert.deepEqual(saveErrors(details, schedule()), {
    byExercise: { "wed:0": "reps is required" },
    other: ["name must be 1 to 60 characters"],
  });
  assert.deepEqual(saveErrors(undefined, schedule()), { byExercise: {}, other: [] });
});

test("editing a saved programme copies it and sends only the name and schedule", () => {
  const saved = {
    id: "p1",
    name: "My plan",
    schedule: [
      {
        weekday: "mon",
        title: "Day A",
        exercises: [
          { pattern: "squat", exerciseId: 203, name: "Goblet Squat", sets: 3, reps: "10", restSeconds: 90, alternatives: [{ exerciseId: 1208, name: "Prisoner Squat" }] },
          { pattern: null, exerciseId: 92, name: "Hammer Curls", sets: 3, reps: "8-12", restSeconds: 90, alternatives: [] },
        ],
      },
    ],
  };
  const edit = editableCopy(saved);
  edit.schedule[0].exercises[0].sets = 5;
  assert.equal(saved.schedule[0].exercises[0].sets, 3, "the loaded programme is untouched");

  assert.deepEqual(toUpdateBody({ ...edit, name: "  Renamed " }), {
    name: "Renamed",
    schedule: [
      {
        weekday: "mon",
        title: "Day A",
        exercises: [
          { pattern: "squat", exerciseId: 203, name: "Goblet Squat", sets: 5, reps: "10", restSeconds: 90 },
          { exerciseId: 92, name: "Hammer Curls", sets: 3, reps: "8-12", restSeconds: 90 },
        ],
      },
    ],
  });
});

test("Use in Workouts moves the chosen programme to the front", () => {
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(makeCurrent(list, { id: "c", name: "fresh" }), [{ id: "c", name: "fresh" }, { id: "a" }, { id: "b" }]);
  assert.deepEqual(makeCurrent(null, { id: "c" }), [{ id: "c" }]);
});

test("Workouts shows today's programme day first, or the next one", () => {
  const schedule = [{ weekday: "mon" }, { weekday: "wed" }, { weekday: "fri" }];
  assert.equal(firstDayToShow(schedule, "wed"), "wed");
  assert.equal(firstDayToShow(schedule, "tue"), "wed");
  assert.equal(firstDayToShow(schedule, "sat"), "mon", "wraps round to next week");
  assert.equal(firstDayToShow([], "mon"), undefined);
});

test("a custom programme starts with one empty day per chosen weekday", () => {
  assert.deepEqual(newCustomProgramme("  Push pull legs ", ["mon", "wed", "sat"]), {
    name: "Push pull legs",
    schedule: [
      { weekday: "mon", title: "Day A", exercises: [] },
      { weekday: "wed", title: "Day B", exercises: [] },
      { weekday: "sat", title: "Day C", exercises: [] },
    ],
  });
});

test("the custom setup needs a name and at least one day", () => {
  assert.deepEqual(checkCustomSetup({ name: "My plan", days: ["mon"] }), {});
  const errors = checkCustomSetup({ name: "   ", days: [] });
  assert.ok(errors.name);
  assert.ok(errors.days);
  assert.ok(checkCustomSetup({ name: "x".repeat(61), days: ["mon"] }).name);
});

test("adding a day uses the next free title and keeps Monday first", () => {
  const schedule = [
    { weekday: "mon", title: "Day A", exercises: [] },
    { weekday: "fri", title: "Legs", exercises: [] },
  ];
  const next = addDay(schedule, "wed");
  assert.deepEqual(next.map((d) => [d.weekday, d.title]), [["mon", "Day A"], ["wed", "Day B"], ["fri", "Legs"]]);
  assert.equal(addDay(next, "wed"), next, "a day that's already there isn't added twice");
  assert.equal(schedule.length, 2, "the old schedule is left alone");
  assert.equal(nextDayTitle([]), "Day A");
});

test("days can be removed and renamed", () => {
  const schedule = newCustomProgramme("x", ["mon", "thu"]).schedule;
  assert.deepEqual(removeDay(schedule, "mon").map((d) => d.weekday), ["thu"]);
  assert.equal(renameDay(schedule, "thu", "Legs")[1].title, "Legs");
  assert.equal(schedule[1].title, "Day B");
});

test("a day's name must be 1 to 40 characters", () => {
  assert.equal(checkDayTitle("Legs"), null);
  assert.ok(checkDayTitle("  "));
  assert.ok(checkDayTitle("x".repeat(41)));
});

test("saving finds the first day with no exercises", () => {
  const schedule = newCustomProgramme("x", ["mon", "thu"]).schedule;
  assert.match(emptyDayProblem(schedule), /Monday \(Day A\)/);
  const filled = addExercise(addExercise(schedule, "mon", { id: 1, name: "Squat" }), "thu", { id: 2, name: "Row" });
  assert.equal(emptyDayProblem(filled), null);
});

test("a custom programme's body and minutes", () => {
  const proposal = { name: " Mine ", schedule: addExercise(newCustomProgramme("x", ["tue"]).schedule, "tue", { id: 9, name: "Plank" }) };
  assert.deepEqual(toCustomBody(proposal), {
    name: "Mine",
    schedule: [{ weekday: "tue", title: "Day A", exercises: [{ exerciseId: 9, name: "Plank", sets: 3, reps: "8-12", restSeconds: 90 }] }],
  });
  const day = proposal.schedule[0];
  assert.equal(isCustom({ source: "custom" }), true);
  assert.equal(isCustom({ source: "generated" }), false);
  assert.equal(dayMinutes({ source: "custom" }, day), estimateDayMinutes(day.exercises));
  assert.equal(dayMinutes({ answers: { sessionMinutes: 45 } }, day), 45);
});

test("without chosen training days every free weekday is open", () => {
  assert.deepEqual(freeWeekdays([{ weekday: "mon" }, { weekday: "sun" }]), ["tue", "wed", "thu", "fri", "sat"]);
});
