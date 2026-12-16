// More HTTP tests for the workout session routes (4.4): every route's ownership,
// add/remove of exercises and sets, wger fallbacks, summary and list, the shape
// of the "last time" queries, and how database errors become 409/500 responses.
// Like workout.api.test.js, this never reaches MongoDB or the real wger.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

const ME = "665f1c2b9a1e4b0012345678";
const OTHER = "665f1c2b9a1e4b00cccccccc";
const SESSION_ID = "665f1c2b9a1e4b00aaaaaaaa";
const PROGRAMME_ID = "665f1c2b9a1e4b00bbbbbbbb";
const MISSING_ID = "665f1c2b9a1e4b00ffffffff";

let app;
let env;
let User;
let WorkoutSession;
let Programme;
let todayISO;
const real = {};
const realFetch = globalThis.fetch;
const realConsoleError = console.error;

let stored; // the session findOne "loads" for ME, or null
let openSession; // an unfinished session that blocks starting another
let previousSameName; // answer to the "last session with this name" query
let previousWithExercise; // answer to the "last session with this exercise" query
let saves;
let deletes;
let queries; // every findOne filter
let queryCalls; // every chained call on a findOne query: ["collation", args]
let findFilter; // the filter passed to WorkoutSession.find
let findChain; // the chain calls on that find query
let findResult; // what find resolves to
let countResult;
let fetchedUrls;

// A stand-in for a Mongoose query: chainable and awaitable, recording its chain.
function fakeQuery(value, calls) {
  const query = { then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) };
  for (const name of ["sort", "select", "lean", "collation", "skip", "limit"]) {
    query[name] = (...args) => {
      calls.push([name, ...args]);
      return query;
    };
  }
  return query;
}

function fakeFindOne(filter) {
  queries.push(filter);
  const calls = [];
  queryCalls.push(calls);
  if (filter.status === "in_progress") return fakeQuery(openSession, calls);
  if (filter.status === "completed" && filter.name !== undefined) return fakeQuery(previousSameName, calls);
  if (filter.status === "completed") return fakeQuery(previousWithExercise, calls);
  const owned = stored && String(filter.user) === ME && String(filter._id) === String(stored._id);
  return fakeQuery(owned ? stored : null, calls);
}

before(async () => {
  ({ default: app } = await import("../src/app.js"));
  ({ env } = await import("../src/config/env.js"));
  ({ User } = await import("../src/modules/users/user.model.js"));
  ({ WorkoutSession } = await import("../src/modules/workouts/workout.model.js"));
  ({ Programme } = await import("../src/modules/programmes/programme.model.js"));
  ({ todayISO } = await import("../src/modules/workouts/workout.rules.js"));

  real.findById = User.findById;
  real.findOne = WorkoutSession.findOne;
  real.find = WorkoutSession.find;
  real.countDocuments = WorkoutSession.countDocuments;
  real.save = WorkoutSession.prototype.save;
  real.programmeFindOne = Programme.findOne;

  User.findById = async (id) => ({ _id: id, id: String(id) });
  WorkoutSession.findOne = fakeFindOne;
  WorkoutSession.find = (filter) => {
    findFilter = filter;
    findChain = [];
    return fakeQuery(findResult, findChain);
  };
  WorkoutSession.countDocuments = async () => countResult;
  WorkoutSession.prototype.save = async function save() {
    saves++;
    return this;
  };
  WorkoutSession.prototype.deleteOne = async function deleteOne() {
    deletes++;
    return this;
  };
});

after(() => {
  User.findById = real.findById;
  WorkoutSession.findOne = real.findOne;
  WorkoutSession.find = real.find;
  WorkoutSession.countDocuments = real.countDocuments;
  WorkoutSession.prototype.save = real.save;
  delete WorkoutSession.prototype.deleteOne; // back to the inherited one
  Programme.findOne = real.programmeFindOne;
  globalThis.fetch = realFetch;
  console.error = realConsoleError;
});

const set = (weightKg, reps, done, effort = "good") => ({ weightKg, reps, effort, done });
const blank = () => ({ weightKg: null, reps: null, effort: null, done: false });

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

const finished = (overrides = {}) =>
  liveSession({ status: "completed", finishedAt: new Date(), durationMinutes: 47, ...overrides });

function wgerResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  stored = liveSession();
  openSession = null;
  previousSameName = null;
  previousWithExercise = null;
  saves = 0;
  deletes = 0;
  queries = [];
  queryCalls = [];
  findFilter = null;
  findChain = [];
  findResult = [];
  countResult = 0;
  fetchedUrls = [];
  globalThis.fetch = async () => {
    throw new Error("wger should not be called in this test");
  };
  Programme.findOne = async () => null;
  console.error = realConsoleError;
});

const auth = (userId = ME) => ["Authorization", `Bearer ${jwt.sign({ sub: userId }, env.jwtSecret)}`];
const base = `/api/v1/workouts/${SESSION_ID}`;
const entryId = () => stored.exercises[0].id;
const setId = (i) => stored.exercises[0].sets[i].id;
const exercisePath = () => `${base}/exercises/${entryId()}`;
const setPath = (i) => `${exercisePath()}/sets/${setId(i)}`;

// ---------- Ownership: every route that takes an id ----------

