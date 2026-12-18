import { beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { User } from "../src/modules/users/user.model.js";
import { MeasurementLog } from "../src/modules/measurements/measurement.model.js";
import {
  ActivityLog,
  ActivityPreference,
  DEFAULT_DAILY_STEP_GOAL,
  DailySteps,
} from "../src/modules/activities/activity.model.js";
import {
  DEFAULT_WEIGHT_KG,
  calculateActivityMetrics,
  selectMet,
} from "../src/modules/activities/activity.calories.js";

function mockQuery(result) {
  const query = {
    sort() {
      return query;
    },
    lean: async () => result,
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return query;
}

function wrapDoc(doc) {
  return {
    ...doc,
    toJSON() {
      return {
        id: doc._id.toString(),
        user: doc.user,
        type: doc.type,
        date: doc.date,
        durationMinutes: doc.durationMinutes,
        distanceKm: doc.distanceKm,
        notes: doc.notes,
        estimatedCalories: doc.estimatedCalories,
        isCalorieEstimate: doc.isCalorieEstimate,
        metUsed: doc.metUsed,
        weightUsedKg: doc.weightUsedKg,
        weightSource: doc.weightSource,
        paceMinPerKm: doc.paceMinPerKm,
        speedKmh: doc.speedKmh,
        steps: doc.steps,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      };
    },
  };
}

describe("Feature 4.6: Pure MET Calorie & Pace Calculations", () => {
  it("calculates walking with and without distance across speed bands", () => {
    assert.equal(selectMet("walking", null), 3.5);
    assert.equal(selectMet("walking", 3.2), 2.8);
    assert.equal(selectMet("walking", 4.8), 3.5);
    assert.equal(selectMet("walking", 6.0), 4.3);
    assert.equal(selectMet("walking", 7.0), 5.0);

    const withDist = calculateActivityMetrics({
      type: "walking",
      durationMinutes: 60,
      distanceKm: 5,
      weightKg: 80,
    });
    assert.equal(withDist.metUsed, 3.5);
    assert.equal(withDist.speedKmh, 5);
    assert.equal(withDist.paceMinPerKm, 12);
    assert.equal(withDist.estimatedCalories, Math.round(3.5 * 80 * 1));
    assert.equal(withDist.isCalorieEstimate, true);

    const noDist = calculateActivityMetrics({
      type: "walking",
      durationMinutes: 30,
      distanceKm: null,
      weightKg: 70,
    });
    assert.equal(noDist.metUsed, 3.5);
    assert.equal(noDist.speedKmh, null);
    assert.equal(noDist.paceMinPerKm, null);
    assert.equal(noDist.estimatedCalories, Math.round(3.5 * 70 * 0.5));
  });

  it("calculates running, cycling, and other metrics accurately", () => {
    const run = calculateActivityMetrics({
      type: "running",
      durationMinutes: 30,
      distanceKm: 5,
      weightKg: 70,
    });
    // 5 km in 0.5 h = 10 km/h -> 9.8 MET
    assert.equal(run.speedKmh, 10);
    assert.equal(run.paceMinPerKm, 6);
    assert.equal(run.metUsed, 9.8);
    assert.equal(run.estimatedCalories, Math.round(9.8 * 70 * 0.5));

    const cycle = calculateActivityMetrics({
      type: "cycling",
      durationMinutes: 60,
      distanceKm: 20,
      weightKg: 75,
    });
    // 20 km/h -> 8.0 MET, paceMinPerKm is null for cycling
    assert.equal(cycle.speedKmh, 20);
    assert.equal(cycle.paceMinPerKm, null);
    assert.equal(cycle.metUsed, 8.0);
    assert.equal(cycle.estimatedCalories, 600);

    const other = calculateActivityMetrics({
      type: "other",
      durationMinutes: 40,
      distanceKm: 0,
      weightKg: 70,
    });
    assert.equal(other.metUsed, 4.5);
    assert.equal(other.speedKmh, null);
    assert.equal(other.paceMinPerKm, null);
    assert.equal(other.estimatedCalories, Math.round(4.5 * 70 * (40 / 60)));
  });
});

describe("Feature 4.6: Activity Tracking API", () => {
  const userAId = new mongoose.Types.ObjectId();
  const userBId = new mongoose.Types.ObjectId();
  const tokenA = jwt.sign({ sub: userAId.toString() }, env.jwtSecret, { expiresIn: "1h" });
  const tokenB = jwt.sign({ sub: userBId.toString() }, env.jwtSecret, { expiresIn: "1h" });

  let db;

  beforeEach(() => {
    mock.restoreAll();
    db = {
      users: new Map([
        [userAId.toString(), { _id: userAId, id: userAId.toString(), name: "User A", email: "a@test.com" }],
        [userBId.toString(), { _id: userBId, id: userBId.toString(), name: "User B", email: "b@test.com" }],
      ]),
      measurements: [],
      activities: [],
      dailySteps: [],
      preferences: new Map(),
    };

    mock.method(User, "findById", async (id) => db.users.get(String(id)) || null);

    mock.method(MeasurementLog, "findOne", (filter) => {
      const uid = String(filter.userId);
      const matches = db.measurements
        .filter((m) => String(m.userId) === uid)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      return mockQuery(matches[0] || null);
    });

    mock.method(ActivityLog, "find", (filter) => {
      const uid = String(filter.user);
      const results = db.activities
        .filter((a) => {
          if (String(a.user) !== uid) return false;
          if (filter.type && a.type !== filter.type) return false;
          if (filter.date?.$gte && a.date < filter.date.$gte) return false;
          if (filter.date?.$lte && a.date > filter.date.$lte) return false;
          return true;
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
        .map((a) => wrapDoc(a));
      return mockQuery(results);
    });

    mock.method(ActivityLog, "create", async (payload) => {
      const now = new Date();
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        ...payload,
        createdAt: now,
        updatedAt: now,
      };
      db.activities.push(doc);
      return wrapDoc(doc);
    });

    mock.method(ActivityLog, "findOne", async (filter) => {
      const id = String(filter._id);
      const uid = String(filter.user);
      const found = db.activities.find((a) => a._id.toString() === id && String(a.user) === uid);
      if (!found) return null;
      const wrapped = wrapDoc(found);
      wrapped.save = async () => {
        Object.assign(found, {
          type: wrapped.type,
          date: wrapped.date,
          durationMinutes: wrapped.durationMinutes,
          distanceKm: wrapped.distanceKm,
          notes: wrapped.notes,
          estimatedCalories: wrapped.estimatedCalories,
          isCalorieEstimate: wrapped.isCalorieEstimate,
          metUsed: wrapped.metUsed,
          weightUsedKg: wrapped.weightUsedKg,
          weightSource: wrapped.weightSource,
          speedKmh: wrapped.speedKmh,
          paceMinPerKm: wrapped.paceMinPerKm,
          updatedAt: new Date(),
        });
        return wrapDoc(found);
      };
      return wrapped;
    });

    mock.method(ActivityLog, "findOneAndDelete", async (filter) => {
      const id = String(filter._id);
      const uid = String(filter.user);
      const idx = db.activities.findIndex((a) => a._id.toString() === id && String(a.user) === uid);
      if (idx === -1) return null;
      const [removed] = db.activities.splice(idx, 1);
      return wrapDoc(removed);
    });

    mock.method(DailySteps, "find", (filter) => {
      const uid = String(filter.user);
      const results = db.dailySteps
        .filter((s) => {
          if (String(s.user) !== uid) return false;
          if (filter.date?.$gte && s.date < filter.date.$gte) return false;
          if (filter.date?.$lte && s.date > filter.date.$lte) return false;
          return true;
        })
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((s) => wrapDoc(s));
      return mockQuery(results);
    });

    mock.method(DailySteps, "findOne", (filter) => {
      const uid = String(filter.user);
      const found = db.dailySteps.find((s) => String(s.user) === uid && s.date === filter.date);
      return mockQuery(found ? wrapDoc(found) : null);
    });

    mock.method(DailySteps, "findOneAndUpdate", async (filter, update, options = {}) => {
      const uid = String(filter.user);
      const setData = update.$set || {};
      let existing = db.dailySteps.find((s) => String(s.user) === uid && s.date === filter.date);
      if (existing) {
        existing.steps = setData.steps;
        existing.updatedAt = new Date();
      } else if (options.upsert) {
        const now = new Date();
        existing = {
          _id: new mongoose.Types.ObjectId(),
          user: filter.user,
          date: filter.date,
          steps: setData.steps,
          createdAt: now,
          updatedAt: now,
        };
        db.dailySteps.push(existing);
      }
      return existing ? wrapDoc(existing) : null;
    });

    mock.method(DailySteps, "findOneAndDelete", async (filter) => {
      const uid = String(filter.user);
      const idx = db.dailySteps.findIndex((s) => String(s.user) === uid && s.date === filter.date);
      if (idx === -1) return null;
      const [removed] = db.dailySteps.splice(idx, 1);
      return wrapDoc(removed);
    });

    mock.method(ActivityPreference, "findOne", (filter) => {
      const uid = String(filter.user);
      return mockQuery(db.preferences.get(uid) || null);
    });

    mock.method(ActivityPreference, "findOneAndUpdate", async (filter, update) => {
      const uid = String(filter.user);
      const goal = update.$set?.dailyStepGoal ?? DEFAULT_DAILY_STEP_GOAL;
      const doc = { user: filter.user, dailyStepGoal: goal };
      db.preferences.set(uid, doc);
      return doc;
    });
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res1 = await request(app).get("/api/v1/activities");
    assert.equal(res1.status, 401);

    const res2 = await request(app)
      .post("/api/v1/activities")
      .send({ type: "walking", date: "2026-12-10", durationMinutes: 30 });
    assert.equal(res2.status, 401);

    const res3 = await request(app).put("/api/v1/activities/steps/2026-12-10").send({ steps: 5000 });
    assert.equal(res3.status, 401);
  });

  it("creates activity using 70 kg default when no MeasurementLog exists, and uses MeasurementLog weight when present", async () => {
    const defaultRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        type: "running",
        date: "2026-12-10",
        durationMinutes: 30,
        distanceKm: 5,
        notes: "Morning run",
      });

    assert.equal(defaultRes.status, 201);
    assert.equal(defaultRes.body.success, true);
    const act1 = defaultRes.body.data.activity;
    assert.equal(act1.weightUsedKg, DEFAULT_WEIGHT_KG);
    assert.equal(act1.weightSource, "default");
    assert.equal(act1.isCalorieEstimate, true);
    assert.equal(act1.metUsed, 9.8);
    assert.equal(act1.estimatedCalories, Math.round(9.8 * 70 * 0.5));

    // Add a MeasurementLog for User A (85 kg)
    db.measurements.push({
      userId: userAId,
      date: new Date("2026-12-11T00:00:00.000Z"),
      weight: 85,
    });

    const measuredRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        type: "running",
        date: "2026-12-11",
        durationMinutes: 30,
        distanceKm: 5,
      });

    assert.equal(measuredRes.status, 201);
    const act2 = measuredRes.body.data.activity;
    assert.equal(act2.weightUsedKg, 85);
    assert.equal(act2.weightSource, "measurement");
    assert.equal(act2.estimatedCalories, Math.round(9.8 * 85 * 0.5));
  });

  it("rejects invalid activity and daily steps inputs with 400", async () => {
    const badType = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ type: "swimming", date: "2026-12-10", durationMinutes: 30 });
    assert.equal(badType.status, 400);
    assert.ok(badType.body.error.details.type);

    const badDate = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ type: "walking", date: "2026-02-30", durationMinutes: 30 });
    assert.equal(badDate.status, 400);
    assert.ok(badDate.body.error.details.date);

    const badDuration = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ type: "walking", date: "2026-12-10", durationMinutes: 0 });
    assert.equal(badDuration.status, 400);
    assert.ok(badDuration.body.error.details.durationMinutes);

    const negDist = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ type: "walking", date: "2026-12-10", durationMinutes: 20, distanceKm: -1 });
    assert.equal(negDist.status, 400);
    assert.ok(negDist.body.error.details.distanceKm);

    const negSteps = await request(app)
      .put("/api/v1/activities/steps/2026-12-10")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ steps: -100 });
    assert.equal(negSteps.status, 400);
    assert.ok(negSteps.body.error.details.steps);
  });

  it("edits an activity and recalculates estimatedCalories, metUsed, speedKmh, and paceMinPerKm", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        type: "walking",
        date: "2026-12-10",
        durationMinutes: 60,
        distanceKm: 3, // 3 km/h -> MET 2.8
      });
    assert.equal(createRes.status, 201);
    const id = createRes.body.data.activity.id;
    assert.equal(createRes.body.data.activity.metUsed, 2.8);

    const patchRes = await request(app)
      .patch(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        type: "running",
        durationMinutes: 30,
        distanceKm: 6, // 12 km/h -> MET 11.5
      });

    assert.equal(patchRes.status, 200);
    const updated = patchRes.body.data.activity;
    assert.equal(updated.type, "running");
    assert.equal(updated.metUsed, 11.5);
    assert.equal(updated.speedKmh, 12);
    assert.equal(updated.paceMinPerKm, 5);
    assert.equal(updated.estimatedCalories, Math.round(11.5 * 70 * 0.5));
  });

  it("enforces cross-user isolation on edit and delete", async () => {
    const createRes = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ type: "cycling", date: "2026-12-10", durationMinutes: 45, distanceKm: 15 });
    const id = createRes.body.data.activity.id;

    // User B cannot patch User A's activity
    const patchOther = await request(app)
      .patch(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ durationMinutes: 60 });
    assert.equal(patchOther.status, 404);

    // User B cannot delete User A's activity
    const deleteOther = await request(app)
      .delete(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(deleteOther.status, 404);

    // User A can delete their own activity
    const deleteOwn = await request(app)
      .delete(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(deleteOwn.status, 200);
    assert.equal(deleteOwn.body.data.deleted, true);

    // Deleting again returns 404
    const deleteAgain = await request(app)
      .delete(`/api/v1/activities/${id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(deleteAgain.status, 404);
  });

  it("upserts daily steps without duplicating, supports increment, lists, and deletes", async () => {
    const put1 = await request(app)
      .put("/api/v1/activities/steps/2026-12-15")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ steps: 6000 });
    assert.equal(put1.status, 200);
    assert.equal(put1.body.data.dailySteps.steps, 6000);
    assert.equal(db.dailySteps.length, 1);

    // Upsert same date replaces value without creating a duplicate
    const put2 = await request(app)
      .put("/api/v1/activities/steps/2026-12-15")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ steps: 8500 });
    assert.equal(put2.status, 200);
    assert.equal(put2.body.data.dailySteps.steps, 8500);
    assert.equal(db.dailySteps.length, 1);

    // Increment mode adds to existing steps
    const putInc = await request(app)
      .put("/api/v1/activities/steps/2026-12-15")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ steps: 1500, mode: "increment" });
    assert.equal(putInc.status, 200);
    assert.equal(putInc.body.data.dailySteps.steps, 10000);
    assert.equal(putInc.body.data.mode, "increment");

    const listSteps = await request(app)
      .get("/api/v1/activities/steps?startDate=2026-12-01&endDate=2026-12-31")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(listSteps.status, 200);
    assert.equal(listSteps.body.data.steps.length, 1);
    assert.equal(listSteps.body.data.totalSteps, 10000);

    const delSteps = await request(app)
      .delete("/api/v1/activities/steps/2026-12-15")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(delSteps.status, 200);
    assert.equal(delSteps.body.data.deleted, true);

    const delMissing = await request(app)
      .delete("/api/v1/activities/steps/2026-12-15")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(delMissing.status, 404);
  });

  it("lists activities with filters, weekly summary, weightContext, and calorieNote", async () => {
    const today = new Date().toISOString().slice(0, 10);
    await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ type: "walking", date: today, durationMinutes: 40, distanceKm: 3.2 });
    await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ type: "cycling", date: today, durationMinutes: 30, distanceKm: 10 });
    await request(app)
      .put(`/api/v1/activities/steps/${today}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ steps: 9200 });

    const res = await request(app)
      .get("/api/v1/activities?type=walking")
      .set("Authorization", `Bearer ${tokenA}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.activities.length, 1);
    assert.equal(res.body.data.activities[0].type, "walking");
    assert.equal(res.body.data.summary.activityCount, 2);
    assert.equal(res.body.data.summary.totalDurationMinutes, 70);
    assert.equal(res.body.data.summary.totalDistanceKm, 13.2);
    assert.equal(res.body.data.summary.todaySteps, 9200);
    assert.equal(res.body.data.summary.weeklySteps, 9200);
    assert.deepEqual(res.body.data.weightContext, { weightKg: 70, weightSource: "default" });
    assert.match(res.body.data.calorieNote, /MET-based estimates/i);
  });

  it("returns default dailyStepGoal (8000), updates custom goal via PUT /steps/goal, and rejects invalid goals", async () => {
    const initialActivities = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(initialActivities.status, 200);
    assert.equal(initialActivities.body.data.summary.dailyStepGoal, 8000);

    const initialSteps = await request(app)
      .get("/api/v1/activities/steps")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(initialSteps.status, 200);
    assert.equal(initialSteps.body.data.dailyStepGoal, 8000);

    // Invalid goals rejected with 400
    for (const badGoal of [50, 250000, 8500.5, "abc", null]) {
      const badRes = await request(app)
        .put("/api/v1/activities/steps/goal")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ dailyStepGoal: badGoal });
      assert.equal(badRes.status, 400);
      assert.ok(badRes.body.error.details.dailyStepGoal);
    }

    // Valid custom goal persists and does not collide with /steps/:date
    const updateRes = await request(app)
      .put("/api/v1/activities/steps/goal")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ dailyStepGoal: 10500 });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.dailyStepGoal, 10500);

    const afterActivities = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(afterActivities.status, 200);
    assert.equal(afterActivities.body.data.summary.dailyStepGoal, 10500);

    const afterSteps = await request(app)
      .get("/api/v1/activities/steps")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(afterSteps.status, 200);
    assert.equal(afterSteps.body.data.dailyStepGoal, 10500);
  });

  it("preserves decimal durationMinutes (e.g. 1.6 for 1m 36s) on create, edit, and weekly summary", async () => {
    const today = new Date().toISOString().slice(0, 10);

    const create1 = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        type: "running",
        date: today,
        durationMinutes: 1.6,
        distanceKm: 0.4,
      });
    assert.equal(create1.status, 201);
    assert.equal(create1.body.data.activity.durationMinutes, 1.6);
    assert.equal(create1.body.data.activity.speedKmh, 15);
    assert.equal(create1.body.data.activity.paceMinPerKm, 4);

    const create2 = await request(app)
      .post("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        type: "walking",
        date: today,
        durationMinutes: 1.25,
      });
    assert.equal(create2.status, 201);
    assert.equal(create2.body.data.activity.durationMinutes, 1.25);

    const listRes = await request(app)
      .get("/api/v1/activities")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.summary.totalDurationMinutes, 2.85);

    // Edit with decimal duration
    const editRes = await request(app)
      .patch(`/api/v1/activities/${create1.body.data.activity.id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ durationMinutes: 2.5 });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.activity.durationMinutes, 2.5);
  });
});
