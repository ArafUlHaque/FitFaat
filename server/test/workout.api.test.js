// HTTP tests for the workout session routes (4.4). They never reach MongoDB:
// the model's database calls are replaced with stubs, and wger with a fake fetch.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";

const ME = "665f1c2b9a1e4b0012345678";
const SESSION_ID = "665f1c2b9a1e4b00aaaaaaaa";
const PROGRAMME_ID = "665f1c2b9a1e4b00bbbbbbbb";

let app;
let env;
let User;
let WorkoutSession;
let Programme;
const real = {};
const realFetch = globalThis.fetch;

let stored; // the session findOne "loads" for its owner, or null
let previous; // an older finished session, used for "last time"
let openSession; // an unfinished session that blocks starting another
let saves; // how many times save() was called
let queries; // every findOne filter, to check ownership

// A stand-in for a Mongoose query: chainable, and awaitable.
function fakeQuery(value) {
  const query = {
    sort: () => query,
    select: () => query,
    lean: () => query,
    collation: () => query,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return query;
}

// Replaces WorkoutSession.findOne: answers like the database would for ME.
function fakeFindOne(filter) {
  queries.push(filter);
  if (filter.status === "in_progress") return fakeQuery(openSession); // "is another one open?"
  if (filter.status === "completed") {
    // the "last time" lookups
    return fakeQuery(previous && String(filter.user) === ME ? previous : null);
  }
  const owned = stored && String(filter.user) === ME && String(filter._id) === String(stored._id);
  return fakeQuery(owned ? stored : null);
}

before(async () => {
  ({ default: app } = await import("../src/app.js"));
  ({ env } = await import("../src/config/env.js"));
  ({ User } = await import("../src/modules/users/user.model.js"));
  ({ WorkoutSession } = await import("../src/modules/workouts/workout.model.js"));
  ({ Programme } = await import("../src/modules/programmes/programme.model.js"));

  real.findById = User.findById;
  real.findOne = WorkoutSession.findOne;
  real.save = WorkoutSession.prototype.save;
  real.programmeFindOne = Programme.findOne;

  User.findById = async (id) => ({ _id: id, id: String(id) });

  WorkoutSession.findOne = fakeFindOne;

  WorkoutSession.prototype.save = async function save() {
    saves++;
    return this;
  };
});

after(() => {
  User.findById = real.findById;
  WorkoutSession.findOne = real.findOne;
  WorkoutSession.prototype.save = real.save;
  Programme.findOne = real.programmeFindOne;
  globalThis.fetch = realFetch;
});

const set = (weightKg, reps, done, effort = "good") => ({ weightKg, reps, effort, done });

function liveSession(overrides = {}) {
  return new WorkoutSession({
    _id: SESSION_ID,
    user: ME,
    name: "Push day",
    date: "2026-12-09",
    startedAt: new Date(Date.now() - 47 * 60 * 1000),
    exercises: [
      {
        exerciseId: 192,
        name: "Bench press",
        muscles: ["Chest"],
        plan: { sets: 3, reps: "8-10", restSeconds: 90 },
        sets: [set(62.5, 8, true), set(62.5, 7, true), { weightKg: 62.5, reps: 8, effort: null, done: false }],
      },
    ],
    ...overrides,
  });
}

beforeEach(() => {
  stored = liveSession();
  previous = null;
  openSession = null;
  saves = 0;
  queries = [];
  globalThis.fetch = async () => {
    throw new Error("wger should not be called in this test");
  };
  Programme.findOne = async () => null;
});

const token = (userId = ME) => `Bearer ${jwt.sign({ sub: userId }, env.jwtSecret)}`;
const setPath = (i) => {
  const exercise = stored.exercises[0];
  return `/api/v1/workouts/${SESSION_ID}/exercises/${exercise.id}/sets/${exercise.sets[i].id}`;
};

// ---------- Authentication and ownership ----------

for (const [method, path] of [
  ["get", "/api/v1/workouts/summary"],
  ["get", "/api/v1/workouts"],
  ["post", "/api/v1/workouts"],
  ["get", `/api/v1/workouts/${SESSION_ID}`],
  ["patch", `/api/v1/workouts/${SESSION_ID}`],
  ["delete", `/api/v1/workouts/${SESSION_ID}`],
  ["post", `/api/v1/workouts/${SESSION_ID}/finish`],
  ["post", `/api/v1/workouts/${SESSION_ID}/reopen`],
  ["post", `/api/v1/workouts/${SESSION_ID}/exercises`],
]) {
  test(`${method.toUpperCase()} ${path} without a token returns 401`, async () => {
    const res = await request(app)[method](path);
    assert.equal(res.status, 401);
  });
}

test("another user's session looks missing (404), and the query is scoped to the signed-in user", async () => {
  const someoneElse = "665f1c2b9a1e4b00cccccccc";
  const res = await request(app).get(`/api/v1/workouts/${SESSION_ID}`).set("Authorization", token(someoneElse));
  assert.equal(res.status, 404);
  assert.equal(String(queries[0].user), someoneElse);
});

test("a malformed session id says 'Invalid id'", async () => {
  WorkoutSession.findOne = real.findOne; // let Mongoose cast the id for real
  try {
    const res = await request(app).get("/api/v1/workouts/abc").set("Authorization", token());
    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, "Invalid id");
  } finally {
    WorkoutSession.findOne = fakeFindOne;
  }
});