test("every :id route treats someone else's session as missing, and changes nothing", async () => {
  const routes = [
    ["get", base, undefined],
    ["patch", base, { name: "Stolen" }],
    ["delete", base, undefined],
    ["post", `${base}/finish`, undefined],
    ["post", `${base}/reopen`, undefined],
    ["post", `${base}/exercises`, { exerciseId: 73 }],
    ["delete", exercisePath(), undefined],
    ["post", `${exercisePath()}/sets`, { weightKg: 50 }],
    ["patch", setPath(0), { weightKg: 50 }],
    ["delete", setPath(0), undefined],
  ];
  for (const [method, path, body] of routes) {
    const res = await request(app)[method](path).set(...auth(OTHER)).send(body);
    assert.equal(res.status, 404, `${method.toUpperCase()} ${path} should be 404 for another user`);
  }
  assert.equal(saves, 0);
  assert.equal(deletes, 0);
  assert.equal(stored.name, "Push day");
});

test("ownership comes from the token: a userId in the body or query is ignored", async () => {
  const res = await request(app)
    .post("/api/v1/workouts?user=" + OTHER)
    .set(...auth())
    .send({ user: OTHER, userId: OTHER });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.session.user, ME);
});

// ---------- Starting ----------

test("starting with no body at all begins an empty 'Workout' dated today", async () => {
  const res = await request(app).post("/api/v1/workouts").set(...auth());
  assert.equal(res.status, 201);
  const { session } = res.body.data;
  assert.equal(session.name, "Workout");
  assert.equal(session.date, todayISO());
  assert.equal(session.status, "in_progress");
  assert.deepEqual(session.exercises, []);
  assert.deepEqual(session.totals, { exerciseCount: 0, setsDone: 0, setsTotal: 0, volumeKg: 0 });
  assert.equal(res.body.data.comparison.previousSession, null);
  assert.equal(saves, 1);
});

test("starting with a custom name is trimmed; a future date or bad JSON is refused", async () => {
  const ok = await request(app).post("/api/v1/workouts").set(...auth()).send({ name: "  Arms  ", date: "2026-12-01" });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.data.session.name, "Arms");
  assert.equal(ok.body.data.session.date, "2026-12-01");

  const future = await request(app).post("/api/v1/workouts").set(...auth()).send({ date: "2999-01-01" });
  assert.equal(future.status, 400);
  assert.ok(future.body.error.details.date);

  const badJson = await request(app)
    .post("/api/v1/workouts")
    .set(...auth())
    .set("Content-Type", "application/json")
    .send("{ not json");
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.error.message, "Request body is not valid JSON");
  assert.equal(saves, 1); // only the first request saved
});

test("starting checks for an unfinished workout only for the signed-in user", async () => {
  await request(app).post("/api/v1/workouts").set(...auth()).send({});
  const check = queries.find((q) => q.status === "in_progress");
  assert.equal(String(check.user), ME);
});

test("weekday without a programme is refused before any database call", async () => {
  const res = await request(app).post("/api/v1/workouts").set(...auth()).send({ weekday: "mon" });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.weekday);
  assert.equal(queries.length, 0);
});

test("starting from a programme uses wger's muscles when wger answers, and a custom name wins", async () => {
  Programme.findOne = async () => ({
    _id: PROGRAMME_ID,
    name: "Upper / lower",
    schedule: [
      {
        weekday: "mon",
        title: "Upper A",
        exercises: [
          { exerciseId: 192, name: "Bench press", sets: 3, reps: "8-10", restSeconds: 90 },
          { exerciseId: 73, name: "Row", sets: 2, reps: "10", restSeconds: 60 },
        ],
      },
    ],
  });
  globalThis.fetch = async (url) => {
    fetchedUrls.push(String(url));
    if (String(url).includes("/192/")) {
      return wgerResponse({ id: 192, translations: [{ language: 2, name: "Bench Press" }], muscles: [{ name: "Pectoralis major", name_en: "Chest" }] });
    }
    return wgerResponse({}, 500); // the second exercise's lookup fails
  };

  const res = await request(app)
    .post("/api/v1/workouts")
    .set(...auth())
    .send({ programmeId: PROGRAMME_ID, weekday: "mon", name: "Heavy upper" });

  assert.equal(res.status, 201);
  const { session } = res.body.data;
  assert.equal(session.name, "Heavy upper");
  assert.equal(session.programme, PROGRAMME_ID);
  assert.equal(session.weekday, "mon");
  assert.deepEqual(session.exercises.map((e) => e.name), ["Bench press", "Row"]); // the programme's names are kept
  assert.deepEqual(session.exercises[0].muscles, ["Chest"]);
  assert.deepEqual(session.exercises[1].muscles, []); // one failed lookup doesn't break the others
  assert.deepEqual(session.exercises.map((e) => e.sets.length), session.exercises.map((e) => e.plan.sets)); // the planned sets
  assert.deepEqual(session.exercises[1].plan, { sets: 2, reps: "10", restSeconds: 60 });
  assert.equal(fetchedUrls.length, 2);
});

test("the programme lookup is scoped to the signed-in user and matches the id sent", async () => {
  let filter;
  Programme.findOne = async (f) => {
    filter = f;
    return null;
  };
  await request(app).post("/api/v1/workouts").set(...auth()).send({ programmeId: PROGRAMME_ID, weekday: "mon" });
  assert.equal(String(filter._id), PROGRAMME_ID);
  assert.equal(String(filter.user), ME);
});

// ---------- Reading a session ----------

