import { after, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { User } from "../src/modules/users/user.model.js";
import { Subscription } from "../src/modules/subscriptions/subscription.model.js";
import { WorkoutSession } from "../src/modules/workouts/workout.model.js";
import { Programme } from "../src/modules/programmes/programme.model.js";
import { MeasurementLog } from "../src/modules/measurements/measurement.model.js";
import { FitnessGoal } from "../src/modules/goals/goal.model.js";
import { ActivityLog, DailySteps } from "../src/modules/activities/activity.model.js";
import { WeeklySuggestionResponse } from "../src/modules/weekly-review/weeklySuggestionResponse.model.js";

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
    activities: [],
    dailySteps: [],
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

    mock.method(ActivityLog, "find", (filter) => {
      const uid = String(filter.user);
      const start = filter.date?.$gte;
      const end = filter.date?.$lte;
      const results = db.activities.filter(
        (a) =>
          String(a.user) === uid &&
          (!start || a.date >= start) &&
          (!end || a.date <= end),
      );
      return mockQuery(results);
    });

    mock.method(DailySteps, "find", (filter) => {
      const uid = String(filter.user);
      const start = filter.date?.$gte;
      const end = filter.date?.$lte;
      const results = db.dailySteps.filter(
        (s) =>
          String(s.user) === uid &&
          (!start || s.date >= start) &&
          (!end || s.date <= end),
      );
      return mockQuery(results);
    });

    mock.method(WeeklySuggestionResponse, "find", (filter) => {
      const uid = String(filter.user);
      const ws = filter.weekStart.getTime();
      const results = db.suggestionResponses.filter(
        (r) => String(r.user) === uid && r.weekStart.getTime() === ws,
      );
      return mockQuery(results);
    });

    mock.method(WeeklySuggestionResponse, "findOne", (filter) => {
      const uid = String(filter.user);
      const ws = filter.weekStart.getTime();
      const rk = filter.ruleKey;
      const match =
        db.suggestionResponses.find(
          (r) => String(r.user) === uid && r.weekStart.getTime() === ws && r.ruleKey === rk,
        ) || null;
      return mockQuery(match);
    });

    mock.method(WeeklySuggestionResponse, "findOneAndUpdate", async (filter, update, options = {}) => {
      const uid = String(filter.user);
      const ws = filter.weekStart.getTime();
      const rk = filter.ruleKey;
      const setData = update.$set || {};
      const insertData = update.$setOnInsert || {};
      let existing = db.suggestionResponses.find(
        (r) => String(r.user) === uid && r.weekStart.getTime() === ws && r.ruleKey === rk,
      );
      if (existing) {
        if (setData.status !== undefined) existing.status = setData.status;
        if (setData.respondedAt !== undefined) existing.respondedAt = setData.respondedAt;
        if (setData.completed !== undefined) existing.completed = setData.completed;
        if (setData.completedAt !== undefined) existing.completedAt = setData.completedAt;
        existing.updatedAt = new Date();
      } else if (options.upsert) {
        existing = {
          id: new mongoose.Types.ObjectId().toString(),
          user: filter.user,
          weekStart: filter.weekStart,
          ruleKey: rk,
          status: setData.status,
          respondedAt: setData.respondedAt,
          completed: setData.completed ?? insertData.completed ?? false,
          completedAt: setData.completedAt ?? insertData.completedAt ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.suggestionResponses.push(existing);
      }
      return existing || null;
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
    assert.equal(overload.completed, false);
    assert.equal(consistency.status, "dismissed");
    assert.equal(consistency.completed, false);
  });

  it("6. dailyBreakdown maps Mon-Sun UTC dates accurately and sums to workouts.completedCount", async () => {
    db.workouts.push(
      { user: freeUserId, status: "completed", date: "2026-12-07", durationMinutes: 30, exercises: [] }, // Mon
      { user: freeUserId, status: "completed", date: "2026-12-09", durationMinutes: 40, exercises: [] }, // Wed
      { user: freeUserId, status: "completed", date: "2026-12-09", durationMinutes: 25, exercises: [] }, // Wed (2nd)
      { user: freeUserId, status: "completed", date: "2026-12-13", durationMinutes: 35, exercises: [] }, // Sun
    );

    const res = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${freeToken}`);

    assert.equal(res.status, 200);
    const { completedCount, dailyBreakdown } = res.body.data.comparison.workouts;
    assert.equal(dailyBreakdown.length, 7);
    assert.deepEqual(dailyBreakdown, [
      { day: "Mon", date: "2026-12-07", completedCount: 1 },
      { day: "Tue", date: "2026-12-08", completedCount: 0 },
      { day: "Wed", date: "2026-12-09", completedCount: 2 },
      { day: "Thu", date: "2026-12-10", completedCount: 0 },
      { day: "Fri", date: "2026-12-11", completedCount: 0 },
      { day: "Sat", date: "2026-12-12", completedCount: 0 },
      { day: "Sun", date: "2026-12-13", completedCount: 1 },
    ]);
    const totalFromDaily = dailyBreakdown.reduce((sum, d) => sum + d.completedCount, 0);
    assert.equal(totalFromDaily, completedCount);
  });

  it("7. effortBreakdown returns null when no efforts are logged and accurate counts/percentages when logged", async () => {
    // No effort logged -> null
    db.workouts.push({
      user: freeUserId,
      status: "completed",
      date: "2026-12-07",
      durationMinutes: 30,
      exercises: [
        {
          exerciseId: 101,
          name: "Squat",
          sets: [{ weightKg: 80, reps: 5, done: true }],
        },
      ],
    });

    const emptyEffortRes = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${freeToken}`);

    assert.equal(emptyEffortRes.status, 200);
    assert.equal(emptyEffortRes.body.data.comparison.workouts.effortBreakdown, null);

    // Add 4 done sets with efforts: 2 easy, 1 good, 1 hard (and 1 undone set ignored)
    db.workouts.push({
      user: freeUserId,
      status: "completed",
      date: "2026-12-09",
      durationMinutes: 45,
      exercises: [
        {
          exerciseId: 102,
          name: "Deadlift",
          sets: [
            { weightKg: 100, reps: 5, effort: "easy", done: true },
            { weightKg: 100, reps: 5, effort: "easy", done: true },
            { weightKg: 110, reps: 5, effort: "good", done: true },
            { weightKg: 120, reps: 3, effort: "hard", done: true },
            { weightKg: 130, reps: 1, effort: "hard", done: false },
          ],
        },
      ],
    });

    const populatedEffortRes = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${freeToken}`);

    assert.equal(populatedEffortRes.status, 200);
    assert.deepEqual(populatedEffortRes.body.data.comparison.workouts.effortBreakdown, {
      totalLogged: 4,
      buckets: [
        { score: 1, label: "Easy", count: 2, percentage: 50 },
        { score: 2, label: "Good", count: 1, percentage: 25 },
        { score: 3, label: "Hard", count: 1, percentage: 25 },
      ],
    });
  });

  it("8. PATCH toggles completed on accepted suggestion, persists across GET, resets on dismiss, and enforces 400/403", async () => {
    // Free user gets 403 when trying to complete
    const freePatch = await request(app)
      .patch("/api/v1/weekly-review/suggestions/progressive_overload:192:2026-12-07")
      .set("Authorization", `Bearer ${freeToken}`)
      .send({ weekStart: "2026-12-07", completed: true });
    assert.equal(freePatch.status, 403);

    db.subscriptions.push({
      userId: premiumUserId,
      status: "active",
      endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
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

    const ruleKey = "progressive_overload:192:2026-12-07";

    // Cannot complete an unaccepted suggestion -> 400
    const unacceptedRes = await request(app)
      .patch(`/api/v1/weekly-review/suggestions/${ruleKey}`)
      .set("Authorization", `Bearer ${premiumToken}`)
      .send({ weekStart: "2026-12-07", completed: true });
    assert.equal(unacceptedRes.status, 400);

    // Non-boolean completed -> 400
    const invalidBoolRes = await request(app)
      .patch(`/api/v1/weekly-review/suggestions/${ruleKey}`)
      .set("Authorization", `Bearer ${premiumToken}`)
      .send({ weekStart: "2026-12-07", status: "accepted", completed: "yes" });
    assert.equal(invalidBoolRes.status, 400);

    // Accept first
    const acceptRes = await request(app)
      .patch(`/api/v1/weekly-review/suggestions/${ruleKey}`)
      .set("Authorization", `Bearer ${premiumToken}`)
      .send({ weekStart: "2026-12-07", status: "accepted" });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.response.completed, false);

    // Toggle completed: true
    const completeRes = await request(app)
      .patch(`/api/v1/weekly-review/suggestions/${ruleKey}`)
      .set("Authorization", `Bearer ${premiumToken}`)
      .send({ weekStart: "2026-12-07", completed: true });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.data.response.completed, true);
    assert.ok(completeRes.body.data.response.completedAt);

    // Verify GET reflects completed: true
    const getCompletedRes = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${premiumToken}`);
    assert.equal(getCompletedRes.status, 200);
    const suggestionAfterComplete = getCompletedRes.body.data.suggestions.find(
      (s) => s.ruleKey === ruleKey,
    );
    assert.equal(suggestionAfterComplete.completed, true);

    // Dismissing resets completed to false and completedAt to null
    const dismissRes = await request(app)
      .patch(`/api/v1/weekly-review/suggestions/${ruleKey}`)
      .set("Authorization", `Bearer ${premiumToken}`)
      .send({ weekStart: "2026-12-07", status: "dismissed" });
    assert.equal(dismissRes.status, 200);
    assert.equal(dismissRes.body.data.response.status, "dismissed");
    assert.equal(dismissRes.body.data.response.completed, false);
    assert.equal(dismissRes.body.data.response.completedAt, null);

    // Cannot complete a dismissed suggestion -> 400
    const dismissedCompleteRes = await request(app)
      .patch(`/api/v1/weekly-review/suggestions/${ruleKey}`)
      .set("Authorization", `Bearer ${premiumToken}`)
      .send({ weekStart: "2026-12-07", completed: true });
    assert.equal(dismissedCompleteRes.status, 400);
  });

  it("9. Aggregates activity logs and daily steps into comparison.activity when present", async () => {
    db.activities.push(
      {
        _id: new mongoose.Types.ObjectId(),
        user: freeUserId,
        type: "running",
        date: "2026-12-08",
        durationMinutes: 30,
        distanceKm: 5,
        estimatedCalories: 350,
      },
      {
        _id: new mongoose.Types.ObjectId(),
        user: freeUserId,
        type: "walking",
        date: "2026-12-10",
        durationMinutes: 45,
        distanceKm: 3.5,
        estimatedCalories: 185,
      },
    );
    db.dailySteps.push(
      { user: freeUserId, date: "2026-12-08", steps: 8500 },
      { user: freeUserId, date: "2026-12-10", steps: 6500 },
      { user: freeUserId, date: "2026-12-02", steps: 12000 },
    );

    const res = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${freeToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.comparison.activity, {
      totalSteps: 15000,
      activeMinutes: 75,
      totalDistanceKm: 8.5,
      totalEstimatedCalories: 535,
      activityCount: 2,
      previousWeek: {
        totalSteps: 12000,
        activeMinutes: 0,
      },
    });
  });

  it("10. Triggers activity_drop suggestion for Premium users when weekly steps drop > 25%", async () => {
    db.subscriptions.push({
      userId: premiumUserId,
      status: "active",
      endDate: new Date("2027-01-01T00:00:00.000Z"),
    });

    // Previous week: 40,000 steps; target week: 20,000 steps (50% drop > 25%)
    db.dailySteps.push(
      { user: premiumUserId, date: "2026-12-01", steps: 20000 },
      { user: premiumUserId, date: "2026-12-03", steps: 20000 },
      { user: premiumUserId, date: "2026-12-08", steps: 10000 },
      { user: premiumUserId, date: "2026-12-09", steps: 10000 },
    );

    const res = await request(app)
      .get("/api/v1/weekly-review?weekStart=2026-12-07")
      .set("Authorization", `Bearer ${premiumToken}`);

    assert.equal(res.status, 200);
    const activityDrop = res.body.data.suggestions.find((s) =>
      s.ruleKey.startsWith("activity_drop:"),
    );
    assert.ok(activityDrop, "Expected activity_drop suggestion to be generated");
    assert.equal(activityDrop.category, "activity");
    assert.match(activityDrop.explanation, /50%/);
    assert.match(activityDrop.explanation, /40000/);
    assert.match(activityDrop.explanation, /20000/);
  });
});
