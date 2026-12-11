import { after, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";

import app from "../../app.js";
import { env } from "../../config/env.js";
import { User } from "../users/user.model.js";
import { Subscription } from "../subscriptions/subscription.model.js";
import { WorkoutSession } from "../workouts/workout.model.js";
import { Programme } from "../programmes/programme.model.js";
import { MeasurementLog } from "../measurements/measurement.model.js";
import { FitnessGoal } from "../goals/goal.model.js";
import { WeeklySuggestionResponse } from "./weeklySuggestionResponse.model.js";

// Helper to build a chainable Mongoose-like query mock (.sort().lean())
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

const freeUserId = new mongoose.Types.ObjectId();
const premiumUserId = new mongoose.Types.ObjectId();
const goalId = new mongoose.Types.ObjectId();

const freeToken = jwt.sign({ sub: freeUserId.toString() }, env.jwtSecret, { expiresIn: "1h" });
const premiumToken = jwt.sign({ sub: premiumUserId.toString() }, env.jwtSecret, { expiresIn: "1h" });

// In-memory store per test
let db = {};

function resetDb() {
  db = {
    users: new Map([
      [freeUserId.toString(), { _id: freeUserId, id: freeUserId.toString(), name: "Free User", email: "free@test.com" }],
      [premiumUserId.toString(), { _id: premiumUserId, id: premiumUserId.toString(), name: "Premium User", email: "prem@test.com" }],
    ]),
    subscriptions: [],
    workouts: [],
    programmes: [],
    measurements: [],
    goals: [],
    suggestionResponses: [],
  };
}

describe("Feature 4.11: Weekly Review and Suggestions API", () => {
  beforeEach(() => {
    mock.restoreAll();
    resetDb();

    mock.method(User, "findById", async (id) => {
      return db.users.get(String(id)) || null;
    });

    mock.method(Subscription, "updateMany", async () => ({ modifiedCount: 0 }));
    mock.method(Subscription, "findOne", (filter) => {
      const uid = String(filter.userId);
      const now = new Date();
      const match = db.subscriptions.find(
        (s) => String(s.userId) === uid && s.status === "active" && s.endDate >= now,
      );
      return mockQuery(match || null);
    });

    mock.method(WorkoutSession, "find", (filter) => {
      const uid = String(filter.user);
      const start = filter.date?.$gte;
      const end = filter.date?.$lte;
      const results = db.workouts.filter(
        (w) =>
          String(w.user) === uid &&
          w.status === filter.status &&
          w.date >= start &&
          w.date <= end,
      );
      return mockQuery(results);
    });

    mock.method(Programme, "findOne", (filter) => {
      const uid = String(filter.user);
      const match = db.programmes.find((p) => String(p.user) === uid) || null;
      return mockQuery(match);
    });

    mock.method(MeasurementLog, "find", (filter) => {
      const uid = String(filter.userId);
      const gte = filter.date?.$gte;
      const lte = filter.date?.$lte;
      const results = db.measurements
        .filter((m) => String(m.userId) === uid && m.date >= gte && m.date <= lte)
        .sort((a, b) => a.date.getTime() - b.date.getTime());
      return mockQuery(results);
    });

    mock.method(MeasurementLog, "findOne", (filter) => {
      const uid = String(filter.userId);
      const lte = filter.date?.$lte;
      const results = db.measurements
        .filter((m) => String(m.userId) === uid && (!lte || m.date <= lte))
        .sort((a, b) => b.date.getTime() - a.date.getTime());
      return mockQuery(results[0] || null);
    });

    mock.method(FitnessGoal, "findOne", (filter) => {
      const uid = String(filter.userId);
      const match =
        db.goals.find((g) => String(g.userId) === uid && g.status === filter.status) || null;
      return mockQuery(match);
    });

    mock.method(WeeklySuggestionResponse, "find", (filter) => {
      const uid = String(filter.user);
      const ws = filter.weekStart.getTime();
      const results = db.suggestionResponses.filter(
        (r) => String(r.user) === uid && r.weekStart.getTime() === ws,
      );
      return mockQuery(results);
    });

    mock.method(WeeklySuggestionResponse, "findOneAndUpdate", async (filter, update) => {
      const uid = String(filter.user);
      const ws = filter.weekStart.getTime();
      const rk = filter.ruleKey;
      let existing = db.suggestionResponses.find(
        (r) => String(r.user) === uid && r.weekStart.getTime() === ws && r.ruleKey === rk,
      );
      if (existing) {
        existing.status = update.$set.status;
        existing.respondedAt = update.$set.respondedAt;
        existing.updatedAt = new Date();
      } else {
        existing = {
          id: new mongoose.Types.ObjectId().toString(),
          user: filter.user,
          weekStart: filter.weekStart,
          ruleKey: rk,
          status: update.$set.status,
          respondedAt: update.$set.respondedAt,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.suggestionResponses.push(existing);
      }
      return existing;
    });
  });

  after(() => {
    mock.restoreAll();
  });

  it("1. Free user GET returns 200, isPremium: false, accurate comparisons, explicit null/[] for empty categories, and suggestions: []", async () => {
    // Seed 4.4 workout and 4.3 goal + measurements for free user, NO programme & NO activity
    db.workouts.push({
      user: freeUserId,
      status: "completed",
      date: "2026-12-08",
      durationMinutes: 50,
      exercises: [
        {
          exerciseId: 101,
          name: "Squat",
          sets: [
            { weightKg: 100, reps: 5, effort: "good", done: true },
            { weightKg: 100, reps: 5, effort: "good", done: true },
            { weightKg: 110, reps: 3, effort: "hard", done: false }, // not done -> ignored
          ],
        },
      ],
    });

    db.goals.push({
      _id: goalId,
      userId: freeUserId,
      status: "active",
      goalType: "weight_loss",
      startWeight: 82,
      targetWeight: 78,
      startDate: new Date("2026-12-01T00:00:00.000Z"),
      targetDate: null,
    });

    db.measurements.push(
      { userId: freeUserId, date: new Date("2026-12-07T08:00:00.000Z"), weight: 81.2 },
      { userId: freeUserId, date: new Date("2026-12-11T08:00:00.000Z"), weight: 80.5 },
    );

    const res = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${freeToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);

    const { weekRange, isPremium, comparison, suggestions } = res.body.data;
    assert.equal(isPremium, false);
    assert.deepEqual(suggestions, []);
    assert.equal(weekRange.start, "2026-12-07");
    assert.equal(weekRange.end, "2026-12-13");

    // Workouts pillar
    assert.equal(comparison.workouts.completedCount, 1);
    assert.equal(comparison.workouts.plannedCount, null);
    assert.equal(comparison.workouts.totalSets, 2);
    assert.equal(comparison.workouts.totalDurationMinutes, 50);
    assert.equal(comparison.workouts.deltas, null);

    // Exercises pillar
    assert.equal(comparison.exercises.length, 1);
    assert.equal(comparison.exercises[0].name, "Squat");
    assert.equal(comparison.exercises[0].totalVolumeKg, 1000);
    assert.equal(comparison.exercises[0].maxWeightKg, 100);
    assert.equal(comparison.exercises[0].avgEffortScore, 2);

    // Activity pillar (4.6 not present -> null)
    assert.equal(comparison.activity, null);

    // Goals pillar
    assert.equal(comparison.goals.weeklyWeightDeltaKg, -0.7);
    assert.equal(comparison.goals.remainingWeightKg, 2.5);
    assert.equal(comparison.goals.progressPercent, 37.5);
    assert.equal(comparison.goals.paceStatus, "on_track");
  });

  it("2. Week window navigation shifts the 7-day Monday-Sunday window and recalculates comparisons", async () => {
    db.workouts.push(
      {
        user: freeUserId,
        status: "completed",
        date: "2026-11-30", // Monday of previous week
        durationMinutes: 40,
        exercises: [
          {
            exerciseId: 101,
            name: "Squat",
            sets: [{ weightKg: 80, reps: 5, effort: "easy", done: true }],
          },
        ],
      },
      {
        user: freeUserId,
        status: "completed",
        date: "2026-12-09", // Wednesday of next week
        durationMinutes: 55,
        exercises: [
          {
            exerciseId: 101,
            name: "Squat",
            sets: [{ weightKg: 90, reps: 5, effort: "good", done: true }],
          },
        ],
      },
    );

    // Querying a mid-week date (2026-12-02) normalizes to Monday 2026-11-30 .. Sunday 2026-12-06
    const week1Res = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-02")
      .set("Authorization", `Bearer ${freeToken}`);

    assert.equal(week1Res.status, 200);
    assert.equal(week1Res.body.data.weekRange.start, "2026-11-30");
    assert.equal(week1Res.body.data.weekRange.end, "2026-12-06");
    assert.equal(week1Res.body.data.comparison.workouts.completedCount, 1);
    assert.equal(week1Res.body.data.comparison.exercises[0].totalVolumeKg, 400);

    // Querying 2026-12-07 shifts to 2026-12-07 .. 2026-12-13 and computes WoW delta vs 2026-11-30
    const week2Res = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${freeToken}`);

    assert.equal(week2Res.status, 200);
    assert.equal(week2Res.body.data.weekRange.start, "2026-12-07");
    assert.equal(week2Res.body.data.comparison.exercises[0].totalVolumeKg, 450);
    assert.equal(week2Res.body.data.comparison.exercises[0].deltas.volumeDeltaKg, 50);

    // Invalid weekStart returns 400
    const badRes = await request(app)
      .get("/api/v1/weekly-review?weekStart=not-a-date")
      .set("Authorization", `Bearer ${freeToken}`);
    assert.equal(badRes.status, 400);
  });

  it("3. Server-side Premium gate returns 403 Forbidden when Free user calls PATCH", async () => {
    const res = await request(app)
      .patch("/api/v1/weekly-review/suggestions/progressive_overload:192:2026-12-07")
      .set("Authorization", `Bearer ${freeToken}`)
      .send({ weekStart: "2026-12-07", status: "accepted" });

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  it("4. Premium user receives data-backed suggestions citing real recorded numbers (and none for empty categories)", async () => {
    db.subscriptions.push({
      userId: premiumUserId,
      status: "active",
      endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    // Programme with 4 planned days -> user only completes 2 -> triggers consistency_drop
    db.programmes.push({
      user: premiumUserId,
      schedule: [{ weekday: "mon" }, { weekday: "tue" }, { weekday: "thu" }, { weekday: "sat" }],
    });

    // Repeated exercise (2 sessions) with "easy" effort -> triggers progressive_overload
    db.workouts.push(
      {
        user: premiumUserId,
        status: "completed",
        date: "2026-12-07",
        durationMinutes: 45,
        exercises: [
          {
            exerciseId: 192,
            name: "Barbell Bench Press",
            sets: [
              { weightKg: 75, reps: 8, effort: "easy", done: true },
              { weightKg: 75, reps: 8, effort: "easy", done: true },
            ],
          },
        ],
      },
      {
        user: premiumUserId,
        status: "completed",
        date: "2026-12-10",
        durationMinutes: 45,
        exercises: [
          {
            exerciseId: 192,
            name: "Barbell Bench Press",
            sets: [{ weightKg: 75, reps: 8, effort: "easy", done: true }],
          },
        ],
      },
    );

    // Active weight loss goal moving away (+0.4 kg) -> triggers goal_pace
    db.goals.push({
      _id: goalId,
      userId: premiumUserId,
      status: "active",
      goalType: "weight_loss",
      startWeight: 82,
      targetWeight: 76,
    });
    db.measurements.push(
      { userId: premiumUserId, date: new Date("2026-12-07T08:00:00.000Z"), weight: 80.1 },
      { userId: premiumUserId, date: new Date("2026-12-11T08:00:00.000Z"), weight: 80.5 },
    );

    const res = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${premiumToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.isPremium, true);

    const { suggestions } = res.body.data;
    assert.equal(suggestions.length, 3);

    const overload = suggestions.find((s) => s.ruleKey === "progressive_overload:192:2026-12-07");
    assert.ok(overload);
    assert.equal(overload.category, "performance");
    assert.equal(overload.status, "pending");
    assert.match(overload.explanation, /Barbell Bench Press/);
    assert.match(overload.explanation, /75 kg/);
    assert.match(overload.explanation, /2 sessions/);

    const consistency = suggestions.find((s) => s.ruleKey === "consistency_drop:2026-12-07");
    assert.ok(consistency);
    assert.equal(consistency.category, "workout");
    assert.match(consistency.explanation, /2 of 4 planned sessions/);

    const goalPace = suggestions.find((s) => s.ruleKey === `goal_pace:${goalId.toString()}:2026-12-07`);
    assert.ok(goalPace);
    assert.equal(goalPace.category, "goal");
    assert.match(goalPace.explanation, /\+0\.4 kg/);
    assert.match(goalPace.explanation, /76 kg/);

    // No activity suggestion since 4.6 activity is null
    assert.equal(suggestions.some((s) => s.category === "activity"), false);
  });

  it("5. Accept / Dismiss persistence via PATCH persists across subsequent GET calls", async () => {
    db.subscriptions.push({
      userId: premiumUserId,
      status: "active",
      endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    db.programmes.push({
      user: premiumUserId,
      schedule: [{ weekday: "mon" }, { weekday: "wed" }, { weekday: "fri" }],
    });

    db.workouts.push(
      {
        user: premiumUserId,
        status: "completed",
        date: "2026-12-07",
        durationMinutes: 40,
        exercises: [
          {
            exerciseId: 192,
            name: "Barbell Bench Press",
            sets: [{ weightKg: 70, reps: 8, effort: "easy", done: true }],
          },
        ],
      },
      {
        user: premiumUserId,
        status: "completed",
        date: "2026-12-09",
        durationMinutes: 40,
        exercises: [
          {
            exerciseId: 192,
            name: "Barbell Bench Press",
            sets: [{ weightKg: 70, reps: 8, effort: "easy", done: true }],
          },
        ],
      },
    );

    // Accept progressive overload suggestion
    const patchAccept = await request(app)
      .patch("/api/v1/weekly-review/suggestions/progressive_overload:192:2026-12-07")
      .set("Authorization", `Bearer ${premiumToken}`)
      .send({ weekStart: "2026-12-07", status: "accepted" });

    assert.equal(patchAccept.status, 200);
    assert.equal(patchAccept.body.data.response.status, "accepted");

    // Dismiss consistency drop suggestion
    const patchDismiss = await request(app)
      .patch("/api/v1/weekly-review/suggestions/consistency_drop:2026-12-07")
      .set("Authorization", `Bearer ${premiumToken}`)
      .send({ weekStart: "2026-12-07", status: "dismissed" });

    assert.equal(patchDismiss.status, 200);
    assert.equal(patchDismiss.body.data.response.status, "dismissed");

    // Subsequent GET preserves both statuses
    const getRes = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${premiumToken}`);

    assert.equal(getRes.status, 200);
    const { suggestions } = getRes.body.data;
    const overload = suggestions.find((s) => s.ruleKey === "progressive_overload:192:2026-12-07");
    const consistency = suggestions.find((s) => s.ruleKey === "consistency_drop:2026-12-07");
    assert.equal(overload.status, "accepted");
    assert.equal(consistency.status, "dismissed");
  });
});