// ---------- Starting ----------

test("starting while another workout is unfinished returns 409 with its id", async () => {
  openSession = { id: SESSION_ID, name: "Leg day" };
  const res = await request(app).post("/api/v1/workouts").set("Authorization", token()).send({});
  assert.equal(res.status, 409);
  assert.equal(res.body.error.details.sessionId, SESSION_ID);
});

test("starting from someone else's programme returns 404", async () => {
  let programmeFilter;
  Programme.findOne = async (filter) => {
    programmeFilter = filter;
    return null;
  };
  const res = await request(app)
    .post("/api/v1/workouts")
    .set("Authorization", token())
    .send({ programmeId: PROGRAMME_ID, weekday: "mon", date: "2026-12-07" });
  assert.equal(res.status, 404);
  assert.equal(String(programmeFilter.user), ME);
});

test("starting from a programme copies the day's plan and still works when wger is down", async () => {
  Programme.findOne = async () => ({
    _id: PROGRAMME_ID,
    name: "Upper / lower",
    schedule: [
      {
        weekday: "mon",
        title: "Upper A",
        exercises: [{ exerciseId: 192, name: "Bench press", sets: 3, reps: "8-10", restSeconds: 90 }],
      },
    ],
  });
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed"); // wger is down
  };
  const res = await request(app)
    .post("/api/v1/workouts")
    .set("Authorization", token())
    .send({ programmeId: PROGRAMME_ID, weekday: "mon", date: "2026-12-07" });

  assert.equal(res.status, 201);
  const { session } = res.body.data;
  assert.equal(session.name, "Upper A");
  assert.equal(session.status, "in_progress");
  assert.deepEqual(session.exercises[0].plan, { sets: 3, reps: "8-10", restSeconds: 90 });
  assert.equal(session.exercises[0].sets.length, 3); // the planned 3 sets, ready to fill in
  assert.deepEqual(session.exercises[0].muscles, []);
  assert.equal(session.user, ME); // owner comes from the token
});

test("a programme day the programme doesn't have returns 400", async () => {
  Programme.findOne = async () => ({ _id: PROGRAMME_ID, name: "Upper / lower", schedule: [] });
  const res = await request(app)
    .post("/api/v1/workouts")
    .set("Authorization", token())
    .send({ programmeId: PROGRAMME_ID, weekday: "sun" });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.weekday);
});

// ---------- Sets ----------

test("ticking a set without an effort is rejected and nothing is saved", async () => {
  const res = await request(app).patch(setPath(2)).set("Authorization", token()).send({ done: true });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.effort);
  assert.equal(saves, 0);
  assert.equal(stored.exercises[0].sets[2].done, false);
});

test("invalid reps are rejected before anything is loaded", async () => {
  const res = await request(app).patch(setPath(2)).set("Authorization", token()).send({ reps: -3 });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.reps);
  assert.equal(queries.length, 0);
});

