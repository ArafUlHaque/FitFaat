// HTTP tests for saved programmes (4.7): editing with PATCH /programmes/:id, GET adding
// swap options, choosing the current programme, the list order, and custom programmes.
// Never reaches MongoDB.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

const ME = "665f1c2b9a1e4b0012345678";
const PROGRAMME_ID = "665f1c2b9a1e4b00bbbbbbbb";

let app;
let token;
let Programme;
let User;
let stored; // the programme findOne "loads", or null
let saves;
let listed; // { filter, sort } passed to Programme.find
let created; // documents Programme.create was given
let versions; // documents ProgrammeVersion.create was given (4.8)
let ProgrammeVersion;
const real = {};

const exercise = (overrides = {}) => ({
  pattern: "squat",
  exerciseId: 203,
  name: "Dumbbell Goblet Squat",
  sets: 3,
  reps: "10",
  restSeconds: 90,
  ...overrides,
});

before(async () => {
  ({ default: app } = await import("../src/app.js"));
  const { env } = await import("../src/config/env.js");
  ({ Programme } = await import("../src/modules/programmes/programme.model.js"));
  ({ User } = await import("../src/modules/users/user.model.js"));
  ({ ProgrammeVersion } = await import("../src/modules/programmes/programmeVersion.model.js"));
  real.versionCreate = ProgrammeVersion.create;
  real.versionDeleteMany = ProgrammeVersion.deleteMany;
  ProgrammeVersion.create = async (doc) => {
    const version = new ProgrammeVersion(doc);
    await version.validate();
    versions.push(version.toObject());
    return version;
  };
  ProgrammeVersion.deleteMany = async () => ({ deletedCount: 0 });
  real.findById = User.findById;
  real.findOne = Programme.findOne;
  real.save = Programme.prototype.save;
  real.find = Programme.find;
  real.create = Programme.create;
  // Build and validate the document like Mongoose would, without saving it.
  Programme.create = async (doc) => {
    const programme = new Programme(doc);
    await programme.validate();
    created.push(programme.toObject());
    return programme;
  };
  Programme.find = (filter) => ({
    sort: async (sort) => {
      listed = { filter, sort };
      return stored ? [stored] : [];
    },
  });
  User.findById = async (id) => ({ _id: id, id });
  Programme.findOne = async (filter) =>
    stored && String(filter.user) === ME && String(filter._id) === PROGRAMME_ID ? stored : null;
  Programme.prototype.save = async function save() {
    saves.push(this.toObject());
    return this;
  };
  token = jwt.sign({ sub: ME }, env.jwtSecret);
});

after(() => {
  User.findById = real.findById;
  Programme.findOne = real.findOne;
  Programme.prototype.save = real.save;
  Programme.find = real.find;
  Programme.create = real.create;
  ProgrammeVersion.create = real.versionCreate;
  ProgrammeVersion.deleteMany = real.versionDeleteMany;
});

beforeEach(() => {
  saves = [];
  created = [];
  versions = [];
  stored = new Programme({
    _id: new mongoose.Types.ObjectId(PROGRAMME_ID),
    user: ME,
    templateKey: "full-body-foundations",
    name: "My plan",
    answers: {
      goal: "build_muscle",
      experience: "beginner",
      equipment: ["dumbbells"],
      daysPerWeek: 2,
      trainingDays: ["mon", "fri"],
      sessionMinutes: 45,
    },
    schedule: [
      { weekday: "mon", title: "Day A", exercises: [exercise()] },
      { weekday: "fri", title: "Day B", exercises: [exercise()] },
    ],
  });
});

const patch = (body, id = PROGRAMME_ID) =>
  request(app).patch(`/api/v1/programmes/${id}`).set("Authorization", `Bearer ${token}`).send(body);

test("GET /programmes/:id adds swap options that fit the saved equipment", async () => {
  const res = await request(app).get(`/api/v1/programmes/${PROGRAMME_ID}`).set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.programme.schedule[0].exercises[0].alternatives, [
    { exerciseId: 1208, name: "Prisoner Squat" },
  ]);
});

test("PATCH with a schedule saves the edited days, Monday first", async () => {
  const res = await patch({
    schedule: [
      { weekday: "fri", title: "Day B", exercises: [exercise({ sets: 5, reps: "5", restSeconds: 180 })] },
      { weekday: "mon", title: "Day A", exercises: [exercise(), exercise({ pattern: null, exerciseId: 92, name: "Hammer Curls" })] },
    ],
  });
  assert.equal(res.status, 200);
  assert.equal(saves.length, 1);
  assert.deepEqual(saves[0].schedule.map((d) => d.weekday), ["mon", "fri"]);
  assert.equal(saves[0].schedule[0].exercises.length, 2);
  assert.equal(saves[0].schedule[1].exercises[0].sets, 5);
  assert.equal(saves[0].name, "My plan"); // left alone
  assert.deepEqual(res.body.data.programme.schedule[0].exercises[1].alternatives, []);
  // 4.8: the old schedule becomes version 1 (the programme predates versions),
  // the edited one version 2.
  assert.deepEqual(versions.map((v) => [v.number, v.reason]), [[1, "created"], [2, "edited"]]);
  assert.equal(versions[0].schedule[0].exercises.length, 1, "version 1 keeps the old schedule");
  assert.equal(versions[1].schedule[0].exercises.length, 2);
  assert.equal(saves[0].version, 2);
});

