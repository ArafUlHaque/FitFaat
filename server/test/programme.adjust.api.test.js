// HTTP tests for programme adjustment and versions (4.8): preview saves nothing,
// saving makes only the accepted changes as a new version, stale previews and
// unknown change ids are refused, and restore copies an old version forward.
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
let ProgrammeVersion;
let WorkoutSession;
let User;
let stored; // the programme findOne "loads"
let saves;
let versions; // version documents "in the database"
let sessions; // workouts "in the database"
const real = {};

const ex = (pattern, exerciseId, name, sets = 3, restSeconds = 90) => ({ pattern, exerciseId, name, sets, reps: "8-10", restSeconds });

before(async () => {
  ({ default: app } = await import("../src/app.js"));
  const { env } = await import("../src/config/env.js");
  ({ Programme } = await import("../src/modules/programmes/programme.model.js"));
  ({ ProgrammeVersion } = await import("../src/modules/programmes/programmeVersion.model.js"));
  ({ WorkoutSession } = await import("../src/modules/workouts/workout.model.js"));
  ({ User } = await import("../src/modules/users/user.model.js"));
  Object.assign(real, {
    findById: User.findById,
    findOne: Programme.findOne,
    save: Programme.prototype.save,
    vCreate: ProgrammeVersion.create,
    vFind: ProgrammeVersion.find,
    vFindOne: ProgrammeVersion.findOne,
    wFind: WorkoutSession.find,
  });
  User.findById = async (id) => ({ _id: id, id });
  Programme.findOne = async (filter) =>
    stored && String(filter.user) === ME && String(filter._id) === PROGRAMME_ID ? stored : null;
  Programme.prototype.save = async function save() {
    saves.push(this.toObject());
    return this;
  };
  ProgrammeVersion.create = async (doc) => {
    const version = new ProgrammeVersion(doc);
    await version.validate();
    if (versions.some((v) => v.number === version.number)) throw Object.assign(new Error("dup"), { code: 11000 });
    versions.push(version);
    return version;
  };
  ProgrammeVersion.find = () => ({
    sort: () => ({ select: async () => [...versions].sort((a, b) => b.number - a.number) }),
  });
  ProgrammeVersion.findOne = async (filter) => versions.find((v) => v.number === filter.number) ?? null;
  WorkoutSession.find = () => ({ select: () => ({ lean: async () => sessions }) });
  token = jwt.sign({ sub: ME }, env.jwtSecret);
});

after(() => {
  User.findById = real.findById;
  Programme.findOne = real.findOne;
  Programme.prototype.save = real.save;
  ProgrammeVersion.create = real.vCreate;
  ProgrammeVersion.find = real.vFind;
  ProgrammeVersion.findOne = real.vFindOne;
  WorkoutSession.find = real.wFind;
});

beforeEach(() => {
  saves = [];
  versions = [];
  sessions = [];
  stored = new Programme({
    _id: new mongoose.Types.ObjectId(PROGRAMME_ID),
    user: ME,
    templateKey: "upper-lower",
    name: "My plan",
    createdAt: new Date("2026-11-01T00:00:00Z"),
    answers: {
      goal: "build_muscle",
      experience: "beginner",
      equipment: ["barbell", "dumbbells", "bench"],
      daysPerWeek: 2,
      trainingDays: ["mon", "thu"],
      sessionMinutes: 60,
    },
    schedule: [
      { weekday: "mon", title: "Upper", exercises: [ex("horizontal_push", 73, "Bench Press"), ex("vertical_push", 566, "Shoulder Press, Barbell")] },
      { weekday: "thu", title: "Lower", exercises: [ex("squat", 615, "Squats")] },
    ],
  });
});

const post = (path, body) =>
  request(app).post(`/api/v1/programmes/${PROGRAMME_ID}${path}`).set("Authorization", `Bearer ${token}`).send(body);
const get = (path) => request(app).get(`/api/v1/programmes/${PROGRAMME_ID}${path}`).set("Authorization", `Bearer ${token}`);

test("preview proposes explained changes and saves nothing", async () => {
  const res = await post("/adjustments/preview", { kind: "equipment", missingEquipment: ["barbell"] });
  assert.equal(res.status, 200);
  const { changes, baseVersion, summary } = res.body.data;
  assert.equal(baseVersion, 1);
  assert.deepEqual(changes.map((c) => c.id), ["swap:mon:0", "swap:mon:1", "swap:thu:0"]);
  assert.ok(changes.every((c) => c.why.length > 10));
  assert.equal(summary, "Adjusted for no barbell");
  assert.equal(saves.length, 0);
  assert.equal(versions.length, 0);
});