test("ticking a complete set saves it, stamps the time and updates the totals", async () => {
  const res = await request(app)
    .patch(setPath(2))
    .set("Authorization", token())
    .send({ effort: "hard", done: true });
  assert.equal(res.status, 200);
  const tickedSet = res.body.data.session.exercises[0].sets[2];
  assert.equal(tickedSet.done, true);
  assert.ok(tickedSet.completedAt);
  assert.deepEqual(res.body.data.session.totals, { exerciseCount: 1, setsDone: 3, setsTotal: 3, volumeKg: 1437.5 });
  assert.equal(saves, 1);
});

test("clearing a value from a done set is rejected", async () => {
  const res = await request(app).patch(setPath(0)).set("Authorization", token()).send({ reps: null });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.reps);
});

// ---------- Finishing and comparing ----------

test("finishing with no ticked sets returns 400", async () => {
  stored = liveSession();
  stored.exercises[0].sets.forEach((s) => (s.done = false));
  const res = await request(app).post(`/api/v1/workouts/${SESSION_ID}/finish`).set("Authorization", token());
  assert.equal(res.status, 400);
  assert.equal(saves, 0);
});

test("finishing records the time and compares with last time", async () => {
  previous = {
    _id: "665f1c2b9a1e4b00dddddddd",
    date: "2026-12-02",
    name: "Push day",
    exercises: [{ exerciseId: 192, name: "Bench press", sets: [set(60, 8, true), set(60, 8, true)] }],
  };
  const res = await request(app).post(`/api/v1/workouts/${SESSION_ID}/finish`).set("Authorization", token());
  assert.equal(res.status, 200);

  const { session, comparison } = res.body.data;
  assert.equal(session.status, "completed");
  assert.equal(session.durationMinutes, 47);
  assert.equal(comparison.exercises[0].lastTime.date, "2026-12-02");
  assert.deepEqual(comparison.exercises[0].change, { status: "up", label: "+2.5 kg", kgChange: 2.5 });
  assert.equal(comparison.previousSession.volumeKg, 960);
  // Today 62.5 x 8 + 62.5 x 7 = 937.5 kg (set 3 isn't ticked) vs 960 kg last time.
  assert.equal(comparison.volumeChangePercent, -2);
});

// ---------- Finished sessions ----------

test("a finished session can have values edited (marked Edited) but not ticked", async () => {
  stored = liveSession({ status: "completed", finishedAt: new Date(), durationMinutes: 47 });

  const tick = await request(app).patch(setPath(2)).set("Authorization", token()).send({ effort: "good", done: true });
  assert.equal(tick.status, 409);

  const edit = await request(app).patch(setPath(1)).set("Authorization", token()).send({ weightKg: 60 });
  assert.equal(edit.status, 200);
  assert.equal(edit.body.data.session.edited, true);
  assert.equal(edit.body.data.session.exercises[0].sets[1].weightKg, 60);
});

test("adding an exercise to a finished session needs it reopened first", async () => {
  stored = liveSession({ status: "completed", finishedAt: new Date(), durationMinutes: 47 });
  const res = await request(app)
    .post(`/api/v1/workouts/${SESSION_ID}/exercises`)
    .set("Authorization", token())
    .send({ exerciseId: 73 });
  assert.equal(res.status, 409);
  assert.match(res.body.error.message, /Reopen/);
});

test("reopening is refused while another workout is unfinished", async () => {
  stored = liveSession({ status: "completed", finishedAt: new Date(), durationMinutes: 47 });
  openSession = { id: "665f1c2b9a1e4b00eeeeeeee", name: "Leg day" };
  const res = await request(app).post(`/api/v1/workouts/${SESSION_ID}/reopen`).set("Authorization", token());
  assert.equal(res.status, 409);
});

test("the time can only be corrected after finishing", async () => {
  const res = await request(app)
    .patch(`/api/v1/workouts/${SESSION_ID}`)
    .set("Authorization", token())
    .send({ durationMinutes: 50 });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.durationMinutes);
});
