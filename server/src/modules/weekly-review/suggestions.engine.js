/**
 * Deterministic rule-based suggestions engine (Premium only).
 * Generates suggestions strictly from non-empty recorded data for the target week.
 */

function resolveSavedState(ruleKey, savedResponses) {
  const saved = savedResponses.get(ruleKey);
  if (!saved) {
    return { status: "pending", completed: false };
  }
  if (typeof saved === "string") {
    return {
      status: saved === "accepted" || saved === "dismissed" ? saved : "pending",
      completed: false,
    };
  }
  const status =
    saved.status === "accepted" || saved.status === "dismissed" ? saved.status : "pending";
  return {
    status,
    completed: status === "accepted" ? Boolean(saved.completed) : false,
  };
}

function formatSigned(num, unit = "") {
  const prefix = num > 0 ? "+" : "";
  return `${prefix}${num}${unit ? ` ${unit}` : ""}`;
}

export function generateSuggestions({
  weekStartISO,
  workouts,
  exercises,
  activity,
  goal,
  savedResponses = new Map(),
}) {
  const suggestions = [];

  // 1. Progressive overload: repeated exercise with low average perceived difficulty
  for (const ex of exercises) {
    if (ex.sessionCount >= 2 && ex.avgEffortScore !== null && ex.avgEffortScore <= 1.5) {
      const ruleKey = `progressive_overload:${ex.exerciseId}:${weekStartISO}`;
      const weightText =
        ex.maxWeightKg !== null ? ` at up to ${ex.maxWeightKg} kg` : "";
      suggestions.push({
        ruleKey,
        category: "performance",
        title: `Increase load on ${ex.name}`,
        explanation: `You completed ${ex.name} across ${ex.sessionCount} sessions (${ex.totalSets} sets)${weightText} with a low average difficulty of ${ex.avgEffortScore}/3 (${ex.avgEffortLabel}). Consider adding 1.25–2.5 kg or 1–2 reps per set next week.`,
        ...resolveSavedState(ruleKey, savedResponses),
      });
    }

    // 2. Fatigue / recovery: high average perceived difficulty alongside a volume drop vs. last week
    if (
      ex.avgEffortScore !== null &&
      ex.avgEffortScore >= 2.5 &&
      ex.deltas !== null &&
      ex.deltas.volumeDeltaKg < 0
    ) {
      const ruleKey = `fatigue_recovery:${ex.exerciseId}:${weekStartISO}`;
      const pctText =
        ex.deltas.volumeDeltaPercent !== null
          ? ` (${ex.deltas.volumeDeltaPercent}%)`
          : "";
      suggestions.push({
        ruleKey,
        category: "performance",
        title: `Schedule recovery for ${ex.name}`,
        explanation: `${ex.name} felt ${ex.avgEffortLabel} (${ex.avgEffortScore}/3 average difficulty) while total volume dropped by ${Math.abs(ex.deltas.volumeDeltaKg)} kg${pctText} to ${ex.totalVolumeKg} kg compared to last week. Consider a deload set or extra rest day.`,
        ...resolveSavedState(ruleKey, savedResponses),
      });
    }
  }

  // 3. Consistency drop: fewer completed sessions than planned or sharp drop vs. last week
  const hasPlanned = workouts.plannedCount !== null && workouts.plannedCount > 0;
  const belowPlan = hasPlanned && workouts.completedCount < workouts.plannedCount;
  const prevCompleted = workouts.previousWeek?.completedCount ?? 0;
  const sharpDropVsLastWeek =
    prevCompleted >= 2 &&
    (workouts.completedCount <= Math.floor(prevCompleted * 0.6) ||
      prevCompleted - workouts.completedCount >= 2);

  if (belowPlan || sharpDropVsLastWeek) {
    const ruleKey = `consistency_drop:${weekStartISO}`;
    const parts = [];
    if (belowPlan) {
      parts.push(
        `you completed ${workouts.completedCount} of ${workouts.plannedCount} planned sessions`,
      );
    } else {
      parts.push(`you completed ${workouts.completedCount} sessions`);
    }
    if (sharpDropVsLastWeek) {
      parts.push(`down from ${prevCompleted} sessions last week`);
    }
    suggestions.push({
      ruleKey,
      category: "workout",
      title: "Rebuild workout consistency",
      explanation: `This week ${parts.join(", ")}. Locking in fixed training days or shortening sessions slightly can help restore momentum.`,
      ...resolveSavedState(ruleKey, savedResponses),
    });
  }

  // 4. Goal pace alignment: weekly weight trend moving away from or lagging behind active Lose/Gain goal
  if (
    goal &&
    goal.weeklyWeightDeltaKg !== null &&
    (goal.paceStatus === "moving_away" ||
      goal.paceStatus === "behind_pace" ||
      goal.paceStatus === "stalled")
  ) {
    const ruleKey = `goal_pace:${goal.goalId}:${weekStartISO}`;
    const isGain = goal.goalDirection === "gain";
    const actionLabel = isGain ? "Gain" : "Lose";
    const deltaStr = formatSigned(goal.weeklyWeightDeltaKg, "kg");

    let reason = `Weight changed by ${deltaStr} this week (${goal.firstWeightKg} kg to ${goal.latestWeightKg} kg), while your ${actionLabel} goal targets ${goal.targetWeightKg} kg`;
    if (goal.remainingWeightKg !== null) {
      reason += ` (${goal.remainingWeightKg} kg remaining)`;
    }
    reason += ".";

    const title =
      goal.paceStatus === "moving_away"
        ? `Weight trending away from ${actionLabel} goal`
        : `Weight pace behind ${actionLabel} goal`;

    suggestions.push({
      ruleKey,
      category: "goal",
      title,
      explanation: `${reason} Review your weekly nutrition and training volume to realign with your target.`,
      ...resolveSavedState(ruleKey, savedResponses),
    });
  }

  // 5. Activity drop: only evaluated when 4.6 activity data exists
  if (
    activity &&
    activity.previousWeek &&
    typeof activity.totalSteps === "number" &&
    typeof activity.previousWeek.totalSteps === "number" &&
    activity.previousWeek.totalSteps > 0 &&
    activity.totalSteps < activity.previousWeek.totalSteps * 0.75
  ) {
    const ruleKey = `activity_drop:${weekStartISO}`;
    const dropPct = Math.round(
      ((activity.previousWeek.totalSteps - activity.totalSteps) /
        activity.previousWeek.totalSteps) *
        100,
    );
    suggestions.push({
      ruleKey,
      category: "activity",
      title: "Weekly activity dropped",
      explanation: `Logged steps fell by ${dropPct}% from ${activity.previousWeek.totalSteps} to ${activity.totalSteps} this week. Adding a short daily walk can help keep daily energy expenditure steady.`,
      ...resolveSavedState(ruleKey, savedResponses),
    });
  }

  return suggestions;
}
