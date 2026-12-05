/**
 * Pure validation, formatting, and chart-series helpers for Measurements & Goals.
 * Kept separate from React components so they can be unit-tested with Node's test runner.
 */

export const METRIC_OPTIONS = [
  { key: "weight", label: "Weight", fullLabel: "Body weight", unit: "kg", step: "0.1", placeholder: "e.g. 78.5" },
  { key: "waist", label: "Waist", fullLabel: "Waist", unit: "cm", step: "0.5", placeholder: "e.g. 83" },
  { key: "chest", label: "Chest", fullLabel: "Chest", unit: "cm", step: "0.5", placeholder: "e.g. 99" },
  { key: "hips", label: "Hips", fullLabel: "Hips", unit: "cm", step: "0.5", placeholder: "e.g. 101" },
  { key: "arms", label: "Arms", fullLabel: "Arms", unit: "cm", step: "0.5", placeholder: "e.g. 35" },
  { key: "bodyFat", label: "Body fat", fullLabel: "Body fat", unit: "%", step: "0.1", placeholder: "e.g. 18.5" },
  { key: "bmi", label: "BMI", fullLabel: "BMI", unit: "", step: "0.1", placeholder: "e.g. 23.4" },
];

export const OPTIONAL_MEASUREMENT_FIELDS = METRIC_OPTIONS.filter((m) => m.key !== "weight");

export const GOAL_TYPES = [
  { value: "weight_loss", label: "Lose weight" },
  { value: "muscle_gain", label: "Gain weight / muscle" },
  { value: "maintenance", label: "Maintain weight" },
];

export function inferGoalType(startWeight, targetWeight) {
  const start = Number(startWeight);
  const target = Number(targetWeight);
  if (!Number.isFinite(start) || !Number.isFinite(target) || start <= 0 || target <= 0) {
    return null;
  }
  if (target < start) return "weight_loss";
  if (target > start) return "muscle_gain";
  return "maintenance";
}

export function todayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidYmdDate(raw) {
  if (typeof raw !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day
  );
}

function parsePositiveMeasurementNumber(raw, label, max = 500) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") return { empty: true, value: undefined, error: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0 || num > max) {
    return {
      empty: false,
      value: undefined,
      error: `${label} must be a number greater than 0 and at most ${max}.`,
    };
  }
  return { empty: false, value: num, error: null };
}

/**
 * Validates the measurement form and builds a clean payload matching
 * POST /api/v1/measurements and PUT /api/v1/measurements/:id.
 */
export function validateMeasurementForm(values, today = todayDateString()) {
  const errors = {};
  const payload = {};

  const dateVal = String(values.date ?? "").trim();
  if (!dateVal) {
    errors.date = "Date is required.";
  } else if (!isValidYmdDate(dateVal)) {
    errors.date = "Enter a valid calendar date.";
  } else if (dateVal > today) {
    // YYYY-MM-DD strings compare correctly as text. The server rejects future dates too.
    errors.date = "Date can't be in the future.";
  } else {
    payload.date = dateVal;
  }

  const weightCheck = parsePositiveMeasurementNumber(values.weight, "Body weight", 500);
  if (weightCheck.empty) {
    errors.weight = "Body weight is required.";
  } else if (weightCheck.error) {
    errors.weight = weightCheck.error;
  } else {
    payload.weight = weightCheck.value;
  }

  for (const field of OPTIONAL_MEASUREMENT_FIELDS) {
    const check = parsePositiveMeasurementNumber(values[field.key], field.fullLabel, 500);
    if (check.error) {
      errors[field.key] = check.error;
    } else if (!check.empty) {
      payload[field.key] = check.value;
    }
  }

  if (values.notes !== undefined) {
    payload.notes = String(values.notes).trim();
  }

  return { errors, payload, isValid: Object.keys(errors).length === 0 };
}

/**
 * Validates the personal goal form and builds a payload matching POST /api/v1/goals.
 */
