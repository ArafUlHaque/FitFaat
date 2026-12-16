import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alternativesFor,
  estimateDayMinutes,
  estimateTemplateMinutes,
  findFailures,
  generateProgrammes,
  pickWeekdays,
} from "../src/modules/programmes/programme.rules.js";
import { Programme } from "../src/modules/programmes/programme.model.js";
import { EXERCISE_OPTIONS, PROGRAMME_TEMPLATES } from "../src/modules/programmes/templates.data.js";

const answers = (overrides = {}) => ({
  goal: "build_muscle",
  experience: "beginner",
  equipment: ["dumbbells", "bench"],
  daysPerWeek: 4,
  sessionMinutes: 45,
  ...overrides,
});

const byKey = (key) => PROGRAMME_TEMPLATES.find((t) => t.key === key);
const allExercises = (match) => match.schedule.flatMap((d) => d.exercises);

test("estimateDayMinutes: 5 min warm-up + (45 s + rest) per set, rounded up to 5", () => {
  // 300 + 3 * (45 + 60) = 615 s = 10.25 min -> 15
  assert.equal(estimateDayMinutes([{ sets: 3, restSeconds: 60 }]), 15);
  // 300 + 2 * (45 + 15) = 420 s = 7 min -> 10
  assert.equal(estimateDayMinutes([{ sets: 2, restSeconds: 15 }]), 10);
  assert.equal(estimateDayMinutes([]), 5);
});

test("every template has a sensible length and real exercise options", () => {
  for (const t of PROGRAMME_TEMPLATES) {
    const minutes = estimateTemplateMinutes(t);
    assert.ok(minutes >= 20 && minutes <= 90, `${t.key} takes ${minutes} min`);
    assert.ok(t.goals.length && t.levels.length, `${t.key} needs goals and levels`);
    for (const day of t.days) for (const slot of day.slots) assert.ok(slot.options.length, slot.pattern);
  }
});

test("matches are sorted by score, at most 3, and only the first is the best match", () => {
  const { matches, noFit } = generateProgrammes(PROGRAMME_TEMPLATES, answers());
  assert.equal(noFit, null);
  assert.ok(matches.length >= 1 && matches.length <= 3);
  assert.equal(matches[0].templateKey, "four-day-muscle-builder");
  assert.deepEqual(matches.map((m) => m.bestMatch), matches.map((_, i) => i === 0));
  for (let i = 1; i < matches.length; i++) assert.ok(matches[i - 1].score >= matches[i].score);
  assert.ok(matches[0].reasons.length >= 3);
});

test("programmes only use equipment the user has, including the swap options", () => {
  const usable = new Set(["dumbbells", "bench"]);
  const equipmentOf = new Map(
    Object.values(EXERCISE_OPTIONS).flat().map((o) => [o.exerciseId, o.equipment]),
  );
  const { matches } = generateProgrammes(PROGRAMME_TEMPLATES, answers());
  for (const match of matches) {
    for (const ex of allExercises(match)) {
      for (const id of [ex.exerciseId, ...ex.alternatives.map((a) => a.exerciseId)]) {
        assert.ok(equipmentOf.get(id).every((item) => usable.has(item)), `exercise ${id} needs other kit`);
      }
    }
  }
});

test("a bodyweight-only user gets bodyweight exercises", () => {
  const { matches } = generateProgrammes(
    PROGRAMME_TEMPLATES,
    answers({ goal: "lose_fat", experience: "intermediate", equipment: [], daysPerWeek: 3, sessionMinutes: 30 }),
  );
  assert.equal(matches[0].templateKey, "fat-loss-circuits");
  assert.ok(matches[0].reasons.some((r) => r.includes("bodyweight")));
});

test("templates needing more days or longer sessions than the user has are excluded", () => {
  const { matches } = generateProgrammes(PROGRAMME_TEMPLATES, answers({ daysPerWeek: 3, sessionMinutes: 40 }));
  for (const match of matches) {
    assert.ok(match.daysPerWeek <= 3);
    assert.ok(match.estimatedMinutes <= 40);
  }
});

test("findFailures names each rule a template breaks", () => {
  const rules = findFailures(byKey("push-pull-legs"), answers({ experience: "beginner", daysPerWeek: 3, equipment: [] }))
    .map((f) => f.rule);
  assert.deepEqual(rules, ["experience", "days", "equipment"]);
});

test("equipment suggestions ask for the smallest change", () => {
  const failure = findFailures(byKey("full-body-foundations"), answers({ equipment: [], daysPerWeek: 3 }))
    .find((f) => f.rule === "equipment");
  assert.equal(failure.suggestion, "add dumbbells to your equipment");
});

test("when no template fits, the result explains why and suggests changes", () => {
  const { matches, noFit } = generateProgrammes(
    PROGRAMME_TEMPLATES,
    answers({ equipment: [], daysPerWeek: 2, sessionMinutes: 30 }),
  );
  assert.deepEqual(matches, []);
  assert.ok(noFit.message);
  assert.ok(noFit.reasons.length >= 1);
  assert.ok(noFit.suggestions.some((s) => s.includes("train 3 days a week")));
});