test("preview validates its inputs", async () => {
  const res = await post("/adjustments/preview", { kind: "time", sessionMinutes: 5 });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.sessionMinutes);
  const day = await post("/adjustments/preview", { kind: "missed", weekday: "tue" });
  assert.equal(day.status, 400);
  assert.match(day.body.error.details.weekday, /no session on tue/);
});

test("saving makes only the accepted changes, as a new version", async () => {
  const res = await post("/versions", {
    kind: "equipment",
    missingEquipment: ["barbell"],
    accept: ["swap:mon:0"],
    baseVersion: 1,
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.version, 2);
  // Version 1 is the programme as it was; version 2 has the one swap.
  assert.deepEqual(versions.map((v) => [v.number, v.reason]), [[1, "created"], [2, "equipment"]]);
  assert.equal(versions[0].schedule[0].exercises[0].name, "Bench Press");
  const saved = saves.at(-1);
  assert.equal(saved.version, 2);
  assert.equal(saved.schedule[0].exercises[0].name, "Dumbbell Bench Press");
  assert.equal(saved.schedule[0].exercises[1].name, "Shoulder Press, Barbell", "not accepted, so unchanged");
  assert.deepEqual(saved.answers.equipment, ["dumbbells", "bench"]);
  assert.equal(versions[1].changes.length, 1);
  assert.match(versions[1].changes[0].why, /needs a barbell/);
});

test("a stale preview (the programme changed since) is a 409 and saves nothing", async () => {
  stored.version = 3;
  const res = await post("/versions", { kind: "time", sessionMinutes: 20, accept: ["trim:mon:1"], baseVersion: 2 });
  assert.equal(res.status, 409);
  assert.equal(saves.length, 0);
  assert.equal(versions.length, 0);
});

test("ids that aren't in the proposal are refused", async () => {
  const res = await post("/versions", { kind: "time", sessionMinutes: 60, accept: ["trim:mon:0"], baseVersion: 1 });
  assert.equal(res.status, 400);
  assert.match(res.body.error.details.accept, /Not in the proposal: trim:mon:0/);
  assert.equal(versions.length, 0);
});

test("moving a missed day also moves it in the training days", async () => {
  const preview = await post("/adjustments/preview", { kind: "missed", weekday: "mon" });
  assert.equal(preview.status, 200);
  const [change] = preview.body.data.changes;
  const res = await post("/versions", { kind: "missed", weekday: "mon", accept: [change.id], baseVersion: 1 });
  assert.equal(res.status, 201);
  const saved = saves.at(-1);
  const to = change.after.weekday;
  assert.ok(saved.schedule.some((d) => d.weekday === to && d.title === "Upper"));
  assert.ok(saved.answers.trainingDays.includes(to));
  assert.ok(!saved.answers.trainingDays.includes("mon"));
});

test("moving to a day that already has a session is refused", async () => {
  const res = await post("/adjustments/preview", { kind: "missed", weekday: "mon", toWeekday: "thu" });
  assert.equal(res.status, 400);
  assert.match(res.body.error.details.toWeekday, /already has a session/);
});

test("versions list writes version 1 for an older programme; restore copies forward", async () => {
  const list = await get("/versions");
  assert.equal(list.status, 200);
  assert.equal(list.body.data.current, 1);
  assert.equal(list.body.data.versions.length, 1);

  await post("/versions", { kind: "equipment", missingEquipment: ["barbell"], accept: ["swap:thu:0"], baseVersion: 1 });
  const res = await post("/versions/1/restore");
  assert.equal(res.status, 201);
  assert.equal(res.body.data.version, 3);
  assert.equal(versions[2].reason, "restored");
  assert.equal(versions[2].restoredFrom, 1);
  assert.equal(saves.at(-1).schedule[1].exercises[0].name, "Squats");
  assert.deepEqual(saves.at(-1).answers.equipment, ["barbell", "dumbbells", "bench"]);
  // Versions 1 and 2 are untouched.
  assert.equal(versions[1].schedule[1].exercises[0].name, "Dumbbell Goblet Squat");

  const same = await post("/versions/3/restore");
  assert.equal(same.status, 400);
  const missing = await get("/versions/9");
  assert.equal(missing.status, 404);
});

test("missed lists planned days with no workout that week", async () => {
  sessions = [{ weekday: "thu", date: "2026-12-12" }]; // Thursday's, done on Saturday
  const res = await get("/missed?today=2026-12-16");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.missed, [{ weekday: "mon", title: "Upper", date: "2026-12-14" }]);
  const bad = await get("/missed?today=yesterday");
  assert.equal(bad.status, 400);
});

test("someone else's programme is a 404 everywhere", async () => {
  stored = null;
  for (const res of [
    await post("/adjustments/preview", { kind: "time", sessionMinutes: 30 }),
    await get("/versions"),
    await get("/missed"),
    await post("/versions/1/restore"),
  ]) {
    assert.equal(res.status, 404);
  }
});
