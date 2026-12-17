// HTTP tests for 4.9 Meal scheduling and shopping list (Member 2).
// Like member2.api.test.js, the Mongoose models are swapped for small in-memory stores,
// so the real Express routes, JWT check, validation and controllers run without MongoDB.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";
import { env } from "../src/config/env.js";
import { User } from "../src/modules/users/user.model.js";
import { Recipe } from "../src/modules/recipes/recipe.model.js";
import { DiaryEntry } from "../src/modules/diary/diary.model.js";
import { NutritionTarget, PlannedMeal, ShoppingList } from "../src/modules/meal-plans/mealPlan.model.js";
import { addDays, PLAN_AHEAD_DAYS, shoppingListName } from "../src/modules/meal-plans/mealPlan.rules.js";
import { todayLocalISO } from "../src/modules/habits/habit.rules.js";

// Planning only accepts today to 4 weeks ahead, so the tests use dates relative to today.
const TODAY = todayLocalISO();
const D1 = addDays(TODAY, 1);
const D2 = addDays(TODAY, 2);
const D3 = addDays(TODAY, 3);

const USER_A = "665f1c2b9a1e4b0000000001";
const USER_B = "665f1c2b9a1e4b0000000002";
const tokenFor = (userId) => `Bearer ${jwt.sign({ sub: userId }, env.jwtSecret)}`;
const A = tokenFor(USER_A);
const B = tokenFor(USER_B);

let idCounter = 1;
const nextId = () => `665f1c2b9a1e4b11${String(idCounter++).padStart(8, "0")}`;

// ---------- A tiny in-memory stand-in for a Mongoose model ----------

function matches(doc, filter) {
  return Object.entries(filter).every(([key, condition]) => {
    const actual = doc[key] === null || doc[key] === undefined ? doc[key] : String(doc[key]);
    if (condition && typeof condition === "object" && !Array.isArray(condition)) {
      if ("$in" in condition) return condition.$in.map(String).includes(actual);
      if ("$gte" in condition || "$lte" in condition) {
        return (!condition.$gte || actual >= condition.$gte) && (!condition.$lte || actual <= condition.$lte);
      }
    }
    return actual === String(condition);
  });
}

function makeStore(Model) {
  const store = { docs: [] };
  const originals = {};

  function wrap(raw) {
    const doc = {
      ...raw,
      toJSON() {
        const { toJSON, save, deleteOne, _id, ...rest } = this;
        const copy = structuredClone(rest);
        if (Array.isArray(copy.items)) {
          copy.items = copy.items.map(({ _id: itemId, ...item }) => ({ id: String(itemId), ...item }));
        }
        return { id: String(_id), ...copy };
      },
      async save() {
        if (Array.isArray(this.items)) this.items = this.items.map((i) => ({ _id: i._id ?? nextId(), ...i }));
        return this;
      },
      async deleteOne() {
        store.docs = store.docs.filter((d) => d !== this);
      },
    };
    Object.defineProperty(doc, "id", { get: () => String(doc._id), enumerable: false });
    return doc;
  }

  const query = (result) => {
    const q = { sort: () => q, select: () => q, then: (ok, fail) => Promise.resolve(result()).then(ok, fail) };
    return q;
  };

  const fake = {
    find: (filter) => query(() => store.docs.filter((d) => matches(d, filter))),
    findOne: async (filter) => store.docs.find((d) => matches(d, filter)) ?? null,
    create: async (data) => {
      const doc = wrap({ _id: nextId(), ...structuredClone(data) });
      await doc.save();
      store.docs.push(doc);
      return doc;
    },
    findOneAndUpdate: async (filter, update) => {
      let doc = store.docs.find((d) => matches(d, filter));
      if (!doc) {
        doc = wrap({ _id: nextId(), ...filter });
        store.docs.push(doc);
      }
      Object.assign(doc, update.$set);
      return doc;
    },
    deleteOne: async (filter) => {
      store.docs = store.docs.filter((d) => !matches(d, filter));
    },
  };

  store.install = () => {
    for (const key of Object.keys(fake)) {
      originals[key] = Model[key];
      Model[key] = fake[key];
    }
  };
  store.restore = () => Object.assign(Model, originals);
  store.add = (data) => fake.create(data);
  return store;
}

