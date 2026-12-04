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

// Builds the 28-day history grid and calculates completionRate against scheduled days only.
export function buildHabitHistory(habit, endDateStr = todayLocalISO(), days = 28) {
  const repeatDays = habit.repeatDays?.length ? habit.repeatDays : WEEKDAYS;
  const logByDate = new Map((habit.logs || []).map((l) => [l.date, l.value]));
  const dates = buildDateRange(endDateStr, days);

  const cells = dates.map((date) => {
    const value = logByDate.get(date) || 0;
    const scheduled = repeatDays.includes(getWeekdayKey(date));
    const state =
      !scheduled && value <= 0
        ? "not_scheduled"
        : getHistoryCellState(value, habit.targetValue);

    return {
      date,
      value,
      targetValue: habit.targetValue,
      scheduled,
      state,
      isToday: date === endDateStr,
    };
  });

  const scheduledCells = cells.filter((c) => c.scheduled);
  const scheduledDays = scheduledCells.length;
  const daysMet = scheduledCells.filter((c) => c.state === "met").length;
  const daysPartly = scheduledCells.filter((c) => c.state === "partly").length;
  const totalValue = scheduledCells.reduce((sum, c) => sum + c.value, 0);
  const averagePerDay =
    scheduledDays > 0 ? Math.round((totalValue / scheduledDays) * 10) / 10 : 0;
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