test("GET a session returns session + totals + comparison, with no _id or __v anywhere", async () => {
  const res = await request(app).get(base).set(...auth());
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.session.id, SESSION_ID);
  assert.deepEqual(res.body.data.session.totals, { exerciseCount: 1, setsDone: 2, setsTotal: 3, volumeKg: 937.5 });
  const text = JSON.stringify(res.body);
  assert.ok(!text.includes('"_id"'));
  assert.ok(!text.includes('"__v"'));
});

test("a valid id that doesn't exist is 404 'Workout session not found'", async () => {
  const res = await request(app).get(`/api/v1/workouts/${MISSING_ID}`).set(...auth());
  assert.equal(res.status, 404);
  assert.equal(res.body.error.message, "Workout session not found");
});

test("an unknown sub-route is a plain 404, not a crash", async () => {
  const res = await request(app).get(`${base}/nothing-here`).set(...auth());
  assert.equal(res.status, 404);
});

// ---------- Comparison queries ----------

test("'last time' queries look only at the user's finished sessions before this one", async () => {
  await request(app).get(base).set(...auth());

  const perExercise = queries.find((q) => q.exercises);
  assert.equal(String(perExercise.user), ME);
  assert.equal(perExercise.status, "completed");
  assert.equal(String(perExercise._id.$ne), SESSION_ID); // never itself
  assert.deepEqual(perExercise.exercises, { $elemMatch: { exerciseId: 192, "sets.done": true } });
  assert.deepEqual(perExercise.$or[0], { date: { $lt: "2026-12-09" } });
  assert.equal(perExercise.$or[1].date, "2026-12-09");
  assert.ok(perExercise.$or[1].startedAt.$lt instanceof Date); // same-day tie-break by start time

  const sameName = queries.find((q) => q.name !== undefined);
  assert.equal(String(sameName.user), ME);
  assert.equal(sameName.status, "completed");
  assert.equal(sameName.name, "Push day");
  assert.equal(String(sameName._id.$ne), SESSION_ID);
  const calls = queryCalls[queries.indexOf(sameName)];
  assert.deepEqual(calls.find(([n]) => n === "collation")[1], { locale: "en", strength: 2 }); // case-insensitive name
  assert.deepEqual(calls.find(([n]) => n === "sort")[1], { date: -1, startedAt: -1 }); // most recent first
});

test("with nothing earlier, the exercise is 'new' and there is no volume comparison", async () => {
  const res = await request(app).get(base).set(...auth());
  const { comparison } = res.body.data;
  assert.equal(comparison.previousSession, null);
  assert.equal(comparison.volumeChangePercent, null);
  assert.equal(comparison.exercises[0].lastTime, null);
  assert.deepEqual(comparison.exercises[0].change, { status: "new", label: "New" });
  assert.deepEqual(comparison.exercises[0].today, [
    { weightKg: 62.5, reps: 8, effort: "good" },
    { weightKg: 62.5, reps: 7, effort: "good" },
  ]); // only the ticked sets
});

test("volume change uses the same-name session while 'last time' uses the exercise's own history", async () => {
  // Last "Push day" didn't include bench at all; bench was last done in a different workout.
  previousSameName = {
    _id: "665f1c2b9a1e4b00dddddddd",
    date: "2026-12-02",
    name: "Push day",
    exercises: [{ exerciseId: 999, name: "Dips", sets: [set(0, 10, true), set(20, 10, true)] }],
  };
  previousWithExercise = {
    _id: "665f1c2b9a1e4b00eeeeeeee",
    date: "2026-11-25",
    exercises: [{ exerciseId: 192, name: "Bench press", sets: [set(60, 10, true), set(60, 10, true)] }],
  };
  const res = await request(app).get(base).set(...auth());
  const { comparison } = res.body.data;

  assert.deepEqual(comparison.previousSession, { id: "665f1c2b9a1e4b00dddddddd", date: "2026-12-02", volumeKg: 200 });
  assert.equal(comparison.volumeChangePercent, 369); // (937.5 - 200) / 200 = 3.6875
  assert.equal(comparison.exercises[0].lastTime.date, "2026-11-25");
  assert.equal(comparison.exercises[0].lastTime.sessionId, "665f1c2b9a1e4b00eeeeeeee");
  assert.equal(comparison.exercises[0].change.status, "up");
  assert.equal(comparison.exercises[0].change.kgChange, 2.5);
});

test("a last session with zero volume gives no percentage instead of dividing by zero", async () => {
  previousSameName = {
    _id: "665f1c2b9a1e4b00dddddddd",
    date: "2026-12-02",
    name: "Push day",
    exercises: [{ exerciseId: 5, name: "Push-ups", sets: [set(0, 20, true)] }],
  };
  const res = await request(app).get(base).set(...auth());
  assert.equal(res.body.data.comparison.previousSession.volumeKg, 0);
  assert.equal(res.body.data.comparison.volumeChangePercent, null);
});

// ---------- Updating a session ----------

test("renaming an unfinished session saves it without marking it Edited", async () => {
  const res = await request(app).patch(base).set(...auth()).send({ name: "  Chest day " });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.session.name, "Chest day");
  assert.equal(res.body.data.session.edited, false);
  assert.equal(saves, 1);
});

