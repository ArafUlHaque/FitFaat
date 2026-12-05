/**
 * Pure analytics helpers for Measurements & Goals:
 * - Timeframe filtering (7D, 30D, 90D, ALL)
 * - Period delta & percent change
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const TIMEFRAME_OPTIONS = [
  { value: "7D", label: "7D", days: 7 },
  { value: "30D", label: "30D", days: 30 },
  { value: "90D", label: "90D", days: 90 },
  { value: "ALL", label: "All", days: null },
];

function toUtcDayMs(dateStr) {
  if (!dateStr) return Number.NaN;
  const clean = String(dateStr).split("T")[0];
  const parts = clean.split("-");
  if (parts.length !== 3) return Number.NaN;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return Number.NaN;
  }
  return Date.UTC(year, month - 1, day);
}

function todayUtcDayMs() {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

function isValidNumber(val) {
  return typeof val === "number" && Number.isFinite(val);
}

/**
 * Filters records to the requested timeframe ('7D', '30D', '90D', 'ALL')
 * and returns them sorted chronologically by date ascending.
 */
export function filterMeasurementsByRange(records, range = "ALL", referenceDate) {
  if (!Array.isArray(records) || records.length === 0) return [];

  const sorted = [...records].sort((a, b) =>
    String(a.date ?? "").localeCompare(String(b.date ?? "")),
  );

  const option = TIMEFRAME_OPTIONS.find((item) => item.value === range);
  if (!option || option.days === null) {
    return sorted;
  }

  const refMs = referenceDate ? toUtcDayMs(referenceDate) : todayUtcDayMs();
  if (Number.isNaN(refMs)) return sorted;

  const cutoffMs = refMs - (option.days - 1) * MS_PER_DAY;
  return sorted.filter((record) => {
    const ms = toUtcDayMs(record.date);
    return !Number.isNaN(ms) && ms >= cutoffMs;
  });
}

/**
 * Compares the earliest and latest valid values for `metricKey` in `records`.
 * Returns { delta, percentChange, count } or null if fewer than 2 valid points exist.
 */
export function calculatePeriodDelta(records, metricKey) {
  if (!Array.isArray(records) || records.length < 2) return null;

  const valid = [...records]
    .sort((a, b) => String(a.date ?? "").localeCompare(String(b.date ?? "")))
    .filter((record) => isValidNumber(record[metricKey]));

  if (valid.length < 2) return null;

  const earliest = valid[0][metricKey];
  const latest = valid[valid.length - 1][metricKey];
  const delta = Math.round((latest - earliest) * 10) / 10;
  const percentChange =
    earliest !== 0 ? Math.round(((latest - earliest) / earliest) * 1000) / 10 : 0;

  return {
    delta,
    percentChange,
    count: valid.length,
  };
}

/**
 * Calculates directional goal progress (weight loss, weight gain, or maintenance),
 * clamping progressPercentage strictly to 0-100 and deriving isAchieved.
 */
export function calculateGoalProgress({ startWeight, currentWeight, targetWeight, status = "active" }) {
  if (!isValidNumber(targetWeight)) {
    return {
      totalChange: 0,
      remainingToGoal: 0,
      progressPercentage: 0,
      isAchieved: status === "achieved",
      direction: "maintain",
    };
  }

  const hasStart = isValidNumber(startWeight);
  const hasCurrent = isValidNumber(currentWeight);
  const direction = !hasStart
    ? "maintain"
    : targetWeight < startWeight
      ? "loss"
      : targetWeight > startWeight
        ? "gain"
        : "maintain";

  if (!hasStart || !hasCurrent) {
    const remaining = hasStart ? Math.round(Math.abs(startWeight - targetWeight) * 10) / 10 : 0;
    return {
      totalChange: 0,
      remainingToGoal: remaining,
      progressPercentage: 0,
      isAchieved: status === "achieved",
      direction,
    };
  }

  const totalChange = Math.round((currentWeight - startWeight) * 10) / 10;
  let remainingToGoal = 0;
  let progressPercentage = 0;

  if (targetWeight < startWeight) {
    remainingToGoal = Math.round(Math.max(0, currentWeight - targetWeight) * 10) / 10;
    const totalDistance = startWeight - targetWeight;
    const achieved = startWeight - currentWeight;
    progressPercentage = Math.min(
      100,
      Math.max(0, Math.round((achieved / totalDistance) * 1000) / 10),
    );
  } else if (targetWeight > startWeight) {
    remainingToGoal = Math.round(Math.max(0, targetWeight - currentWeight) * 10) / 10;
    const totalDistance = targetWeight - startWeight;
    const achieved = currentWeight - startWeight;
    progressPercentage = Math.min(
      100,
      Math.max(0, Math.round((achieved / totalDistance) * 1000) / 10),
    );
  } else {
    remainingToGoal = Math.round(Math.abs(currentWeight - targetWeight) * 10) / 10;
    progressPercentage = remainingToGoal === 0 ? 100 : 0;
  }

  const isAchieved = status === "achieved" || progressPercentage >= 100;

  return {
    totalChange,
    remainingToGoal,
    progressPercentage,
    isAchieved,
    direction,
  };
}