const stores = {
  recipes: makeStore(Recipe),
  diary: makeStore(DiaryEntry),
  meals: makeStore(PlannedMeal),
  targets: makeStore(NutritionTarget),
  lists: makeStore(ShoppingList),
};

let app;
let origUserFindById;
let curry;
let stew;

before(async () => {
  ({ default: app } = await import("../src/app.js"));
  origUserFindById = User.findById;
  User.findById = async (id) => ([USER_A, USER_B].includes(id) ? { id, _id: id } : null);
  Object.values(stores).forEach((s) => s.install());
});

after(() => {
  User.findById = origUserFindById;
  Object.values(stores).forEach((s) => s.restore());
});

beforeEach(async () => {
  Object.values(stores).forEach((s) => {
    s.docs = [];
  });
  curry = await stores.recipes.add({
    user: USER_A,
    name: "Chicken curry",
    splitMode: "servings",
    servings: 4,
    cookedWeightGrams: null,
    ingredients: [
      { name: "Chicken breast", grams: 600, calories: 660, proteinGrams: 138, carbsGrams: 0, fatGrams: 7.2 },
      { name: "Rice", grams: 300, calories: 1080, proteinGrams: 21, carbsGrams: 237, fatGrams: 1.8 },
    ],
  });
  stew = await stores.recipes.add({
    user: USER_A,
    name: "Lentil stew",
    splitMode: "cooked_weight",
    servings: null,
    cookedWeightGrams: 1000,
    ingredients: [{ name: "Lentils", grams: 400, calories: 1400, proteinGrams: 100, carbsGrams: 240, fatGrams: 4 }],
  });
});

const api = () => request(app);
const plan = (token, query = `from=${D1}&days=7`) => api().get(`/api/v1/meal-plans?${query}`).set("Authorization", token);
const addMeal = (token, body) => api().post("/api/v1/meal-plans/items").set("Authorization", token).send(body);

for (const [method, path] of [
  ["get", "/api/v1/meal-plans"],
  ["post", "/api/v1/meal-plans/items"],
  ["put", "/api/v1/meal-plans/targets"],
  ["get", "/api/v1/meal-plans/shopping-lists"],
]) {
  test(`${method.toUpperCase()} ${path} without a token returns 401`, async () => {
    const res = await api()[method](path);
    assert.equal(res.status, 401);
  });
}

test("schedule a recipe and a custom food, then change the portion: totals follow", async () => {
  const lunch = await addMeal(A, { date: D1, mealType: "lunch", recipeId: curry.id });
  assert.equal(lunch.status, 201);
  assert.equal(lunch.body.data.meal.amount, 1, "a servings recipe defaults to 1 serving");
  assert.equal(lunch.body.data.meal.nutrition.calories, 435);

  const snack = await addMeal(A, {
    date: D1,
    mealType: "snack",
    food: { name: "Banana", grams: 120, calories: 107, proteinGrams: 1.3, carbsGrams: 27.4, fatGrams: 0.4 },
  });
  assert.equal(snack.status, 201);
  assert.equal(snack.body.data.meal.portionUnit, "g");

  let res = await plan(A);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.days.length, 7);
  assert.equal(res.body.data.to, addDays(D1, 6));
  assert.equal(res.body.data.days[0].totals.calories, 542);
  assert.equal(res.body.data.days[0].meals.lunch.length, 1);

  const resized = await api()
    .patch(`/api/v1/meal-plans/items/${lunch.body.data.meal.id}`)
    .set("Authorization", A)
    .send({ amount: 2 });
  assert.equal(resized.status, 200);
  assert.equal(resized.body.data.meal.nutrition.calories, 870);

  res = await plan(A);
  assert.equal(res.body.data.days[0].totals.calories, 977);
  assert.equal(res.body.data.summary.mealCount, 2);
});