test("editing a finished session (rename, redate, correct the time) marks it Edited", async () => {
  stored = finished();
  const res = await request(app)
    .patch(base)
    .set(...auth())
    .send({ name: "Pull day", date: "2026-12-08", durationMinutes: 55 });
  assert.equal(res.status, 200);
  const { session } = res.body.data;
  assert.equal(session.name, "Pull day");
  assert.equal(session.date, "2026-12-08");
  assert.equal(session.durationMinutes, 55);
  assert.equal(session.edited, true);
});

test("PATCH cannot change status, owner or other protected fields", async () => {
  const res = await request(app)
    .patch(base)
    .set(...auth())
    .send({ name: "New name", status: "completed", user: OTHER, edited: true, finishedAt: "2020-01-01", durationMinutes: undefined });
  assert.equal(res.status, 200);
  const { session } = res.body.data;
  assert.equal(session.name, "New name");
  assert.equal(session.status, "in_progress");
  assert.equal(session.user, ME);
  assert.equal(session.edited, false);
  assert.equal(session.finishedAt, null);
});

test("PATCH with nothing valid to change, a future date, or a blank name is a 400 and saves nothing", async () => {
  for (const body of [{}, { status: "completed" }, { date: "2999-01-01" }, { name: "   " }, { date: "nope" }]) {
    const res = await request(app).patch(base).set(...auth()).send(body);
    assert.equal(res.status, 400, `body ${JSON.stringify(body)} should be rejected`);
  }
  assert.equal(saves, 0);
});

// ---------- Discarding ----------

test("DELETE discards the session and reports its id", async () => {
  const res = await request(app).delete(base).set(...auth());
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, { id: SESSION_ID, deleted: true });
  assert.equal(deletes, 1);
});

test("a finished session can also be deleted by its owner", async () => {
  stored = finished();
  const res = await request(app).delete(base).set(...auth());
  assert.equal(res.status, 200);
  assert.equal(deletes, 1);
});

// ---------- Finishing and reopening ----------

test("finishing twice is a 409 and the second attempt changes nothing", async () => {
  stored = finished();
  const res = await request(app).post(`${base}/finish`).set(...auth());
  assert.equal(res.status, 409);
  assert.equal(saves, 0);
  assert.equal(stored.durationMinutes, 47);
});

test("finishing stamps finishedAt and clears reopenedAt", async () => {
  const res = await request(app).post(`${base}/finish`).set(...auth());
  assert.equal(res.status, 200);
  const { session } = res.body.data;
  assert.equal(session.status, "completed");
  assert.ok(session.finishedAt);
  assert.equal(session.reopenedAt, null);
});

test("finishing a reopened session adds only the time since Reopen to the recorded time", async () => {
  stored = liveSession({ durationMinutes: 47, reopenedAt: new Date(Date.now() - 10 * 60 * 1000), edited: true });
  const res = await request(app).post(`${base}/finish`).set(...auth());
  assert.equal(res.status, 200);
  assert.equal(res.body.data.session.durationMinutes, 57);
  assert.equal(res.body.data.session.edited, true);
});

test("total time is capped at 10 hours however long a session was left open", async () => {
  stored = liveSession({ startedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) });
  let res = await request(app).post(`${base}/finish`).set(...auth());
  assert.equal(res.body.data.session.durationMinutes, 600);

  stored = liveSession({ durationMinutes: 595, reopenedAt: new Date(Date.now() - 30 * 60 * 1000) });
  res = await request(app).post(`${base}/finish`).set(...auth());
  assert.equal(res.body.data.session.durationMinutes, 600);
});

test("reopening brings back an unfinished session, marks it Edited and keeps the recorded time", async () => {
  stored = finished();
  const res = await request(app).post(`${base}/reopen`).set(...auth());
  assert.equal(res.status, 200);
  const { session } = res.body.data;
  assert.equal(session.status, "in_progress");
  assert.equal(session.finishedAt, null);
  assert.ok(session.reopenedAt);
  assert.equal(session.edited, true);
  assert.equal(session.durationMinutes, 47);

  // The "is another workout open?" check must ignore this very session.
  const check = queries.find((q) => q.status === "in_progress");
  assert.equal(String(check.user), ME);
  assert.equal(String(check._id.$ne), SESSION_ID);
});

test("reopening a session that is still unfinished is a 409", async () => {
  const res = await request(app).post(`${base}/reopen`).set(...auth());
  assert.equal(res.status, 409);
  assert.equal(saves, 0);
});

test("finish -> reopen -> finish round trip keeps adding time", async () => {
  let res = await request(app).post(`${base}/finish`).set(...auth());
  assert.equal(res.body.data.session.durationMinutes, 47);
  res = await request(app).post(`${base}/reopen`).set(...auth());
  assert.equal(res.body.data.session.status, "in_progress");
  res = await request(app).post(`${base}/finish`).set(...auth());
  // Reopened and finished within the same minute: at least 1 minute is added.
  assert.equal(res.body.data.session.durationMinutes, 48);
});

// ---------- Summary ----------