export function validateGoalForm(values, { hasMeasurements = false, hasExistingGoal = false } = {}) {
  const errors = {};
  const payload = {
    goalType: values.goalType || "weight_loss",
    status: values.status || "active",
  };

  const targetCheck = parsePositiveMeasurementNumber(values.targetWeight, "Target weight", 500);
  if (targetCheck.empty) {
    errors.targetWeight = "Target weight is required.";
  } else if (targetCheck.error) {
    errors.targetWeight = targetCheck.error;
  } else {
    payload.targetWeight = targetCheck.value;
  }

  const startCheck = parsePositiveMeasurementNumber(values.startWeight, "Starting weight", 500);
  if (startCheck.error) {
    errors.startWeight = startCheck.error;
  } else if (startCheck.empty) {
    if (!hasMeasurements && !hasExistingGoal) {
      errors.startWeight = "Starting weight is required when you have no measurement logs yet.";
    }
  } else {
    payload.startWeight = startCheck.value;
    if (hasExistingGoal) {
      payload.resetStartWeight = true;
    }
  }

  const bodyFatCheck = parsePositiveMeasurementNumber(values.targetBodyFat, "Target body fat", 100);
  if (bodyFatCheck.error) {
    errors.targetBodyFat = bodyFatCheck.error;
  } else if (!bodyFatCheck.empty) {
    payload.targetBodyFat = bodyFatCheck.value;
  }

  const rawStartDate = String(values.startDate ?? "").trim();
  if (rawStartDate) {
    if (!isValidYmdDate(rawStartDate)) {
      errors.startDate = "Enter a valid start date.";
    } else {
      payload.startDate = rawStartDate;
    }
  }

  const rawTargetDate = String(values.targetDate ?? "").trim();
  if (rawTargetDate) {
    if (!isValidYmdDate(rawTargetDate)) {
      errors.targetDate = "Enter a valid target date.";
    } else {
      payload.targetDate = rawTargetDate;
    }
  } else if (hasExistingGoal) {
    // Allow clearing an existing deadline date
    payload.targetDate = null;
  }

  if (
    !errors.startDate &&
    !errors.targetDate &&
    rawStartDate &&
    rawTargetDate &&
    rawStartDate > rawTargetDate
  ) {
    errors.startDate = "Start date cannot be after target deadline.";
  }

  return { errors, payload, isValid: Object.keys(errors).length === 0 };
}

export function formatShortDate(dateStr) {
  if (!dateStr) return "—";
  const parts = String(dateStr).split("T")[0].split("-");
  if (parts.length !== 3) return dateStr;
  const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatRelativeDateLabel(dateStr, referenceDate = todayDateString()) {
  if (!dateStr) return "—";
  const clean = String(dateStr).split("T")[0];
  if (clean === referenceDate) return "Today";

  const parts = referenceDate.split("-").map(Number);
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    const yesterday = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] - 1));
    const yesterdayStr = yesterday.toISOString().split("T")[0];
    if (clean === yesterdayStr) return "Yesterday";
  }

  return formatShortDate(clean);
}

export function formatChartAxisDate(dateStr) {
  if (!dateStr) return "";
  const parts = String(dateStr).split("T")[0].split("-");
  if (parts.length !== 3) return dateStr;
  const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatSignedDelta(value, unit = "") {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const num = Math.round(Number(value) * 10) / 10;
  const prefix = num > 0 ? "+" : "";
  return unit ? `${prefix}${num} ${unit}` : `${prefix}${num}`;
}

export function daysRemainingUntil(targetDateStr) {
  if (!targetDateStr) return null;
  const parts = String(targetDateStr).split("T")[0].split("-");
  if (parts.length !== 3) return null;
  const target = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.ceil((target - todayUtc) / (1000 * 60 * 60 * 24));
}

/**
 * Builds chart-ready chronological points for a selected metric.
 */
export function buildChartSeries(measurements, metricKey) {
  if (!Array.isArray(measurements)) return [];
  const sorted = [...measurements].sort((a, b) => String(a.date).localeCompare(String(b.date)));

  return sorted
    .filter((entry) => typeof entry[metricKey] === "number" && Number.isFinite(entry[metricKey]))
    .map((entry) => ({
      id: entry.id,
      date: entry.date,
      axisDate: formatChartAxisDate(entry.date),
      value: entry[metricKey],
      notes: entry.notes || "",
    }));
}

export function computeMetricDelta(series) {
  if (!Array.isArray(series) || series.length < 2) return null;
  const first = series[0].value;
  const last = series[series.length - 1].value;
  return Math.round((last - first) * 10) / 10;
}