test("replace a planned meal with another recipe, and move it to another day", async () => {
  const meal = (await addMeal(A, { date: D1, mealType: "dinner", recipeId: curry.id })).body.data.meal;

  const noGrams = await api().patch(`/api/v1/meal-plans/items/${meal.id}`).set("Authorization", A).send({ recipeId: stew.id });
  assert.equal(noGrams.status, 400, "a cooked-weight recipe needs grams");
  assert.ok(noGrams.body.error.details.amount);

  const replaced = await api()
    .patch(`/api/v1/meal-plans/items/${meal.id}`)
    .set("Authorization", A)
    .send({ recipeId: stew.id, amount: 300, date: D2 });
  assert.equal(replaced.status, 200);
  assert.equal(replaced.body.data.meal.name, "Lentil stew");
  assert.equal(replaced.body.data.meal.portionUnit, "g");
  assert.equal(replaced.body.data.meal.date, D2);
  assert.equal(replaced.body.data.meal.nutrition.calories, 420);
});

test("meals can only be planned from today up to 4 weeks ahead", async () => {
  const last = addDays(TODAY, PLAN_AHEAD_DAYS);
  assert.equal((await addMeal(A, { date: TODAY, mealType: "lunch", recipeId: curry.id })).status, 201);
  assert.equal((await addMeal(A, { date: last, mealType: "lunch", recipeId: curry.id })).status, 201);

  for (const date of [addDays(TODAY, -1), addDays(last, 1)]) {
    const res = await addMeal(A, { date, mealType: "lunch", recipeId: curry.id });
    assert.equal(res.status, 400, date);
    assert.match(res.body.error.details.date, date < TODAY ? /from today/ : /4 weeks ahead/);
  }

  // A meal already on a past day can't be moved into the past or too far ahead,
  // but it can still be resized and logged.
  const meal = (await addMeal(A, { date: D1, mealType: "dinner", recipeId: curry.id })).body.data.meal;
  stores.meals.docs.find((doc) => String(doc._id) === meal.id).date = addDays(TODAY, -2);
  const edit = (body) => api().patch(`/api/v1/meal-plans/items/${meal.id}`).set("Authorization", A).send(body);
  assert.equal((await edit({ date: addDays(TODAY, -1) })).status, 400);
  assert.equal((await edit({ date: addDays(last, 1) })).status, 400);
  assert.equal((await edit({ amount: 2 })).status, 200);
  const logged = await api().post(`/api/v1/meal-plans/items/${meal.id}/log`).set("Authorization", A).send({});
  assert.equal(logged.status, 201);
  assert.equal(logged.body.data.entry.date, addDays(TODAY, -2));

  // Past weeks can still be viewed.
  assert.equal((await plan(A, `from=${addDays(TODAY, -14)}`)).status, 200);
});