test("summary totals the week's finished sessions and asks the database for Monday to Sunday", async () => {
  findResult = [
    { durationMinutes: 47, exercises: [{ exerciseId: 1, name: "A", sets: [set(62.5, 8, true), set(62.5, 7, true), set(62.5, 8, false)] }] },
    { durationMinutes: 30, exercises: [{ exerciseId: 2, name: "B", sets: [set(100, 5, true)] }] },
    { durationMinutes: null, exercises: [] }, // a finished session with no recorded time counts as 0 minutes
  ];
  const res = await request(app).get("/api/v1/workouts/summary?date=2026-12-09").set(...auth());

  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.week, { start: "2026-12-07", end: "2026-12-13" });
  assert.equal(res.body.data.workouts, 3);
  assert.equal(res.body.data.minutes, 77);
  assert.equal(res.body.data.volumeKg, 1437.5);
  assert.equal(res.body.data.inProgress, null);

  assert.equal(String(findFilter.user), ME);
  assert.equal(findFilter.status, "completed");
  assert.deepEqual(findFilter.date, { $gte: "2026-12-07", $lte: "2026-12-13" });
});

test("summary with an empty week is all zeros, and shows the unfinished session to resume", async () => {
  openSession = { id: SESSION_ID, name: "Leg day", date: "2026-12-09", startedAt: new Date("2026-12-09T10:00:00Z") };
  const res = await request(app).get("/api/v1/workouts/summary").set(...auth());
  assert.equal(res.status, 200);
  assert.equal(res.body.data.workouts, 0);
  assert.equal(res.body.data.minutes, 0);
  assert.equal(res.body.data.volumeKg, 0);
  assert.deepEqual(res.body.data.inProgress, {
    id: SESSION_ID,
    name: "Leg day",
    date: "2026-12-09",
    startedAt: "2026-12-09T10:00:00.000Z",
  });
});

test("summary with a fake or repeated date is a 400 and never queries", async () => {
  for (const q of ["date=2026-02-30", "date=tomorrow", "date=2026-12-01&date=2026-12-02"]) {
    const res = await request(app).get(`/api/v1/workouts/summary?${q}`).set(...auth());
    assert.equal(res.status, 400, q);
  }
  assert.equal(findFilter, null);
});

// ---------- Listing ----------

test("list returns one row per session with its totals, newest first, and the page count", async () => {
  findResult = [liveSession({ status: "completed", durationMinutes: 47, edited: true })];
  countResult = 12;
  const res = await request(app).get("/api/v1/workouts?page=2&limit=5").set(...auth());

  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.sessions, [
    {
      id: SESSION_ID,
      name: "Push day",
      date: "2026-12-09",
      status: "completed",
      durationMinutes: 47,
      edited: true,
      exerciseCount: 1,
      setsDone: 2,
      setsTotal: 3,
      volumeKg: 937.5,
    },
  ]);
  assert.equal(res.body.data.page, 2);
  assert.equal(res.body.data.total, 12);
  assert.equal(res.body.data.totalPages, 3);

  assert.equal(String(findFilter.user), ME);
  assert.equal(findFilter.status, "completed");
  assert.deepEqual(findChain.find(([n]) => n === "sort").slice(1), [{ date: -1, startedAt: -1 }]);
  assert.deepEqual(findChain.find(([n]) => n === "skip").slice(1), [5]);
  assert.deepEqual(findChain.find(([n]) => n === "limit").slice(1), [5]);
});

test("list defaults to completed sessions, page 1, 20 per page, and 0 pages when empty", async () => {
  const res = await request(app).get("/api/v1/workouts").set(...auth());
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.sessions, []);
  assert.equal(res.body.data.page, 1);
  assert.equal(res.body.data.totalPages, 0);
  assert.equal(findFilter.status, "completed");
  assert.deepEqual(findChain.find(([n]) => n === "skip").slice(1), [0]);
  assert.deepEqual(findChain.find(([n]) => n === "limit").slice(1), [20]);
});

test("list can show unfinished sessions; a bad status, page or limit is a 400 with no query", async () => {
  const ok = await request(app).get("/api/v1/workouts?status=in_progress").set(...auth());
  assert.equal(ok.status, 200);
  assert.equal(findFilter.status, "in_progress");

  findFilter = null;
  for (const q of ["status=deleted", "status=", "page=0", "page=-1", "limit=51", "limit=abc", "page=1&page=2"]) {
    const res = await request(app).get(`/api/v1/workouts?${q}`).set(...auth());
    assert.equal(res.status, 400, q);
  }
  assert.equal(findFilter, null);
});

test("list: a MongoDB operator smuggled in the query string never reaches the filter", async () => {
  // Express's simple query parser turns status[$ne]=x into a plain key named "status[$ne]",
  // so it's ignored and the default status is used. The filter must stay a plain string.
  const res = await request(app).get("/api/v1/workouts?status[$ne]=x&user[$ne]=1").set(...auth());
  assert.equal(res.status, 200);
  assert.equal(findFilter.status, "completed");
  assert.equal(typeof findFilter.status, "string");
  assert.equal(String(findFilter.user), ME);
});

// ---------- Adding exercises ----------

const wgerBench = { id: 73, translations: [{ language: 2, name: "Bench Press (wger)" }], muscles: [{ name: "Pectoralis major", name_en: "Chest" }] };

test("add exercise uses wger's name and muscles, ignoring a name typed by the client", async () => {
  globalThis.fetch = async (url) => {
    fetchedUrls.push(String(url));
    return wgerResponse(wgerBench);
  };
  const res = await request(app).post(`${base}/exercises`).set(...auth()).send({ exerciseId: 73, name: "Totally made up" });

  assert.equal(res.status, 201);
  const added = res.body.data.session.exercises[1];
  assert.equal(added.name, "Bench Press (wger)");
  assert.deepEqual(added.muscles, ["Chest"]);
  assert.equal(added.exerciseId, 73);
  assert.equal(added.plan, null);
  assert.equal(added.sets.length, 1); // the default
  assert.ok(added.sets.every((s) => s.done === false && s.weightKg === null));
  assert.ok(fetchedUrls[0].endsWith("/exerciseinfo/73/"));
  assert.equal(saves, 1);
});

