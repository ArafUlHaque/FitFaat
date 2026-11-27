// HTTP tests for the Member 1 routes. They never reach MongoDB, and wger is
// replaced by a fake `fetch`, so they run offline.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";

let app;
let clearFiltersCache;
const realFetch = globalThis.fetch;
let fakeWger; // (url) => Response, set by each test

before(async () => {
  process.env.NODE_ENV = "test";
  ({ default: app } = await import("../src/app.js"));
  ({ clearFiltersCache } = await import("../src/modules/exercises/exercise.controller.js"));
  globalThis.fetch = async (url) => fakeWger(new URL(url));
});

after(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  clearFiltersCache();
  fakeWger = () => {
    throw new Error("wger should not be called in this test");
  };
});

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const squat = {
  id: 615,
  category: { name: "Legs" },
  muscles: [{ name: "Quadriceps femoris", name_en: "Quads" }],
  equipment: [{ name: "Barbell" }],
  images: [],
  videos: [],
  translations: [{ language: 2, name: "Squats", description: "<p>Squat down.</p>" }],
};

test("GET /exercises passes filters to wger and returns summaries", async () => {
  let calledWith;
  fakeWger = (url) => {
    calledWith = url;
    return json({ count: 41, results: [squat] });
  };

  const res = await request(app).get("/api/v1/exercises?search=squat&muscle=10&page=3&limit=20");
  assert.equal(res.status, 200);
  assert.equal(calledWith.pathname, "/api/v2/exerciseinfo/");
  assert.equal(calledWith.searchParams.get("name__search"), "squat");
  assert.equal(calledWith.searchParams.get("muscles"), "10");
  assert.equal(calledWith.searchParams.get("offset"), "40");
  assert.deepEqual(res.body.data.exercises[0].muscles, ["Quads"]);
  assert.equal(res.body.data.totalPages, 3);
});

test("GET /exercises with an invalid filter returns 400 without calling wger", async () => {
  const res = await request(app).get("/api/v1/exercises?muscle=chest");
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.muscle);
});

test("when wger is down, the API returns 503 with a helpful message", async () => {
  fakeWger = () => {
    throw new TypeError("fetch failed");
  };
  const res = await request(app).get("/api/v1/exercises");
  assert.equal(res.status, 503);
  assert.match(res.body.error.message, /unavailable/);
});

test("when wger returns a server error, the API returns 503", async () => {
  fakeWger = () => json({ detail: "boom" }, 500);
  const res = await request(app).get("/api/v1/exercises/filters");
  assert.equal(res.status, 503);
});

test("when wger returns a 200 page that isn't JSON, the API returns 503, not 500", async () => {
  fakeWger = () => new Response("<html>Maintenance</html>", { status: 200, headers: { "Content-Type": "text/html" } });
  const res = await request(app).get("/api/v1/exercises/filters");
  assert.equal(res.status, 503);
  assert.match(res.body.error.message, /unavailable/);
});

test("filter lists are cached, and still served when wger goes down", async () => {
  let calls = 0;
  fakeWger = (url) => {
    calls++;
    return url.pathname.includes("/muscle/")
      ? json({ results: [{ id: 10, name: "Quadriceps femoris", name_en: "Quads" }] })
      : json({ results: [{ id: 3, name: "Dumbbell" }] });
  };
  const first = await request(app).get("/api/v1/exercises/filters");
  assert.equal(first.status, 200);
  assert.equal(calls, 2); // one call for muscles, one for equipment

  const second = await request(app).get("/api/v1/exercises/filters");
  assert.deepEqual(second.body.data, first.body.data);
  assert.equal(calls, 2); // served from the cache

  fakeWger = () => {
    throw new TypeError("fetch failed");
  };
  const third = await request(app).get("/api/v1/exercises/filters");
  assert.equal(third.status, 200);
  assert.deepEqual(third.body.data.muscles, [{ id: 10, name: "Quads" }]);
});

test("a malformed programme id says 'Invalid id', not MongoDB's '_id'", async () => {
  const { env } = await import("../src/config/env.js");
  const { User } = await import("../src/modules/users/user.model.js");
  const realFindById = User.findById;
  User.findById = async (id) => ({ _id: id, id });
  try {
    const token = jwt.sign({ sub: "665f1c2b9a1e4b0012345678" }, env.jwtSecret);
    const res = await request(app).get("/api/v1/programmes/abc").set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, "Invalid id");
  } finally {
    User.findById = realFindById;
  }
});

test("login with an unknown email gives the same 401 as a wrong password", async () => {
  const { User } = await import("../src/modules/users/user.model.js");
  const realFindOne = User.findOne;
  User.findOne = () => ({ select: async () => null });
  try {
    const res = await request(app).post("/api/v1/auth/login").send({ email: "nobody@example.com", password: "whatever1" });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, "Email or password is incorrect");
  } finally {
    User.findOne = realFindOne;
  }
});

test("GET /exercises/:id returns the detail", async () => {
  fakeWger = (url) => {
    assert.equal(url.pathname, "/api/v2/exerciseinfo/615/");
    return json(squat);
  };
  const res = await request(app).get("/api/v1/exercises/615");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.exercise.instructions, ["Squat down."]);
});

test("GET /exercises/:id for an unknown exercise returns 404", async () => {
  fakeWger = () => json({ detail: "Not found." }, 404);
  const res = await request(app).get("/api/v1/exercises/999999");
  assert.equal(res.status, 404);
});

test("GET /exercises/:id with a non-number id returns 400", async () => {
  const res = await request(app).get("/api/v1/exercises/abc");
  assert.equal(res.status, 400);
});

for (const [method, path] of [
  ["get", "/api/v1/favourites"],
  ["post", "/api/v1/favourites"],
  ["delete", "/api/v1/favourites/615"],
  ["get", "/api/v1/programmes"],
  ["post", "/api/v1/programmes"],
  ["get", "/api/v1/programmes/665f1c2b9a1e4b0012345678"],
  ["patch", "/api/v1/programmes/665f1c2b9a1e4b0012345678"],
  ["delete", "/api/v1/programmes/665f1c2b9a1e4b0012345678"],
]) {
  test(`${method.toUpperCase()} ${path} without a token returns 401`, async () => {
    const res = await request(app)[method](path);
    assert.equal(res.status, 401);
  });
}

test("POST /programmes/generate with invalid answers returns 400", async () => {
  const res = await request(app).post("/api/v1/programmes/generate").send({ goal: "fly" });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.goal);
  assert.ok(res.body.error.details.daysPerWeek);
});