test("pickWeekdays chooses the days that leave the most rest between sessions", () => {
  const weekdays = ["mon", "tue", "wed", "thu", "fri"];
  assert.deepEqual(pickWeekdays(weekdays, 3), ["mon", "wed", "fri"]);
  assert.deepEqual(pickWeekdays(weekdays, 5), weekdays);
  // Not Sat and Sun back to back.
  assert.deepEqual(pickWeekdays(["tue", "thu", "sat", "sun"], 3), ["tue", "thu", "sat"]);
  // Sun -> Mon counts as back to back too, because the week repeats.
  assert.deepEqual(pickWeekdays(["mon", "tue", "sat", "sun"], 2), ["tue", "sat"]);
  assert.deepEqual(pickWeekdays(["mon", "wed", "sat"], 2), ["wed", "sat"]);
  assert.deepEqual(pickWeekdays(["tue", "sun"], 1), ["tue"]);
  const all = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  assert.equal(new Set(pickWeekdays(all, 6)).size, 6); // never the same day twice
});

test("a weekend-only user gets sessions on Saturday and Sunday", () => {
  const { matches } = generateProgrammes(
    PROGRAMME_TEMPLATES,
    answers({ goal: "general_fitness", daysPerWeek: 2, trainingDays: ["sat", "sun"] }),
  );
  assert.ok(matches.length >= 1);
  for (const match of matches) {
    for (const day of match.schedule) assert.ok(["sat", "sun"].includes(day.weekday), `${match.templateKey}: ${day.weekday}`);
  }
  assert.ok(matches[0].reasons.some((r) => r.includes("(Sat and Sun)")));
});

test("without trainingDays, templates keep their own weekdays", () => {
  const { matches } = generateProgrammes(PROGRAMME_TEMPLATES, answers({ goal: "general_fitness", daysPerWeek: 2 }));
  const starter = matches.find((m) => m.templateKey === "full-body-starter");
  assert.deepEqual(starter.schedule.map((d) => d.weekday), ["mon", "thu"]);
});

test("with trainingDays, the no-fit suggestion asks for more training days", () => {
  const { noFit } = generateProgrammes(
    PROGRAMME_TEMPLATES,
    answers({ equipment: [], daysPerWeek: 2, trainingDays: ["sat", "sun"], sessionMinutes: 30 }),
  );
  assert.ok(noFit.suggestions.some((s) => s.includes("choose 3 training days")));
});

test("the no-fit reason says 'day' for a single training day", () => {
  const { noFit } = generateProgrammes(
    PROGRAMME_TEMPLATES,
    answers({ equipment: [], daysPerWeek: 1, trainingDays: ["sun"], sessionMinutes: 30 }),
  );
  assert.ok(noFit.reasons.some((r) => r.endsWith("more than 1 training day a week.")));
  assert.ok(!noFit.reasons.some((r) => r.includes("1 training days")));
});

test("a saved programme stores trainingDays only when they were chosen", () => {
  const base = {
    user: "665f1c2b9a1e4b0012345678",
    name: "Plan",
    templateKey: "full-body-starter",
    answers: { goal: "lose_fat", experience: "beginner", daysPerWeek: 2, sessionMinutes: 45 },
    schedule: [{ weekday: "sat", title: "A", exercises: [{ exerciseId: 1, name: "Squat", sets: 3, reps: "10", restSeconds: 60 }] }],
  };
  assert.equal(new Programme(base).toJSON().answers.trainingDays, undefined);
  const chosen = new Programme({ ...base, answers: { ...base.answers, trainingDays: ["sat", "sun"] } });
  assert.deepEqual(chosen.toJSON().answers.trainingDays, ["sat", "sun"]);
  const bad = new Programme({ ...base, answers: { ...base.answers, trainingDays: ["someday"] } });
  assert.ok(bad.validateSync().errors["answers.trainingDays.0"]);
});

test("with no templates at all, no-fit still has a suggestion", () => {
  const { noFit } = generateProgrammes([], answers());
  assert.equal(noFit.suggestions.length, 1);
});

test("a saved exercise's swap options only use the user's equipment", () => {
  const goblet = { pattern: "squat", exerciseId: 203, name: "Dumbbell Goblet Squat" };
  assert.deepEqual(alternativesFor(goblet, ["dumbbells"]), [{ exerciseId: 1208, name: "Prisoner Squat" }]);
  assert.deepEqual(
    alternativesFor(goblet, ["barbell", "dumbbells"]).map((a) => a.exerciseId),
    [615, 1208],
  );
});

test("an exercise added by hand has no swap options", () => {
  assert.deepEqual(alternativesFor({ pattern: null, exerciseId: 999, name: "Hammer Curls" }, ["dumbbells"]), []);
});