test("add exercise honours the number of sets asked for", async () => {
  globalThis.fetch = async () => wgerResponse(wgerBench);
  const res = await request(app).post(`${base}/exercises`).set(...auth()).send({ exerciseId: 73, sets: 5 });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.session.exercises[1].sets.length, 5);
  assert.equal(res.body.data.session.totals.setsTotal, 8);
});

test("add exercise: an id wger doesn't know is a 404 that names the id", async () => {
  globalThis.fetch = async () => wgerResponse({ detail: "Not found." }, 404);
  const res = await request(app).post(`${base}/exercises`).set(...auth()).send({ exerciseId: 999999 });
  assert.equal(res.status, 404);
  assert.match(res.body.error.message, /999999/);
  assert.equal(saves, 0);
});

test("add exercise: when wger is down the typed name is used (trimmed), with no muscles", async () => {
  for (const down of [
    async () => {
      throw new TypeError("fetch failed");
    },
    async () => wgerResponse({}, 500),
    async () => new Response("<html>maintenance</html>", { status: 200 }), // 200 but not JSON
  ]) {
    stored = liveSession();
    globalThis.fetch = down;
    const res = await request(app).post(`${base}/exercises`).set(...auth()).send({ exerciseId: 73, name: "  Cable fly " });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.session.exercises[1].name, "Cable fly");
    assert.deepEqual(res.body.data.session.exercises[1].muscles, []);
  }
});

test("add exercise: wger down and no name typed is a clear 503, and nothing is saved", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  const res = await request(app).post(`${base}/exercises`).set(...auth()).send({ exerciseId: 73 });
  assert.equal(res.status, 503);
  assert.match(res.body.error.message, /wger/);
  assert.equal(saves, 0);
});

test("add exercise: the same exercise twice is a 409 and wger isn't even asked", async () => {
  const res = await request(app).post(`${base}/exercises`).set(...auth()).send({ exerciseId: 192 });
  assert.equal(res.status, 409);
  assert.match(res.body.error.message, /already in the session/);
  assert.equal(saves, 0);
});

test("add exercise: a session is capped at 20 exercises", async () => {
  stored = liveSession({
    exercises: Array.from({ length: 20 }, (_, i) => ({ exerciseId: i + 1, name: `Exercise ${i + 1}`, sets: [] })),
  });
  const res = await request(app).post(`${base}/exercises`).set(...auth()).send({ exerciseId: 500 });
  assert.equal(res.status, 400);
  assert.match(res.body.error.message, /at most 20/);
  assert.equal(saves, 0);
});

test("add exercise: bad bodies are rejected before any session is loaded", async () => {
  for (const body of [{}, { exerciseId: "73" }, { exerciseId: 0 }, { exerciseId: 73, sets: 0 }, { exerciseId: 73, sets: 21 }, { exerciseId: 73, name: "a".repeat(101) }]) {
    const res = await request(app).post(`${base}/exercises`).set(...auth()).send(body);
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  assert.equal(queries.length, 0);
});

// ---------- Removing exercises ----------

test("remove exercise takes it (and its sets) out of the session and totals", async () => {
  const res = await request(app).delete(exercisePath()).set(...auth());
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.session.exercises, []);
  assert.deepEqual(res.body.data.session.totals, { exerciseCount: 0, setsDone: 0, setsTotal: 0, volumeKg: 0 });
  assert.equal(stored.exercises.length, 0);
  assert.equal(saves, 1);
});

test("remove exercise: an unknown or malformed entry id is a 404", async () => {
  for (const id of [MISSING_ID, "not-an-id", "123"]) {
    const res = await request(app).delete(`${base}/exercises/${id}`).set(...auth());
    assert.equal(res.status, 404, id);
    assert.equal(res.body.error.message, "This exercise is not in the session");
  }
  assert.equal(saves, 0);
  assert.equal(stored.exercises.length, 1);
});

test("remove exercise: refused on a finished session until it is reopened", async () => {
  stored = finished();
  const res = await request(app).delete(exercisePath()).set(...auth());
  assert.equal(res.status, 409);
  assert.match(res.body.error.message, /Reopen/);
  assert.equal(stored.exercises.length, 1);
});

// ---------- Adding sets ----------

test("add set appends a not-done set, optionally prefilled", async () => {
  const res = await request(app).post(`${exercisePath()}/sets`).set(...auth()).send({ weightKg: 65, reps: 6 });
  assert.equal(res.status, 201);
  const sets = res.body.data.session.exercises[0].sets;
  assert.equal(sets.length, 4);
  assert.deepEqual(
    { weightKg: sets[3].weightKg, reps: sets[3].reps, effort: sets[3].effort, done: sets[3].done, completedAt: sets[3].completedAt },
    { weightKg: 65, reps: 6, effort: null, done: false, completedAt: null },
  );
  assert.ok(sets[3].id);
  // The new, unticked set doesn't change the volume.
  assert.equal(res.body.data.session.totals.volumeKg, 937.5);
  assert.equal(res.body.data.session.totals.setsTotal, 4);
});