test("PATCH with the same schedule (only a rename) adds no version", async () => {
  const same = stored.toObject().schedule;
  const res = await patch({ name: "Renamed", schedule: same });
  assert.equal(res.status, 200);
  assert.equal(versions.length, 0);
  assert.equal(saves[0].name, "Renamed");
});

test("PATCH with only a name keeps the schedule", async () => {
  const res = await patch({ name: " Renamed " });
  assert.equal(res.status, 200);
  assert.equal(saves[0].name, "Renamed");
  assert.equal(saves[0].schedule.length, 2);
});

test("PATCH refuses days outside the saved training days and saves nothing", async () => {
  const res = await patch({ schedule: [{ weekday: "tue", title: "Day A", exercises: [exercise()] }] });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details["schedule[0].weekday"]);
  assert.equal(saves.length, 0);
});

test("PATCH with nothing to change is a 400", async () => {
  const res = await patch({ answers: { goal: "lose_fat" } });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.body);
  assert.equal(saves.length, 0);
});

test("PATCH someone else's or a missing programme is a 404", async () => {
  stored = null;
  const res = await patch({ name: "Mine now" });
  assert.equal(res.status, 404);
  assert.equal(saves.length, 0);
});

test("POST /programmes/:id/activate makes it the current programme", async () => {
  stored.activatedAt = new Date("2026-01-01T00:00:00Z");
  const before = Date.now();
  const res = await request(app)
    .post(`/api/v1/programmes/${PROGRAMME_ID}/activate`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 200);
  assert.equal(saves.length, 1);
  assert.ok(saves[0].activatedAt.getTime() >= before);
  assert.equal(saves[0].schedule.length, 2, "nothing else changes");
});

test("activating someone else's or a missing programme is a 404, and needs a token", async () => {
  stored = null;
  const res = await request(app)
    .post(`/api/v1/programmes/${PROGRAMME_ID}/activate`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 404);
  assert.equal(saves.length, 0);
  const noToken = await request(app).post(`/api/v1/programmes/${PROGRAMME_ID}/activate`);
  assert.equal(noToken.status, 401);
});

test("GET /programmes lists only mine, the most recently chosen first", async () => {
  const res = await request(app).get("/api/v1/programmes").set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 200);
  assert.equal(String(listed.filter.user), ME);
  assert.deepEqual(listed.sort, { activatedAt: -1, createdAt: -1 });
  assert.equal(res.body.data.programmes.length, 1);
});

test("a new programme is current straight away", () => {
  const fresh = new Programme({ user: ME, name: "x", templateKey: "k", answers: {}, schedule: [] });
  assert.ok(fresh.activatedAt instanceof Date);
});

const createCustom = (body) =>
  request(app).post("/api/v1/programmes/custom").set("Authorization", `Bearer ${token}`).send(body);

test("POST /programmes/custom saves a programme the user built, with no quiz answers", async () => {
  const res = await createCustom({
    name: "My split",
    schedule: [
      { weekday: "sun", title: "Legs", exercises: [exercise({ pattern: undefined, exerciseId: 92, name: "Hammer Curls" })] },
      { weekday: "tue", title: "Upper", exercises: [exercise()] },
    ],
  });
  assert.equal(res.status, 201);
  assert.equal(created.length, 1);
  assert.equal(created[0].version, 1);
  assert.deepEqual(versions.map((v) => [v.number, v.reason, v.summary]), [[1, "created", "Built by you"]]);
  assert.equal(String(created[0].user), ME);
  assert.equal(created[0].source, "custom");
  assert.equal(created[0].templateKey, undefined);
  assert.equal(created[0].answers, undefined);
  assert.deepEqual(created[0].schedule.map((d) => d.weekday), ["tue", "sun"]);
  assert.ok(created[0].activatedAt instanceof Date, "it becomes the current programme");
  assert.equal(res.body.data.programme.source, "custom");
});

test("POST /programmes/custom reports a missing name and empty days, and needs a token", async () => {
  const res = await createCustom({ schedule: [{ weekday: "mon", title: "Day A", exercises: [] }] });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.name);
  assert.ok(res.body.error.details["schedule[0].exercises"]);
  assert.equal(created.length, 0);
  const noToken = await request(app).post("/api/v1/programmes/custom").send({ name: "x", schedule: [] });
  assert.equal(noToken.status, 401);
});

test("a custom programme can be edited onto any weekday and has no swap options", async () => {
  stored = new Programme({
    _id: new mongoose.Types.ObjectId(PROGRAMME_ID),
    user: ME,
    source: "custom",
    name: "My split",
    schedule: [{ weekday: "mon", title: "Day A", exercises: [exercise({ pattern: undefined })] }],
  });
  const res = await patch({
    schedule: [
      { weekday: "mon", title: "Day A", exercises: [exercise({ pattern: undefined })] },
      { weekday: "sat", title: "Day B", exercises: [exercise({ pattern: undefined })] },
      { weekday: "sun", title: "Day C", exercises: [exercise({ pattern: undefined })] },
    ],
  });
  assert.equal(res.status, 200);
  assert.deepEqual(saves[0].schedule.map((d) => d.weekday), ["mon", "sat", "sun"]);
  assert.deepEqual(res.body.data.programme.schedule[0].exercises[0].alternatives, []);
});

test("a generated programme still needs its template and answers", async () => {
  const generated = new Programme({ user: ME, name: "x", schedule: [] });
  await assert.rejects(generated.validate(), (error) => {
    assert.ok(error.errors.templateKey);
    assert.ok(error.errors["answers.goal"]);
    return true;
  });
});
