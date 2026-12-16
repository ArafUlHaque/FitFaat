import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateAnswers,
  validateCustomProgramme,
  validateProgramme,
  validateProgrammeUpdate,
} from "../src/modules/programmes/programme.validation.js";

const validAnswers = {
  goal: "build_muscle",
  experience: "beginner",
  equipment: ["dumbbells", "bench"],
  daysPerWeek: 3,
  sessionMinutes: 45,
};

const exercise = { pattern: "squat", exerciseId: 203, name: "Dumbbell Goblet Squat", sets: 3, reps: "10", restSeconds: 90 };

const validProgramme = () => ({
  templateKey: "full-body-foundations",
  name: "My plan",
  answers: { ...validAnswers },
  schedule: [
    { weekday: "fri", title: "Day C", exercises: [{ ...exercise }] },
    { weekday: "mon", title: "Day A", exercises: [{ ...exercise }] },
  ],
});

test("valid quiz answers pass and duplicate equipment is removed", () => {
  const { errors, value } = validateAnswers({ ...validAnswers, equipment: ["bench", "bench"] });
  assert.deepEqual(errors, {});
  assert.deepEqual(value.equipment, ["bench"]);
});

test("equipment can be left out for bodyweight only", () => {
  const { errors, value } = validateAnswers({ ...validAnswers, equipment: undefined });
  assert.deepEqual(errors, {});
  assert.deepEqual(value.equipment, []);
});

test("invalid quiz answers give an error for each field", () => {
  const { errors } = validateAnswers({
    goal: "fly",
    experience: "expert",
    equipment: ["spaceship"],
    daysPerWeek: 8,
    sessionMinutes: "45", // a string, not a number
  });
  assert.deepEqual(
    Object.keys(errors).sort(),
    ["daysPerWeek", "equipment", "experience", "goal", "sessionMinutes"],
  );
});

test("inherited object keys are not accepted as answers", () => {
  assert.ok(validateAnswers({ ...validAnswers, goal: "toString" }).errors.goal);
});

test("a valid programme passes and its days are sorted Monday first", () => {
  const { errors, value } = validateProgramme(validProgramme());
  assert.deepEqual(errors, {});
  assert.deepEqual(value.schedule.map((d) => d.weekday), ["mon", "fri"]);
});

test("a programme cannot use the same weekday twice", () => {
  const body = validProgramme();
  body.schedule[1].weekday = "fri";
  assert.ok(validateProgramme(body).errors["schedule[1].weekday"]);
});

test("a programme cannot have more days than answers.daysPerWeek", () => {
  const body = validProgramme();
  body.answers.daysPerWeek = 1;
  assert.match(validateProgramme(body).errors.schedule, /2 days/);
});

test("bad exercises are reported with their position", () => {
  const body = validProgramme();
  body.schedule[0].exercises[0] = { ...exercise, sets: 0, reps: "", exerciseId: "abc" };
  const { errors } = validateProgramme(body);
  assert.ok(errors["schedule[0].exercises[0].sets"]);
  assert.ok(errors["schedule[0].exercises[0].reps"]);
  assert.ok(errors["schedule[0].exercises[0].exerciseId"]);
});

test("trainingDays sets daysPerWeek and is sorted Monday first", () => {
  const { errors, value } = validateAnswers({ ...validAnswers, daysPerWeek: undefined, trainingDays: ["sun", "sat"] });
  assert.deepEqual(errors, {});
  assert.deepEqual(value.trainingDays, ["sat", "sun"]);
  assert.equal(value.daysPerWeek, 2);
});

test("invalid trainingDays are rejected", () => {
  const without = { ...validAnswers, daysPerWeek: undefined };
  assert.ok(validateAnswers({ ...without, trainingDays: [] }).errors.trainingDays);
  assert.ok(validateAnswers({ ...without, trainingDays: ["someday"] }).errors.trainingDays);
  assert.ok(validateAnswers({ ...without, trainingDays: ["mon", "mon"] }).errors.trainingDays);
  assert.ok(validateAnswers({ ...without, trainingDays: "mon" }).errors.trainingDays);
  // daysPerWeek is not also reported when the real problem is trainingDays.
  assert.equal(validateAnswers({ ...without, trainingDays: [] }).errors.daysPerWeek, undefined);
});

test("daysPerWeek must agree with trainingDays when both are sent", () => {
  assert.deepEqual(validateAnswers({ ...validAnswers, daysPerWeek: 2, trainingDays: ["mon", "thu"] }).errors, {});
  assert.match(validateAnswers({ ...validAnswers, daysPerWeek: 3, trainingDays: ["mon", "thu"] }).errors.daysPerWeek, /lists 2 days/);
});