test("invalid plans are rejected with field errors", async () => {
  const cases = [
    [{ date: "2026-02-30", mealType: "lunch", recipeId: curry.id }, "date"],
    [{ date: D1, mealType: "brunch", recipeId: curry.id }, "mealType"],
    [{ date: D1, mealType: "lunch" }, "source"],
    [{ date: D1, mealType: "lunch", recipeId: curry.id, food: { name: "x" } }, "source"],
    [{ date: D1, mealType: "lunch", recipeId: curry.id, amount: 0 }, "amount"],
    [{ date: D1, mealType: "lunch", recipeId: stew.id, amount: 0.5 }, "amount"],
    [{ date: D1, mealType: "lunch", food: { name: "Oil", grams: 10, calories: 90, fatGrams: 15 } }, "food.grams"],
    [{ date: D1, mealType: "lunch", food: { name: "", grams: 10, calories: -1 } }, "food.calories"],
  ];
  for (const [body, field] of cases) {
    const res = await addMeal(A, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.ok(res.body.error.details[field], `expected an error on ${field} for ${JSON.stringify(body)}`);
  }

  const badQuery = await plan(A, "from=tomorrow&days=40");
  assert.equal(badQuery.status, 400);
  assert.ok(badQuery.body.error.details.from && badQuery.body.error.details.days);
});

test("another user's recipes, meals and lists are invisible", async () => {
  const notMine = await addMeal(B, { date: D1, mealType: "lunch", recipeId: curry.id });
  assert.equal(notMine.status, 404, "B can't plan A's recipe");

  const meal = (await addMeal(A, { date: D1, mealType: "lunch", recipeId: curry.id })).body.data.meal;
  for (const req of [
    api().patch(`/api/v1/meal-plans/items/${meal.id}`).send({ amount: 2 }),
    api().delete(`/api/v1/meal-plans/items/${meal.id}`),
    api().post(`/api/v1/meal-plans/items/${meal.id}/log`),
  ]) {
    assert.equal((await req.set("Authorization", B)).status, 404);
  }
  assert.equal((await plan(B)).body.data.summary.mealCount, 0);

  const steal = await api().post("/api/v1/meal-plans/shopping-lists").set("Authorization", B).send({ plannedMealIds: [meal.id] });
  assert.equal(steal.status, 404);

  const list = (await api().post("/api/v1/meal-plans/shopping-lists").set("Authorization", A).send({ plannedMealIds: [meal.id] })).body.data.list;
  assert.equal((await api().get(`/api/v1/meal-plans/shopping-lists/${list.id}`).set("Authorization", B)).status, 404);
  assert.equal((await api().get("/api/v1/meal-plans/shopping-lists").set("Authorization", B)).body.data.lists.length, 0);

  assert.equal((await api().patch("/api/v1/meal-plans/items/abc").set("Authorization", A).send({ amount: 1 })).status, 400);
});

test("planned food only reaches the diary when logged, once, as a snapshot", async () => {
  const meal = (await addMeal(A, { date: D1, mealType: "dinner", recipeId: curry.id, amount: 1.5 })).body.data.meal;
  assert.equal(stores.diary.docs.length, 0, "planning does not log anything");

  const logged = await api().post(`/api/v1/meal-plans/items/${meal.id}/log`).set("Authorization", A).send({});
  assert.equal(logged.status, 201);
  assert.equal(logged.body.data.entry.sourceType, "planned");
  assert.equal(logged.body.data.entry.date, D1);
  assert.equal(logged.body.data.entry.mealType, "dinner");
  assert.equal(logged.body.data.entry.calories, 653);
  assert.equal(logged.body.data.entry.portions, 1.5);
  assert.ok(logged.body.data.meal.diaryEntryId);

  const twice = await api().post(`/api/v1/meal-plans/items/${meal.id}/log`).set("Authorization", A).send({});
  assert.equal(twice.status, 409);

  // Resizing the planned meal afterwards leaves the diary entry alone.
  await api().patch(`/api/v1/meal-plans/items/${meal.id}`).set("Authorization", A).send({ amount: 3 });
  assert.equal(stores.diary.docs[0].calories, 653);

  // If the diary entry is deleted, the planned meal can be logged again.
  stores.diary.docs = [];
  const res = await plan(A);
  assert.equal(res.body.data.days[0].meals.dinner[0].diaryEntryId, null);
  const again = await api().post(`/api/v1/meal-plans/items/${meal.id}/log`).set("Authorization", A).send({ date: D2, mealType: "lunch" });
  assert.equal(again.status, 201);
  assert.equal(again.body.data.entry.date, D2);
  assert.equal(again.body.data.entry.mealType, "lunch");
});

test("targets: save, compare with planned days, clear", async () => {
  assert.equal((await api().get("/api/v1/meal-plans/targets").set("Authorization", A)).body.data.targets, null);

  const bad = await api().put("/api/v1/meal-plans/targets").set("Authorization", A).send({ calories: 100, proteinGrams: -5 });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.error.details.calories && bad.body.error.details.proteinGrams);

  const saved = await api().put("/api/v1/meal-plans/targets").set("Authorization", A).send({ calories: 2000, proteinGrams: 120, carbsGrams: "" });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.targets.carbsGrams, null);

  await addMeal(A, { date: D1, mealType: "lunch", recipeId: curry.id, amount: 4 });
  const res = await plan(A);
  const vs = res.body.data.days[0].vsTargets;
  assert.equal(vs.calories.planned, 1740);
  assert.equal(vs.calories.status, "under");
  assert.equal(vs.proteinGrams.status, "over");
  assert.equal(vs.carbsGrams, undefined);
  assert.equal(res.body.data.days[1].vsTargets, null, "empty days are not compared");

  assert.equal((await api().delete("/api/v1/meal-plans/targets").set("Authorization", A)).status, 200);
  assert.equal((await plan(A)).body.data.targets, null);
});