test("add set with no body adds a blank set", async () => {
  const res = await request(app).post(`${exercisePath()}/sets`).set(...auth());
  assert.equal(res.status, 201);
  const added = res.body.data.session.exercises[0].sets[3];
  assert.deepEqual([added.weightKg, added.reps, added.effort, added.done], [null, null, null, false]);
});

test("add set: can't arrive already ticked, with bad values, past 20 sets, or on a finished session", async () => {
  const tick = await request(app).post(`${exercisePath()}/sets`).set(...auth()).send({ done: true });
  assert.equal(tick.status, 400);
  assert.ok(tick.body.error.details.done);

  const bad = await request(app).post(`${exercisePath()}/sets`).set(...auth()).send({ weightKg: 62.3, reps: 0 });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.error.details.weightKg && bad.body.error.details.reps);

  stored = liveSession();
  stored.exercises[0].sets = Array.from({ length: 20 }, () => set(20, 5, false));
  const tooMany = await request(app).post(`${exercisePath()}/sets`).set(...auth()).send({});
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.body.error.message, /at most 20/);

  stored = finished();
  const closed = await request(app).post(`${exercisePath()}/sets`).set(...auth()).send({});
  assert.equal(closed.status, 409);

  assert.equal(saves, 0);
});

test("add set: an unknown exercise entry is a 404", async () => {
  const res = await request(app).post(`${base}/exercises/${MISSING_ID}/sets`).set(...auth()).send({});
  assert.equal(res.status, 404);
});

// ---------- Updating sets ----------

test("PATCH set: unknown set, unknown exercise and malformed ids are 404s", async () => {
  const noSet = await request(app).patch(`${exercisePath()}/sets/${MISSING_ID}`).set(...auth()).send({ reps: 5 });
  assert.equal(noSet.status, 404);
  assert.equal(noSet.body.error.message, "Set not found");

  const badSet = await request(app).patch(`${exercisePath()}/sets/zzz`).set(...auth()).send({ reps: 5 });
  assert.equal(badSet.status, 404);

  const noExercise = await request(app).patch(`${base}/exercises/${MISSING_ID}/sets/${setId(0)}`).set(...auth()).send({ reps: 5 });
  assert.equal(noExercise.status, 404);
  assert.equal(noExercise.body.error.message, "This exercise is not in the session");
  assert.equal(saves, 0);
});

test("PATCH set: an empty body, or only unknown fields, is a 400", async () => {
  for (const body of [{}, { foo: "bar" }, { completedAt: "2020-01-01" }]) {
    const res = await request(app).patch(setPath(2)).set(...auth()).send(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.ok(res.body.error.details.body);
  }
  assert.equal(saves, 0);
});

test("PATCH set: values that aren't on a 0.25 kg step, or text, are refused", async () => {
  for (const body of [{ weightKg: 62.3 }, { weightKg: "60" }, { weightKg: 501 }, { reps: "8" }, { effort: "Easy" }, { done: "true" }]) {
    const res = await request(app).patch(setPath(2)).set(...auth()).send(body);
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  assert.equal(saves, 0);
});

test("PATCH set: a blank set can be filled and ticked in a single request", async () => {
  stored = liveSession();
  stored.exercises[0].sets.push(blank());
  const res = await request(app)
    .patch(setPath(3))
    .set(...auth())
    .send({ weightKg: 70, reps: 5, effort: "hard", done: true });
  assert.equal(res.status, 200);
  const ticked = res.body.data.session.exercises[0].sets[3];
  assert.deepEqual([ticked.weightKg, ticked.reps, ticked.effort, ticked.done], [70, 5, "hard", true]);
  assert.ok(ticked.completedAt);
  assert.equal(res.body.data.session.totals.volumeKg, 937.5 + 350);
});

test("PATCH set: a half-filled set can't be ticked, and says what is missing", async () => {
  stored = liveSession();
  stored.exercises[0].sets.push(blank());
  const res = await request(app).patch(setPath(3)).set(...auth()).send({ weightKg: 70, done: true });
  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys(res.body.error.details).sort(), ["effort", "reps"]);
  assert.equal(stored.exercises[0].sets[3].weightKg, null); // nothing was applied
  assert.equal(saves, 0);
});

test("PATCH set: bodyweight (0 kg) counts as filled in", async () => {
  stored = liveSession();
  stored.exercises[0].sets.push(blank());
  const res = await request(app).patch(setPath(3)).set(...auth()).send({ weightKg: 0, reps: 12, effort: "easy", done: true });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.session.exercises[0].sets[3].weightKg, 0);
  assert.equal(res.body.data.session.exercises[0].sets[3].done, true);
});

test("PATCH set: unticking clears completedAt and drops the set from the totals", async () => {
  stored.exercises[0].sets[0].completedAt = new Date();
  const res = await request(app).patch(setPath(0)).set(...auth()).send({ done: false });
  assert.equal(res.status, 200);
  const unticked = res.body.data.session.exercises[0].sets[0];
  assert.equal(unticked.done, false);
  assert.equal(unticked.completedAt, null);
  assert.equal(res.body.data.session.totals.setsDone, 1);
  assert.equal(res.body.data.session.totals.volumeKg, 437.5);
  // The values stay, so the user can tick it again.
  assert.equal(unticked.weightKg, 62.5);
});

