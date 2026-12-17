/*
 * Habit tracking rules (requirement 4.10 & DESIGN.md)
 * ----------------------------------------------------
 * All functions here are pure (no database, no network) so they are easy to test.
 */

export const HABIT_TYPES = ["completion", "measurable"];
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export function isValidISODate(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;

  const [year, month, day] = trimmed.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function todayLocalISO(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getWeekdayKey(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dayIndex = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sun .. 6 = Sat
  return WEEKDAYS[(dayIndex + 6) % 7];
}

export function getDayStatus(value, targetValue) {
  if (!value || value <= 0) return "to_do";
  if (value >= targetValue) return "complete";
  return "in_progress";
}

export function getHistoryCellState(value, targetValue) {
  if (!value || value <= 0) return "missed";
  if (value >= targetValue) return "met";
  return "partly";
}

// "2026-11-30" + 1 -> "2026-12-01". Works on calendar dates, so time zones don't matter.
export function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * 86400000).toISOString().slice(0, 10);
}

/*
 * Goal versions
 * -------------
 * A habit keeps a list of the goals it has had: [{ from, targetValue, unit, repeatDays }].
 * Each day of the history is judged by the goal in force on that day, so raising a water goal
 * from 2,500 to 3,000 ml doesn't turn old "goal met" days into "partly" (requirements: past
 * records are not silently rewritten). Habits saved before versions existed have none; their
 * current goal then applies to every day, as before.
 */
export function habitVersions(habit) {
  if (habit.versions?.length) {
    // Copied into plain objects: a Mongoose subdocument can't be spread like one.
    return habit.versions
      .map((v) => ({ from: v.from, targetValue: v.targetValue, unit: v.unit, repeatDays: [...v.repeatDays] }))
      .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  }
  return [
    {
      from: "0000-01-01",
      targetValue: habit.targetValue,
      unit: habit.unit,
      repeatDays: habit.repeatDays?.length ? habit.repeatDays : WEEKDAYS,
    },
  ];
}

// The goal in force on `dateStr`. Days before the first version use the first one.
export function versionOn(versions, dateStr) {
  let current = versions[0];
  for (const version of versions) {
    if (version.from <= dateStr) current = version;
    else break;
  }
  const repeatDays = current.repeatDays?.length ? current.repeatDays : WEEKDAYS;
  return { ...current, repeatDays };
}

// The versions after the goal changes on `fromDate`: the new goal replaces any version that
// starts on or after that day, and the earlier ones are kept as they were.
export function addHabitVersion(habit, fromDate, goal) {
  const versions = habitVersions(habit);
  const from = fromDate < versions[0].from ? versions[0].from : fromDate;
  const kept = versions.filter((v) => v.from < from);
  return [...kept, { from, targetValue: goal.targetValue, unit: goal.unit, repeatDays: [...goal.repeatDays] }];
}

const MAX_STREAK_DAYS = 3 * 366; // look back at most three years

/*
 * Streaks: the number of scheduled days in a row on which the goal was met.
 * Days the habit isn't scheduled are skipped, so they never break a streak. Today only adds to
 * the streak once it is met; until then it doesn't break it either, because the day isn't over.
 */
export function buildHabitStreaks(habit, endDateStr = todayLocalISO()) {
  const versions = habitVersions(habit);
  const logByDate = new Map((habit.logs || []).map((l) => [l.date, l.value]));
  const firstLog = (habit.logs || []).reduce((min, l) => (!min || l.date < min ? l.date : min), null);
  const earliest = addDays(endDateStr, -MAX_STREAK_DAYS);
  let start = habit.startDate || firstLog || endDateStr;
  if (start < earliest) start = earliest;

  let run = 0;
  let best = 0;
  for (let date = start; date <= endDateStr; date = addDays(date, 1)) {
    const version = versionOn(versions, date);
    if (!version.repeatDays.includes(getWeekdayKey(date))) continue;
    const value = logByDate.get(date) || 0;
    if (value >= version.targetValue) {
      run += 1;
      best = Math.max(best, run);
    } else if (date !== endDateStr) {
      run = 0;
    }
  }
  return { current: run, best };
}

export function buildDateRange(endDateStr, days = 28) {
  const [y, m, d] = endDateStr.split("-").map(Number);
  const endUTC = Date.UTC(y, m - 1, d);
  const dates = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(endUTC - i * 86400000);
    dates.push(dt.toISOString().slice(0, 10));
  }
  return dates;
}