test("shopping list: generated from selected meals, then edited and deleted", async () => {
  const m1 = (await addMeal(A, { date: D1, mealType: "dinner", recipeId: curry.id, amount: 2 })).body.data.meal;
  const m2 = (await addMeal(A, { date: D3, mealType: "lunch", food: { name: "rice", grams: 100, calories: 360, carbsGrams: 79 } })).body.data.meal;
  await addMeal(A, { date: D2, mealType: "lunch", recipeId: stew.id, amount: 250 }); // not selected

  const empty = await api().post("/api/v1/meal-plans/shopping-lists").set("Authorization", A).send({ plannedMealIds: [] });
  assert.equal(empty.status, 400);

  const created = await api().post("/api/v1/meal-plans/shopping-lists").set("Authorization", A).send({ plannedMealIds: [m1.id, m2.id] });
  assert.equal(created.status, 201);
  const list = created.body.data.list;
  assert.equal(list.name, shoppingListName(D1, D3)); // format itself is checked in the rules tests
  assert.deepEqual(list.items.map((i) => [i.name, i.grams]), [
    ["Chicken breast", 300],
    ["Rice", 250],
  ]);
  assert.ok(!list.items.some((i) => i.name === "Lentils"), "unselected meals are left out");

  const rice = list.items.find((i) => i.name === "Rice");
  const edited = await api()
    .put(`/api/v1/meal-plans/shopping-lists/${list.id}`)
    .set("Authorization", A)
    .send({
      name: "Weekend shop",
      items: [
        { id: rice.id, name: "Basmati rice", grams: 500, checked: true },
        { name: "Kitchen roll", grams: null },
      ],
    });
  assert.equal(edited.status, 200);
  const saved = edited.body.data.list;
  assert.equal(saved.name, "Weekend shop");
  assert.equal(saved.itemCount, 2);
  assert.equal(saved.checkedCount, 1);
  assert.equal(saved.items[0].source, "plan");
  assert.deepEqual(saved.items[0].forMeals, ["Chicken curry", "rice"]);
  assert.equal(saved.items[1].source, "manual");

  const badEdit = await api()
    .put(`/api/v1/meal-plans/shopping-lists/${list.id}`)
    .set("Authorization", A)
    .send({ name: "", items: [{ name: "Milk", grams: -1 }] });
  assert.equal(badEdit.status, 400);
  assert.ok(badEdit.body.error.details.name && badEdit.body.error.details["items[0].grams"]);

  assert.equal((await api().get("/api/v1/meal-plans/shopping-lists").set("Authorization", A)).body.data.lists.length, 1);
  assert.equal((await api().delete(`/api/v1/meal-plans/shopping-lists/${list.id}`).set("Authorization", A)).status, 200);
  assert.equal((await api().get(`/api/v1/meal-plans/shopping-lists/${list.id}`).set("Authorization", A)).status, 404);
});
