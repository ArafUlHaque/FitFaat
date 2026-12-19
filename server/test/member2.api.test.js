// HTTP tests for Member 2 routes (Recipes 4.5 & Habits 4.10).
// Uses in-memory stubs for Mongoose models so the full Express + JWT + controller
// stack runs offline without needing a live MongoDB connection.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { env } from "../src/config/env.js";
import { User } from "../src/modules/users/user.model.js";
import { Recipe } from "../src/modules/recipes/recipe.model.js";
import { DiaryEntry } from "../src/modules/diary/diary.model.js";
import { Habit } from "../src/modules/habits/habit.model.js";

let app;
let recipesStore = [];
let diaryStore = [];
let habitsStore = [];
let idCounter = 1;

const nextId = () => `665f1c2b9a1e4b00123456${String(idCounter++).padStart(2, "0")}`;
const tokenFor = (userId) => `Bearer ${jwt.sign({ sub: userId }, env.jwtSecret)}`;

const USER_A = "665f1c2b9a1e4b0000000001";
const USER_B = "665f1c2b9a1e4b0000000002";

function wrapDoc(store, raw) {
  const doc = {
    ...raw,
    id: raw._id,
    toJSON() {
      const copy = { ...this };
      delete copy._id;
      delete copy.toJSON;
      delete copy.save;
      delete copy.deleteOne;
      return copy;
    },
    async save() {
      const idx = store.findIndex((item) => item._id === this._id);
      if (idx !== -1) store[idx] = this;
      return this;
    },
    async deleteOne() {
      const idx = store.findIndex((item) => item._id === this._id);
      if (idx !== -1) store.splice(idx, 1);
    },
  };
  return doc;
}

const origUserFindById = User.findById;
const origRecipeFind = Recipe.find;
const origRecipeCreate = Recipe.create;
const origRecipeFindOne = Recipe.findOne;
const origDiaryCreate = DiaryEntry.create;
const origHabitFind = Habit.find;
const origHabitCreate = Habit.create;
const origHabitFindOne = Habit.findOne;

before(async () => {
  process.env.NODE_ENV = "test";
  ({ default: app } = await import("../src/app.js"));

  User.findById = async (id) =>
    [USER_A, USER_B].includes(id) ? { id, _id: id, name: id === USER_A ? "User A" : "User B" } : null;

  Recipe.find = (filter) => ({
    sort: async () => recipesStore.filter((r) => r.user === filter.user),
  });
  Recipe.create = async (data) => {
    const doc = wrapDoc(recipesStore, { _id: nextId(), ...data });
    recipesStore.push(doc);
    return doc;
  };
  Recipe.findOne = async (filter) =>
    recipesStore.find((r) => r._id === filter._id && r.user === filter.user) || null;

  DiaryEntry.create = async (data) => {
    const doc = wrapDoc(diaryStore, { _id: nextId(), ...data });
    diaryStore.push(doc);
    return doc;
  };

  Habit.find = (filter) => ({
    sort: async () =>
      habitsStore.filter(
        (h) =>
          h.user === filter.user &&
          (filter.reminderEnabled === undefined || h.reminderEnabled === filter.reminderEnabled),
      ),
  });
  Habit.create = async (data) => {
    const doc = wrapDoc(habitsStore, { logs: [], dismissedReminderDate: null, ...data, _id: nextId() });
    habitsStore.push(doc);
    return doc;
  };
  Habit.findOne = async (filter) =>
    habitsStore.find((h) => h._id === filter._id && h.user === filter.user) || null;
});

after(() => {
  User.findById = origUserFindById;
  Recipe.find = origRecipeFind;
  Recipe.create = origRecipeCreate;
  Recipe.findOne = origRecipeFindOne;
  DiaryEntry.create = origDiaryCreate;
  Habit.find = origHabitFind;
  Habit.create = origHabitCreate;
  Habit.findOne = origHabitFindOne;
});

beforeEach(() => {
  recipesStore = [];
  diaryStore = [];
  habitsStore = [];
});

for (const [method, path] of [
  ["get", "/api/v1/recipes"],
  ["post", "/api/v1/recipes"],
  ["get", "/api/v1/recipes/665f1c2b9a1e4b0012345678"],
  ["put", "/api/v1/recipes/665f1c2b9a1e4b0012345678"],
  ["delete", "/api/v1/recipes/665f1c2b9a1e4b0012345678"],
  ["post", "/api/v1/recipes/665f1c2b9a1e4b0012345678/log"],
  ["get", "/api/v1/habits"],
  ["get", "/api/v1/habits/reminders"],
  ["post", "/api/v1/habits"],
  ["get", "/api/v1/habits/665f1c2b9a1e4b0012345678"],
  ["patch", "/api/v1/habits/665f1c2b9a1e4b0012345678"],
  ["delete", "/api/v1/habits/665f1c2b9a1e4b0012345678"],
  ["post", "/api/v1/habits/665f1c2b9a1e4b0012345678/progress"],
  ["post", "/api/v1/habits/665f1c2b9a1e4b0012345678/dismiss-reminder"],
]) {
  test(`${method.toUpperCase()} ${path} without a token returns 401`, async () => {
    const res = await request(app)[method](path);
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });
}