test("a saved programme can only use the user's chosen training days", () => {
  const body = validProgramme(); // schedule is on fri and mon
  body.answers = { ...validAnswers, daysPerWeek: undefined, trainingDays: ["mon", "sat"] };
  const { errors } = validateProgramme(body);
  assert.match(errors["schedule[0].weekday"], /not one of your training days/); // fri
  assert.equal(errors["schedule[1].weekday"], undefined); // mon is fine
});

test("numbers sent where text is expected are reported, not crashed on", () => {
  const body = validProgramme();
  body.templateKey = 7;
  body.name = 8;
  body.schedule[0].title = 5;
  body.schedule[0].exercises[0] = { ...exercise, name: 123, reps: 8, pattern: 9 };
  const { errors } = validateProgramme(body); // used to throw "name?.trim is not a function"
  assert.ok(errors.templateKey);
  assert.ok(errors.name);
  assert.ok(errors["schedule[0].title"]);
  assert.ok(errors["schedule[0].exercises[0].name"]);
  assert.ok(errors["schedule[0].exercises[0].reps"]);
  assert.ok(errors["schedule[0].exercises[0].pattern"]);
  assert.ok(validateProgrammeUpdate({ name: 42 }).errors.name);
});

test("missing templateKey, answers and schedule are all reported", () => {
  const { errors } = validateProgramme({});
  assert.ok(errors.templateKey);
  assert.ok(errors["answers.goal"]);
  assert.ok(errors.schedule);
});

test("an update can rename: the name must be 1 to 60 characters", () => {
  assert.deepEqual(validateProgrammeUpdate({ name: " New name " }).errors, {});
  assert.deepEqual(validateProgrammeUpdate({ name: " New name " }).value, { name: "New name" });
  assert.ok(validateProgrammeUpdate({ name: "" }).errors.name);
  assert.ok(validateProgrammeUpdate({ name: "x".repeat(61) }).errors.name);
});

test("an update needs a name or a schedule", () => {
  assert.ok(validateProgrammeUpdate({}).errors.body);
  assert.ok(validateProgrammeUpdate({ templateKey: "other" }).errors.body);
});

test("an updated schedule is checked against the saved answers", () => {
  const answers = { ...validAnswers, daysPerWeek: 2, trainingDays: ["mon", "fri"] };
  const ok = validateProgrammeUpdate({ schedule: validProgramme().schedule }, answers);
  assert.deepEqual(ok.errors, {});
  assert.deepEqual(ok.value.schedule.map((d) => d.weekday), ["mon", "fri"]);

  const schedule = validProgramme().schedule;
  schedule[0].weekday = "tue"; // not one of the training days
  schedule[1].exercises[0].sets = 11;
  const bad = validateProgrammeUpdate({ schedule }, answers);
  assert.ok(bad.errors["schedule[0].weekday"]);
  assert.ok(bad.errors["schedule[1].exercises[0].sets"]);

  const tooMany = validateProgrammeUpdate({ schedule: [...validProgramme().schedule, { ...schedule[1], weekday: "wed" }] }, answers);
  assert.ok(tooMany.errors.schedule);
  assert.ok(validateProgrammeUpdate({ schedule: [] }, answers).errors.schedule);
});

test("a custom programme needs a name and can use any weekdays", () => {
  const schedule = [
    { weekday: "sun", title: "Legs", exercises: [{ ...exercise, pattern: undefined }] },
    { weekday: "tue", title: "Arms", exercises: [{ ...exercise }] },
  ];
  const { errors, value } = validateCustomProgramme({ name: " My split ", schedule });
  assert.deepEqual(errors, {});
  assert.equal(value.name, "My split");
  assert.deepEqual(value.schedule.map((d) => d.weekday), ["tue", "sun"]);

  const bad = validateCustomProgramme({ schedule: [] });
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.schedule);
});

test("a custom programme still needs at least one exercise a day", () => {
  const { errors } = validateCustomProgramme({ name: "x", schedule: [{ weekday: "mon", title: "Day A", exercises: [] }] });
  assert.ok(errors["schedule[0].exercises"]);
});

test("a custom programme's update has no answers, so any weekdays are fine", () => {
  const schedule = [1, 2, 3, 4, 5, 6, 7].map((n, i) => ({
    weekday: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"][i],
    title: `Day ${n}`,
    exercises: [{ ...exercise }],
  }));
  assert.deepEqual(validateProgrammeUpdate({ schedule }, {}).errors, {});
});
