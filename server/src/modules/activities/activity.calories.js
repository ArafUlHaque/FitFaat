/**
 * Pure, deterministic MET-based calorie, speed, and pace calculations
 * for Feature 4.6: Activity Tracking.
 */

export const DEFAULT_WEIGHT_KG = 70;

export const CALORIE_ESTIMATE_NOTE =
  "Calories burned are MET-based estimates using your latest recorded weight (or a 70 kg default).";

export const MET_TABLE = {
  walking: {
    default: 3.5,
    bands: [
      { maxExclusive: 4.0, met: 2.8 },
      { maxExclusive: 5.5, met: 3.5 },
      { maxExclusive: 6.5, met: 4.3 },
      { maxExclusive: Infinity, met: 5.0 },
    ],
  },
  running: {
    default: 8.3,
    bands: [
      { maxExclusive: 8.0, met: 7.0 },
      { maxExclusive: 9.7, met: 8.3 },
      { maxExclusive: 11.3, met: 9.8 },
      { maxExclusive: Infinity, met: 11.5 },
    ],
  },
  cycling: {
    default: 6.8,
    bands: [
      { maxExclusive: 16.0, met: 4.0 },
      { maxExclusive: 19.5, met: 6.8 },
      { maxExclusive: 22.5, met: 8.0 },
      { maxExclusive: Infinity, met: 10.0 },
    ],
  },
  other: {
    default: 4.5,
    bands: [{ maxExclusive: Infinity, met: 4.5 }],
  },
};

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Select the MET value for an activity type and optional speed (km/h).
 * Falls back to moderate default MET when speedKmh is null/undefined/<= 0.
 */
export function selectMet(type, speedKmh = null) {
  const entry = MET_TABLE[type];
  if (!entry) {
    throw new Error(`Unsupported activity type: ${type}`);
  }

  if (typeof speedKmh !== "number" || !Number.isFinite(speedKmh) || speedKmh <= 0) {
    return entry.default;
  }

  for (const band of entry.bands) {
    if (speedKmh < band.maxExclusive) {
      return band.met;
    }
  }
  return entry.default;
}

/**
 * Calculate estimated calories, MET used, speed (km/h), and pace (min/km).
 */
export function calculateActivityMetrics({
  type,
  durationMinutes,
  distanceKm = null,
  weightKg = DEFAULT_WEIGHT_KG,
}) {
  if (!MET_TABLE[type]) {
    throw new Error(`Unsupported activity type: ${type}`);
  }
  if (typeof durationMinutes !== "number" || !Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    throw new Error("durationMinutes must be a positive number");
  }
  if (typeof weightKg !== "number" || !Number.isFinite(weightKg) || weightKg <= 0) {
    throw new Error("weightKg must be a positive number");
  }

  const hasDistance =
    typeof distanceKm === "number" && Number.isFinite(distanceKm) && distanceKm > 0;

  const durationHours = durationMinutes / 60;
  const rawSpeedKmh = hasDistance ? distanceKm / durationHours : null;
  const speedKmh = rawSpeedKmh !== null ? round2(rawSpeedKmh) : null;

  const paceMinPerKm =
    hasDistance && (type === "walking" || type === "running")
      ? round2(durationMinutes / distanceKm)
      : null;

  const metUsed = selectMet(type, rawSpeedKmh);
  const estimatedCalories = Math.max(0, Math.round(metUsed * weightKg * durationHours));

  return {
    estimatedCalories,
    isCalorieEstimate: true,
    metUsed,
    weightUsedKg: round2(weightKg),
    speedKmh,
    paceMinPerKm,
  };
}