test("Recipes: full CRUD, diary snapshot immutability, validation, and ownership", async () => {
  const authA = tokenFor(USER_A);
  const authB = tokenFor(USER_B);

  // Create recipe (201)
  const createRes = await request(app)
    .post("/api/v1/recipes")
    .set("Authorization", authA)
    .send({
      name: "Chicken Bowl",
      splitMode: "servings",
      servings: 2,
      ingredients: [{ name: "Chicken", grams: 300, calories: 500, proteinGrams: 90, carbsGrams: 0, fatGrams: 12 }],
    });
  assert.equal(createRes.status, 201);
  const recipeId = createRes.body.data.recipe.id;
  assert.equal(createRes.body.data.recipe.perPortion.calories, 250);

  // Log 1 serving to diary (201)
  const logRes = await request(app)
    .post(`/api/v1/recipes/${recipeId}/log`)
    .set("Authorization", authA)
    .send({ date: "2026-11-16", mealType: "lunch", amount: 1 });
  assert.equal(logRes.status, 201);
  assert.equal(logRes.body.data.entry.calories, 250);

  // Update recipe to higher calories (200) -> past diary snapshot stays 250 kcal
  const updateRes = await request(app)
    .put(`/api/v1/recipes/${recipeId}`)
    .set("Authorization", authA)
    .send({
      name: "Chicken Bowl XL",
      splitMode: "servings",
      servings: 2,
      ingredients: [{ name: "Chicken", grams: 600, calories: 1000, proteinGrams: 180, carbsGrams: 0, fatGrams: 24 }],
    });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.body.data.recipe.perPortion.calories, 500);
  assert.equal(diaryStore[0].calories, 250);

  // User B cannot read, update, log, or delete User A's recipe (404)
  for (const [method, suffix] of [
    ["get", ""],
    ["put", ""],
    ["post", "/log"],
    ["delete", ""],
  ]) {
    const res = await request(app)[method](`/api/v1/recipes/${recipeId}${suffix}`)
      .set("Authorization", authB)
      .send({});
    assert.equal(res.status, 404);
  }

  // User A deletes recipe (200)
  const delRes = await request(app).delete(`/api/v1/recipes/${recipeId}`).set("Authorization", authA);
  assert.equal(delRes.status, 200);
});

test("Habits: CRUD, partial PATCH, repeatDays/time filtering, and ownership", async () => {
  const authA = tokenFor(USER_A);
  const authB = tokenFor(USER_B);

  // Create Mon/Wed/Fri habit with 09:00 reminder
  const createRes = await request(app)
    .post("/api/v1/habits")
    .set("Authorization", authA)
    .send({
      name: "Drink water",
      goalType: "measurable",
      targetValue: 2500,
      unit: "ml",
      repeatDays: ["mon", "wed", "fri"],
      reminderEnabled: true,
      reminderTime: "09:00",
    });
  assert.equal(createRes.status, 201);
  const habitId = createRes.body.data.habit.id;

  // Partial PATCH only updates targetValue without resetting repeatDays or reminderTime
  const patchRes = await request(app)
    .patch(`/api/v1/habits/${habitId}`)
    .set("Authorization", authA)
    .send({ targetValue: 3000 });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.data.habit.name, "Drink water");
  assert.equal(patchRes.body.data.habit.targetValue, 3000);
  assert.deepEqual(patchRes.body.data.habit.repeatDays, ["mon", "wed", "fri"]);
  assert.equal(patchRes.body.data.habit.reminderTime, "09:00");

  // Tuesday (2026-11-17) is not scheduled -> no reminder
  const tueRes = await request(app)
    .get("/api/v1/habits?date=2026-11-17&time=10:00")
    .set("Authorization", authA);
  assert.equal(tueRes.status, 200);
  assert.equal(tueRes.body.data.habits[0].today.status, "not_scheduled");
  assert.equal(tueRes.body.data.reminders.length, 0);

  // Monday (2026-11-16) at 08:00 -> reminder not due yet; at 09:30 -> reminder due
  const monEarly = await request(app)
    .get("/api/v1/habits?date=2026-11-16&time=08:00")
    .set("Authorization", authA);
  assert.equal(monEarly.body.data.reminders.length, 0);

  const monDue = await request(app)
    .get("/api/v1/habits?date=2026-11-16&time=09:30")
    .set("Authorization", authA);
  assert.equal(monDue.body.data.reminders.length, 1);

  // Record progress via delta (+1500 ml)
  const progRes = await request(app)
    .post(`/api/v1/habits/${habitId}/progress`)
    .set("Authorization", authA)
    .send({ date: "2026-11-16", delta: 1500 });
  assert.equal(progRes.status, 200);
  assert.equal(progRes.body.data.habit.today.value, 1500);
  assert.equal(progRes.body.data.habit.today.status, "in_progress");

  // User B cannot access, patch, log progress, dismiss, or delete User A's habit (404)
  for (const [method, suffix] of [
    ["get", ""],
    ["patch", ""],
    ["post", "/progress"],
    ["post", "/dismiss-reminder"],
    ["delete", ""],
  ]) {
    const res = await request(app)[method](`/api/v1/habits/${habitId}${suffix}`)
      .set("Authorization", authB)
      .send({ value: 1 });
    assert.equal(res.status, 404);
  }
});