// Builds the history grid (28 days by default) and calculates completionRate against scheduled
// days only. Days before the habit started are "not_started" and don't count, so a new habit
// doesn't open with a month of misses. Each day is judged by the goal in force that day.
export function buildHabitHistory(habit, endDateStr = todayLocalISO(), days = 28) {
  const versions = habitVersions(habit);
  const logByDate = new Map((habit.logs || []).map((l) => [l.date, l.value]));
  const dates = buildDateRange(endDateStr, days);

  const cells = dates.map((date) => {
    const value = logByDate.get(date) || 0;
    const version = versionOn(versions, date);
    const started = !habit.startDate || date >= habit.startDate;
    const scheduled = started && version.repeatDays.includes(getWeekdayKey(date));
    let state;
    if (!started && value <= 0) state = "not_started";
    else if (!scheduled && value <= 0) state = "not_scheduled";
    else state = getHistoryCellState(value, version.targetValue);

    return {
      date,
      value,
      targetValue: version.targetValue,
      unit: version.unit,
      scheduled,
      state,
      isToday: date === endDateStr,
    };
  });

  const scheduledCells = cells.filter((c) => c.scheduled);
  const scheduledDays = scheduledCells.length;
  const daysMet = scheduledCells.filter((c) => c.state === "met").length;
  const daysPartly = scheduledCells.filter((c) => c.state === "partly").length;
  // The average only adds up days measured in today's unit (a habit's unit can be changed).
  const sameUnitCells = scheduledCells.filter((c) => c.unit === habit.unit);
  const totalValue = sameUnitCells.reduce((sum, c) => sum + c.value, 0);
  const averagePerDay =
    sameUnitCells.length > 0 ? Math.round((totalValue / sameUnitCells.length) * 10) / 10 : 0;
  const completionRate =
    scheduledDays > 0 ? Math.round((daysMet / scheduledDays) * 100) : 0;

  return {
    days,
    scheduledDays,
    daysMet,
    daysPartly,
    averagePerDay,
    unit: habit.unit,
    completionRate,
    streak: buildHabitStreaks(habit, endDateStr),
    cells,
  };
}

export function toHabitSummary(habitDoc, dateStr = todayLocalISO(), currentTime = null) {
  const habit = typeof habitDoc.toJSON === "function" ? habitDoc.toJSON() : { ...habitDoc };
  const repeatDays = habit.repeatDays?.length ? habit.repeatDays : WEEKDAYS;
  const scheduled = repeatDays.includes(getWeekdayKey(dateStr));
  const todayEntry = (habit.logs || []).find((l) => l.date === dateStr);
  const todayValue = todayEntry ? todayEntry.value : 0;

  const status =
    !scheduled && todayValue <= 0
      ? "not_scheduled"
      : getDayStatus(todayValue, habit.targetValue);

  const progressPercent = Math.min(100, Math.round((todayValue / habit.targetValue) * 100));
  const timePassed = !currentTime || !habit.reminderTime || habit.reminderTime <= currentTime;

  const reminderDue = Boolean(
    scheduled &&
      habit.reminderEnabled &&
      status !== "complete" &&
      habit.dismissedReminderDate !== dateStr &&
      timePassed,
  );

  return {
    id: habit.id,
    name: habit.name,
    goalType: habit.goalType,
    targetValue: habit.targetValue,
    unit: habit.unit,
    repeatDays,
    reminderEnabled: Boolean(habit.reminderEnabled),
    reminderTime: habit.reminderTime || null,
    quickAddAmount: habit.quickAddAmount ?? null,
    startDate: habit.startDate || null,
    today: {
      date: dateStr,
      scheduled,
      value: todayValue,
      status,
      progressPercent,
      reminderDue,
    },
    createdAt: habit.createdAt,
    updatedAt: habit.updatedAt,
  };
}

export function getDueReminders(habits, dateStr = todayLocalISO(), currentTime = null) {
  return habits
    .map((h) => toHabitSummary(h, dateStr, currentTime))
    .filter((summary) => summary.today.reminderDue)
    .map((summary) => ({
      habitId: summary.id,
      name: summary.name,
      reminderTime: summary.reminderTime,
      label: summary.reminderTime
        ? `Reminder · ${summary.name} at ${summary.reminderTime}`
        : `Reminder · ${summary.name}`,
    }));
}