test("PATCH set: editing a ticked set keeps its original completion time", async () => {
  const completedAt = new Date("2026-12-09T10:15:00Z");
  stored.exercises[0].sets[0].completedAt = completedAt;
  const res = await request(app).patch(setPath(0)).set(...auth()).send({ weightKg: 65, done: true });
  assert.equal(res.status, 200);
  const set0 = res.body.data.session.exercises[0].sets[0];
  assert.equal(set0.weightKg, 65);
  assert.equal(set0.completedAt, completedAt.toISOString());
});

test("PATCH set: values can be cleared on a set that isn't ticked", async () => {
  const res = await request(app).patch(setPath(2)).set(...auth()).send({ weightKg: null, reps: null });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.session.exercises[0].sets[2].weightKg, null);
  assert.equal(res.body.data.session.exercises[0].sets[2].reps, null);
});

test("PATCH set: clearing weight or effort on a ticked set is refused", async () => {
  for (const body of [{ weightKg: null }, { effort: null }, { reps: null }]) {
    const res = await request(app).patch(setPath(0)).set(...auth()).send(body);
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  assert.equal(stored.exercises[0].sets[0].weightKg, 62.5);
  assert.equal(saves, 0);
});

test("PATCH set on a finished session: values may change, a same-state done flag is fine, un/ticking is not", async () => {
  stored = finished();

  const same = await request(app).patch(setPath(0)).set(...auth()).send({ done: true, reps: 9 });
  assert.equal(same.status, 200);
  assert.equal(same.body.data.session.exercises[0].sets[0].reps, 9);
  assert.equal(same.body.data.session.edited, true);

  const untick = await request(app).patch(setPath(0)).set(...auth()).send({ done: false });
  assert.equal(untick.status, 409);
  assert.match(untick.body.error.message, /Reopen/);
  assert.equal(stored.exercises[0].sets[0].done, true);

  const tick = await request(app).patch(setPath(2)).set(...auth()).send({ effort: "good", done: true });
  assert.equal(tick.status, 409);
  assert.equal(stored.exercises[0].sets[2].done, false);
});

test("PATCH set on a finished session still can't make a ticked set incomplete", async () => {
  stored = finished();
  const res = await request(app).patch(setPath(0)).set(...auth()).send({ effort: null });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.effort);
});

// ---------- Removing sets ----------

test("remove set takes just that set out and updates the totals", async () => {
  const res = await request(app).delete(setPath(0)).set(...auth());
  assert.equal(res.status, 200);
  assert.equal(res.body.data.session.exercises[0].sets.length, 2);
  assert.equal(res.body.data.session.totals.setsDone, 1);
  assert.equal(res.body.data.session.totals.volumeKg, 437.5);
  assert.equal(saves, 1);
});

test("remove set: unknown or malformed set id is a 404; a finished session is a 409", async () => {
  for (const id of [MISSING_ID, "xyz"]) {
    const res = await request(app).delete(`${exercisePath()}/sets/${id}`).set(...auth());
    assert.equal(res.status, 404, id);
  }
  assert.equal(stored.exercises[0].sets.length, 3);

  stored = finished();
  const closed = await request(app).delete(setPath(0)).set(...auth());
  assert.equal(closed.status, 409);
  assert.equal(stored.exercises[0].sets.length, 3);
});

// ---------- Database errors ----------

test("a duplicate-key error on save (two requests racing to start) becomes a friendly 409", async () => {
  const saveBefore = WorkoutSession.prototype.save;
  WorkoutSession.prototype.save = async () => {
    throw Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
  };
  try {
    const res = await request(app).post("/api/v1/workouts").set(...auth()).send({});
    assert.equal(res.status, 409);
    assert.match(res.body.error.message, /unfinished workout/);
  } finally {
    WorkoutSession.prototype.save = saveBefore;
  }
});

test("a version conflict on save (edited in two tabs) becomes a 409 telling the user to reload", async () => {
  const saveBefore = WorkoutSession.prototype.save;
  WorkoutSession.prototype.save = async function save() {
    throw new mongoose.Error.VersionError(this, 1, ["exercises"]);
  };
  try {
    const res = await request(app).patch(setPath(2)).set(...auth()).send({ reps: 9 });
    assert.equal(res.status, 409);
    assert.match(res.body.error.message, /changed somewhere else/);
  } finally {
    WorkoutSession.prototype.save = saveBefore;
  }
});

test("any other save failure is a 500 that hides internal details", async () => {
  const saveBefore = WorkoutSession.prototype.save;
  WorkoutSession.prototype.save = async () => {
    throw new Error("connection pool exploded at mongo-host-7:27017");
  };
  console.error = () => {}; // the error handler logs unexpected crashes
  try {
    const res = await request(app).patch(base).set(...auth()).send({ name: "x" });
    assert.equal(res.status, 500);
    assert.equal(res.body.error.message, "Something went wrong on the server");
    assert.ok(!JSON.stringify(res.body).includes("mongo-host-7"));
  } finally {
    WorkoutSession.prototype.save = saveBefore;
    console.error = realConsoleError;
  }
});

test("a failed save leaves the response unsent, not a half-applied 200", async () => {
  const saveBefore = WorkoutSession.prototype.save;
  WorkoutSession.prototype.save = async () => {
    throw Object.assign(new Error("dup"), { code: 11000 });
  };
  try {
    const res = await request(app).post(`${base}/finish`).set(...auth());
    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
    assert.equal(res.body.data, undefined);
  } finally {
    WorkoutSession.prototype.save = saveBefore;
  }
});