test("Habits: a goal change keeps earlier days, logging before the start moves it back, and future days are refused", async () => {
  const authA = tokenFor(USER_A);

  const createRes = await request(app)
    .post("/api/v1/habits")
    .set("Authorization", authA)
    .send({ name: "Drink water", goalType: "measurable", targetValue: 2500, unit: "ml", startDate: "2026-11-05", quickAddAmount: 330 });
  assert.equal(createRes.status, 201);
  const habitId = createRes.body.data.habit.id;
  assert.equal(createRes.body.data.habit.startDate, "2026-11-05");
  assert.equal(createRes.body.data.habit.quickAddAmount, 330);

  // Met the 2,500 ml goal on 5 Nov, then raised it to 3,000 ml from 10 Nov
  await request(app).post(`/api/v1/habits/${habitId}/progress`).set("Authorization", authA).send({ date: "2026-11-05", value: 2500 });
  const patchRes = await request(app)
    .patch(`/api/v1/habits/${habitId}`)
    .set("Authorization", authA)
    .send({ targetValue: 3000, date: "2026-11-10" });
  assert.equal(patchRes.status, 200);

  const historyRes = await request(app).get(`/api/v1/habits/${habitId}?date=2026-11-10&days=7`).set("Authorization", authA);
  const cells = historyRes.body.data.history.cells;
  assert.equal(cells.find((c) => c.date === "2026-11-05").state, "met");
  assert.equal(cells.find((c) => c.date === "2026-11-04").state, "not_started");
  assert.equal(cells.find((c) => c.date === "2026-11-10").targetValue, 3000);

  // Logging 3 Nov, before the start date, moves the start back to 3 Nov
  const backfill = await request(app)
    .post(`/api/v1/habits/${habitId}/progress`)
    .set("Authorization", authA)
    .send({ date: "2026-11-03", value: 2000 });
  assert.equal(backfill.status, 200);
  assert.equal(backfill.body.data.habit.startDate, "2026-11-03");

  // A day far in the future is refused
  const future = await request(app)
    .post(`/api/v1/habits/${habitId}/progress`)
    .set("Authorization", authA)
    .send({ date: "2099-01-01", value: 1 });
  assert.equal(future.status, 400);
  assert.ok(future.body.error.details.date);
});

test("Habits: a save that clashes with another one is retried, and gives a 409 if it keeps clashing", async () => {
  const authA = tokenFor(USER_A);
  const createRes = await request(app)
    .post("/api/v1/habits")
    .set("Authorization", authA)
    .send({ name: "Lights out", startDate: "2026-11-01" });
  const habitId = createRes.body.data.habit.id;
  const doc = habitsStore.find((h) => h._id === habitId);
  const realSave = doc.save;
  const clash = () => new mongoose.Error.VersionError({ _doc: { _id: habitId } }, 1, ["logs"]);

  // Clashes once, then saves: the request still succeeds
  let clashes = 1;
  doc.save = async function save() {
    if (clashes-- > 0) throw clash();
    return realSave.call(this);
  };
  const retried = await request(app)
    .post(`/api/v1/habits/${habitId}/progress`)
    .set("Authorization", authA)
    .send({ date: "2026-11-02", value: 1 });
  assert.equal(retried.status, 200);
  assert.equal(retried.body.data.habit.today.value, 1);

  // Clashes every time: a clear 409, not a 500
  doc.save = async () => {
    throw clash();
  };
  const conflict = await request(app)
    .post(`/api/v1/habits/${habitId}/progress`)
    .set("Authorization", authA)
    .send({ date: "2026-11-03", value: 1 });
  assert.equal(conflict.status, 409);
});
