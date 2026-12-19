import { ApiError } from "../../utils/ApiError.js";
import { Subscription } from "../subscriptions/subscription.model.js";
import { WorkoutSession } from "../workouts/workout.model.js";
import { Programme } from "../programmes/programme.model.js";
import { MeasurementLog } from "../measurements/measurement.model.js";
import { FitnessGoal } from "../goals/goal.model.js";
import { ActivityLog, DailySteps } from "../activities/activity.model.js";
import { WeeklySuggestionResponse } from "./weeklySuggestionResponse.model.js";
import { generateSuggestions } from "./suggestions.engine.js";

const EFFORT_SCORES = {
  easy: 1,
  good: 2,
  hard: 3,
};

const EFFORT_BUCKETS = [
  { score: 1, key: "easy", label: "Easy" },
  { score: 2, key: "good", label: "Good" },
  { score: 3, key: "hard", label: "Hard" },
];

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const round2 = (n) => Math.round(n * 100) / 100;
const round1 = (n) => Math.round(n * 10) / 10;

function isValidISODate(raw) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [year, month, day] = raw.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function addDaysISO(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function resolveWeekWindow(rawWeekStart) {
  let targetISO;
  if (rawWeekStart === undefined || rawWeekStart === null || rawWeekStart === "") {
    targetISO = new Date().toISOString().slice(0, 10);
  } else {
    const trimmed = String(rawWeekStart).trim();
    if (!isValidISODate(trimmed)) {
      throw new ApiError(400, "Validation failed", {
        weekStart: "weekStart must be a valid YYYY-MM-DD date",
      });
    }
    targetISO = trimmed;
  }

  const [year, month, day] = targetISO.split("-").map(Number);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceMonday = (utcDay + 6) % 7;

  const startISO = addDaysISO(targetISO, -daysSinceMonday);
  const endISO = addDaysISO(startISO, 6);
  const prevStartISO = addDaysISO(startISO, -7);
  const prevEndISO = addDaysISO(startISO, -1);

  return {
    startISO,
    endISO,
    prevStartISO,
    prevEndISO,
    weekStartDate: new Date(`${startISO}T00:00:00.000Z`),
    weekEndDate: new Date(`${endISO}T23:59:59.999Z`),
    prevWeekStartDate: new Date(`${prevStartISO}T00:00:00.000Z`),
    prevWeekEndDate: new Date(`${prevEndISO}T23:59:59.999Z`),
  };
}

export async function checkIsPremium(userId) {
  const now = new Date();
  await Subscription.updateMany(
    { userId, status: "active", endDate: { $lt: now } },
    { $set: { status: "expired" } },
  );

  const activeSub = await Subscription.findOne({
    userId,
    status: "active",
    endDate: { $gte: now },
  })
    .sort({ endDate: -1 })
    .lean();

  return Boolean(activeSub);
}

function scoreToEffortLabel(score) {
  if (score === null) return null;
  if (score < 1.5) return "easy";
  if (score < 2.5) return "good";
  return "hard";
}

function summarizeSessions(sessions) {
  let completedCount = 0;
  let totalSets = 0;
  let totalDurationMinutes = 0;
  let hasDuration = false;

  const exerciseMap = new Map();
  const dailyCounts = new Map();
  const effortCounts = { easy: 0, good: 0, hard: 0 };

  for (const session of sessions) {
    completedCount += 1;
    if (typeof session.date === "string") {
      dailyCounts.set(session.date, (dailyCounts.get(session.date) || 0) + 1);
    }
    if (typeof session.durationMinutes === "number") {
      totalDurationMinutes += session.durationMinutes;
      hasDuration = true;
    }

    for (const ex of session.exercises || []) {
      const doneSets = (ex.sets || []).filter((s) => s.done);
      if (doneSets.length === 0) continue;

      totalSets += doneSets.length;

      let entry = exerciseMap.get(ex.exerciseId);
      if (!entry) {
        entry = {
          exerciseId: ex.exerciseId,
          name: ex.name,
          sessionCount: 0,
          totalSets: 0,
          totalVolumeKg: 0,
          maxWeightKg: null,
          bestSet: null,
          effortSum: 0,
          effortCount: 0,
        };
        exerciseMap.set(ex.exerciseId, entry);
      }

      entry.sessionCount += 1;
      entry.totalSets += doneSets.length;

      for (const s of doneSets) {
        const w = typeof s.weightKg === "number" ? s.weightKg : 0;
        const r = typeof s.reps === "number" ? s.reps : 0;
        const vol = round2(w * r);
        entry.totalVolumeKg = round2(entry.totalVolumeKg + vol);

        if (typeof s.weightKg === "number") {
          if (entry.maxWeightKg === null || s.weightKg > entry.maxWeightKg) {
            entry.maxWeightKg = s.weightKg;
          }
        }

        if (
          !entry.bestSet ||
          vol > entry.bestSet.volumeKg ||
          (vol === entry.bestSet.volumeKg && w > entry.bestSet.weightKg) ||
          (vol === entry.bestSet.volumeKg &&
            w === entry.bestSet.weightKg &&
            r > entry.bestSet.reps)
        ) {
          entry.bestSet = { weightKg: w, reps: r, volumeKg: vol };
        }

        if (s.effort && EFFORT_SCORES[s.effort] !== undefined) {
          entry.effortSum += EFFORT_SCORES[s.effort];
          entry.effortCount += 1;
          effortCounts[s.effort] += 1;
        }
      }
    }
  }

  return {
    completedCount,
    totalSets,
    totalDurationMinutes: completedCount === 0 ? 0 : hasDuration ? totalDurationMinutes : null,
    exerciseMap,
    dailyCounts,
    effortCounts,
  };
}

function buildDailyBreakdown(startISO, dailyCounts) {
  return DAY_LABELS.map((day, index) => {
    const date = addDaysISO(startISO, index);
    return {
      day,
      date,
      completedCount: dailyCounts.get(date) || 0,
    };
  });
}

function buildEffortBreakdown(effortCounts) {
  const totalLogged = effortCounts.easy + effortCounts.good + effortCounts.hard;
  if (totalLogged === 0) return null;

  return {
    totalLogged,
    buckets: EFFORT_BUCKETS.map(({ score, key, label }) => {
      const count = effortCounts[key];
      return {
        score,
        label,
        count,
        percentage: Math.round((count / totalLogged) * 100),
      };
    }),
  };
}

function buildWorkoutComparison(curr, prev, plannedCount, startISO) {
  const hasPrev = prev.completedCount > 0;
  const durationDelta =
    hasPrev && curr.totalDurationMinutes !== null && prev.totalDurationMinutes !== null
      ? curr.totalDurationMinutes - prev.totalDurationMinutes
      : null;

  return {
    completedCount: curr.completedCount,
    plannedCount,
    completionRatePercent:
      plannedCount !== null && plannedCount > 0
        ? Math.round((curr.completedCount / plannedCount) * 100)
        : null,
    totalSets: curr.totalSets,
    totalDurationMinutes: curr.totalDurationMinutes,
    dailyBreakdown: buildDailyBreakdown(startISO, curr.dailyCounts),
    effortBreakdown: buildEffortBreakdown(curr.effortCounts),
    previousWeek: {
      completedCount: prev.completedCount,
      totalSets: prev.totalSets,
      totalDurationMinutes: prev.totalDurationMinutes,
    },
    deltas: hasPrev
      ? {
          completedCount: curr.completedCount - prev.completedCount,
          totalSets: curr.totalSets - prev.totalSets,
          totalDurationMinutes: durationDelta,
        }
      : null,
  };
}

function buildExercisePerformance(currMap, prevMap) {
  const list = [];
  for (const curr of currMap.values()) {
    const avgEffortScore =
      curr.effortCount > 0 ? round2(curr.effortSum / curr.effortCount) : null;
    const prev = prevMap.get(curr.exerciseId) || null;
    const prevAvgEffort =
      prev && prev.effortCount > 0 ? round2(prev.effortSum / prev.effortCount) : null;

    let deltas = null;
    if (prev) {
      const volumeDeltaKg = round2(curr.totalVolumeKg - prev.totalVolumeKg);
      deltas = {
        volumeDeltaKg,
        volumeDeltaPercent:
          prev.totalVolumeKg > 0
            ? Math.round((volumeDeltaKg / prev.totalVolumeKg) * 100)
            : null,
        maxWeightDeltaKg:
          curr.maxWeightKg !== null && prev.maxWeightKg !== null
            ? round2(curr.maxWeightKg - prev.maxWeightKg)
            : null,
        avgEffortDelta:
          avgEffortScore !== null && prevAvgEffort !== null
            ? round2(avgEffortScore - prevAvgEffort)
            : null,
      };
    }

    list.push({
      exerciseId: curr.exerciseId,
      name: curr.name,
      sessionCount: curr.sessionCount,
      totalSets: curr.totalSets,
      totalVolumeKg: curr.totalVolumeKg,
      maxWeightKg: curr.maxWeightKg,
      bestSet: curr.bestSet,
      avgEffortScore,
      avgEffortLabel: scoreToEffortLabel(avgEffortScore),
      deltas,
    });
  }

  return list.sort((a, b) => b.totalVolumeKg - a.totalVolumeKg);
}

function buildGoalReview(goal, weekMeasurements, latestOverallMeasurement, weekEndDate) {
  if (!goal) return null;

  const firstWeightKg =
    weekMeasurements.length > 0 ? weekMeasurements[0].weight : null;
  const latestWeightKg =
    weekMeasurements.length > 0
      ? weekMeasurements[weekMeasurements.length - 1].weight
      : null;

  const weeklyWeightDeltaKg =
    weekMeasurements.length >= 2
      ? round2(latestWeightKg - firstWeightKg)
      : null;

  const currentWeightKg =
    latestWeightKg !== null
      ? latestWeightKg
      : latestOverallMeasurement
        ? latestOverallMeasurement.weight
        : null;

  const remainingWeightKg =
    currentWeightKg !== null
      ? round2(Math.abs(currentWeightKg - goal.targetWeight))
      : null;

  const totalDelta = goal.targetWeight - goal.startWeight;
  let goalDirection = "maintain";
  if (totalDelta < 0 || /los|cut/i.test(goal.goalType || "")) {
    goalDirection = "lose";
  } else if (totalDelta > 0 || /gain|bulk/i.test(goal.goalType || "")) {
    goalDirection = "gain";
  }

  let progressPercent = null;
  if (currentWeightKg !== null) {
    if (totalDelta === 0) {
      progressPercent = currentWeightKg === goal.targetWeight ? 100 : 0;
    } else {
      const achieved =
        goalDirection === "lose"
          ? goal.startWeight - currentWeightKg
          : currentWeightKg - goal.startWeight;
      const rawPct = (achieved / Math.abs(totalDelta)) * 100;
      progressPercent = round1(Math.min(Math.max(rawPct, 0), 100));
    }
  }

  let paceStatus = "insufficient_data";
  if (currentWeightKg !== null && weeklyWeightDeltaKg !== null) {
    if (goalDirection === "maintain") {
      paceStatus = Math.abs(weeklyWeightDeltaKg) <= 0.3 ? "on_track" : "moving_away";
    } else if (goalDirection === "lose") {
      if (weeklyWeightDeltaKg > 0.1) {
        paceStatus = "moving_away";
      } else if (weeklyWeightDeltaKg >= -0.05) {
        paceStatus = "stalled";
      } else if (goal.targetDate && remainingWeightKg !== null) {
        const msLeft = new Date(goal.targetDate).getTime() - weekEndDate.getTime();
        const weeksLeft = Math.max(1, msLeft / (7 * 24 * 60 * 60 * 1000));
        const requiredWeeklyLoss = remainingWeightKg / weeksLeft;
        paceStatus =
          Math.abs(weeklyWeightDeltaKg) < requiredWeeklyLoss * 0.5
            ? "behind_pace"
            : "on_track";
      } else {
        paceStatus = "on_track";
      }
    } else {
      // gain
      if (weeklyWeightDeltaKg < -0.1) {
        paceStatus = "moving_away";
      } else if (weeklyWeightDeltaKg <= 0.05) {
        paceStatus = "stalled";
      } else if (goal.targetDate && remainingWeightKg !== null) {
        const msLeft = new Date(goal.targetDate).getTime() - weekEndDate.getTime();
        const weeksLeft = Math.max(1, msLeft / (7 * 24 * 60 * 60 * 1000));
        const requiredWeeklyGain = remainingWeightKg / weeksLeft;
        paceStatus =
          weeklyWeightDeltaKg < requiredWeeklyGain * 0.5 ? "behind_pace" : "on_track";
      } else {
        paceStatus = "on_track";
      }
    }
  }

  return {
    goalId: goal._id.toString(),
    goalType: goal.goalType,
    goalDirection,
    startWeightKg: goal.startWeight,
    targetWeightKg: goal.targetWeight,
    currentWeightKg,
    firstWeightKg,
    latestWeightKg,
    weeklyWeightDeltaKg,
    remainingWeightKg,
    progressPercent,
    paceStatus,
    startDate: goal.startDate ? new Date(goal.startDate).toISOString().slice(0, 10) : null,
    targetDate: goal.targetDate ? new Date(goal.targetDate).toISOString().slice(0, 10) : null,
  };
}

export async function getWeeklyReview(userId, rawWeekStart) {
  const window = resolveWeekWindow(rawWeekStart);
  const isPremium = await checkIsPremium(userId);

  const [
    currSessions,
    prevSessions,
    latestProgramme,
    weekMeasurements,
    latestOverallMeasurement,
    activeGoal,
    currActivityLogs,
    prevActivityLogs,
    currDailySteps,
    prevDailySteps,
    savedResponseDocs,
  ] = await Promise.all([
    WorkoutSession.find({
      user: userId,
      status: "completed",
      date: { $gte: window.startISO, $lte: window.endISO },
    }).lean(),
    WorkoutSession.find({
      user: userId,
      status: "completed",
      date: { $gte: window.prevStartISO, $lte: window.prevEndISO },
    }).lean(),
    Programme.findOne({ user: userId }).sort({ createdAt: -1 }).lean(),
    MeasurementLog.find({
      userId,
      date: { $gte: window.weekStartDate, $lte: window.weekEndDate },
    })
      .sort({ date: 1, createdAt: 1 })
      .lean(),
    MeasurementLog.findOne({
      userId,
      date: { $lte: window.weekEndDate },
    })
      .sort({ date: -1, createdAt: -1 })
      .lean(),
    FitnessGoal.findOne({ userId, status: "active" }).sort({ createdAt: -1 }).lean(),
    ActivityLog.find({
      user: userId,
      date: { $gte: window.startISO, $lte: window.endISO },
    }).lean(),
    ActivityLog.find({
      user: userId,
      date: { $gte: window.prevStartISO, $lte: window.prevEndISO },
    }).lean(),
    DailySteps.find({
      user: userId,
      date: { $gte: window.startISO, $lte: window.endISO },
    }).lean(),
    DailySteps.find({
      user: userId,
      date: { $gte: window.prevStartISO, $lte: window.prevEndISO },
    }).lean(),
    isPremium
      ? WeeklySuggestionResponse.find({
          user: userId,
          weekStart: window.weekStartDate,
        }).lean()
      : Promise.resolve([]),
  ]);

  const plannedCount = latestProgramme
    ? Array.isArray(latestProgramme.schedule) && latestProgramme.schedule.length > 0
      ? latestProgramme.schedule.length
      : latestProgramme.answers?.daysPerWeek ?? null
    : null;

  const currSummary = summarizeSessions(currSessions);
  const prevSummary = summarizeSessions(prevSessions);

  const workouts = buildWorkoutComparison(currSummary, prevSummary, plannedCount, window.startISO);
  const exercises = buildExercisePerformance(currSummary.exerciseMap, prevSummary.exerciseMap);

  let activity = null;
  if (
    currActivityLogs.length > 0 ||
    currDailySteps.length > 0 ||
    prevDailySteps.length > 0
  ) {
    const totalSteps = currDailySteps.reduce((sum, entry) => sum + (entry.steps || 0), 0);
    const prevTotalSteps = prevDailySteps.reduce((sum, entry) => sum + (entry.steps || 0), 0);
    const activeMinutes = round2(
      currActivityLogs.reduce((sum, log) => sum + (log.durationMinutes || 0), 0),
    );
    const prevActiveMinutes = round2(
      prevActivityLogs.reduce((sum, log) => sum + (log.durationMinutes || 0), 0),
    );
    const totalDistanceKm = round2(
      currActivityLogs.reduce((sum, log) => sum + (log.distanceKm || 0), 0),
    );
    const totalEstimatedCalories = currActivityLogs.reduce(
      (sum, log) => sum + (log.estimatedCalories || 0),
      0,
    );

    activity = {
      totalSteps,
      activeMinutes,
      totalDistanceKm,
      totalEstimatedCalories,
      activityCount: currActivityLogs.length,
      previousWeek: {
        totalSteps: prevTotalSteps,
        activeMinutes: prevActiveMinutes,
      },
    };
  }

  const goals = buildGoalReview(
    activeGoal,
    weekMeasurements,
    latestOverallMeasurement,
    window.weekEndDate,
  );

  let suggestions = [];
  if (isPremium) {
    const savedMap = new Map(
      savedResponseDocs.map((doc) => [
        doc.ruleKey,
        { status: doc.status, completed: Boolean(doc.completed) },
      ]),
    );
    suggestions = generateSuggestions({
      weekStartISO: window.startISO,
      workouts,
      exercises,
      activity,
      goal: goals,
      savedResponses: savedMap,
    });
  }

  return {
    weekRange: {
      start: window.startISO,
      end: window.endISO,
      previousStart: window.prevStartISO,
      previousEnd: window.prevEndISO,
    },
    isPremium,
    comparison: {
      workouts,
      exercises,
      activity,
      goals,
    },
    suggestions,
  };
}

export async function respondToSuggestion(userId, ruleKey, rawWeekStart, statusOrPayload) {
  const isPremium = await checkIsPremium(userId);
  if (!isPremium) {
    throw new ApiError(403, "Premium subscription required to respond to weekly suggestions");
  }

  const trimmedRuleKey = typeof ruleKey === "string" ? ruleKey.trim() : "";
  if (!trimmedRuleKey) {
    throw new ApiError(400, "Validation failed", { ruleKey: "ruleKey is required" });
  }

  if (!rawWeekStart || typeof rawWeekStart !== "string" || !isValidISODate(rawWeekStart.trim())) {
    throw new ApiError(400, "Validation failed", {
      weekStart: "weekStart is required and must be a valid YYYY-MM-DD date",
    });
  }

  const payload =
    typeof statusOrPayload === "object" && statusOrPayload !== null
      ? statusOrPayload
      : { status: statusOrPayload };

  const { status, completed } = payload;
  const hasStatus = status !== undefined;
  const hasCompleted = completed !== undefined;

  if (hasCompleted && typeof completed !== "boolean") {
    throw new ApiError(400, "Validation failed", {
      completed: "completed must be a boolean",
    });
  }

  if (hasStatus && status !== "accepted" && status !== "dismissed") {
    throw new ApiError(400, "Validation failed", {
      status: "status must be either 'accepted' or 'dismissed'",
    });
  }

  if (!hasStatus && !hasCompleted) {
    throw new ApiError(400, "Validation failed", {
      status: "status must be either 'accepted' or 'dismissed'",
    });
  }

  if (status === "dismissed" && completed === true) {
    throw new ApiError(400, "Validation failed", {
      completed: "Cannot mark a dismissed suggestion as completed",
    });
  }

  const window = resolveWeekWindow(rawWeekStart.trim());
  const filter = {
    user: userId,
    weekStart: window.weekStartDate,
    ruleKey: trimmedRuleKey,
  };

  if (!hasStatus && hasCompleted) {
    const existing = await WeeklySuggestionResponse.findOne(filter).lean();
    if (!existing || existing.status !== "accepted") {
      throw new ApiError(400, "Validation failed", {
        completed: "Only accepted suggestions can be marked as completed",
      });
    }

    return WeeklySuggestionResponse.findOneAndUpdate(
      filter,
      {
        $set: {
          completed,
          completedAt: completed ? new Date() : null,
        },
      },
      {
        new: true,
        runValidators: true,
      },
    );
  }

  const now = new Date();
  const setFields = {
    status,
    respondedAt: now,
  };
  const setOnInsert = {};

  if (status === "dismissed") {
    setFields.completed = false;
    setFields.completedAt = null;
  } else if (hasCompleted) {
    setFields.completed = completed;
    setFields.completedAt = completed ? now : null;
  } else {
    setOnInsert.completed = false;
    setOnInsert.completedAt = null;
  }

  const updateDoc = { $set: setFields };
  if (Object.keys(setOnInsert).length > 0) {
    updateDoc.$setOnInsert = setOnInsert;
  }

  const response = await WeeklySuggestionResponse.findOneAndUpdate(filter, updateDoc, {
    new: true,
    upsert: true,
    runValidators: true,
  });

  return response;
}
