import { IconActivity, IconBike, IconRun, IconWalk } from "@tabler/icons-react";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const DEFAULT_WEIGHT_KG = 70;
export const DAILY_STEPS_BENCHMARK = 8000;

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysISO(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function currentWeekMondayISO() {
  const today = todayISO();
  const [year, month, day] = today.split("-").map(Number);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceMonday = (utcDay + 6) % 7;
  return addDaysISO(today, -daysSinceMonday);
}

export function formatReadableDate(iso) {
  if (!iso || typeof iso !== "string") return "";
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const [year, month, day] = parts;
  const monthLabel = MONTH_SHORT[month - 1] ?? "";
  return `${day} ${monthLabel} ${year}`;
}

export const ACTIVITY_TYPES = ["walking", "running", "cycling", "other"];

export const ACTIVITY_TYPE_META = {
  walking: {
    label: "Walking",
    icon: IconWalk,
    colour: "lime",
  },
  running: {
    label: "Running",
    icon: IconRun,
    colour: "orange",
  },
  cycling: {
    label: "Cycling",
    icon: IconBike,
    colour: "blue",
  },
  other: {
    label: "Other",
    icon: IconActivity,
    colour: "purple",
  },
};

export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || minutes === "" || Number.isNaN(Number(minutes))) {
    return "–";
  }
  const num = Number(minutes);
  const totalSeconds = Math.round(num * 60);
  if (totalSeconds <= 0) return "0 min";

  if (totalSeconds % 60 === 0) {
    const wholeMinutes = totalSeconds / 60;
    if (wholeMinutes < 60) return `${wholeMinutes} min`;
    const hrs = Math.floor(wholeMinutes / 60);
    const mins = wholeMinutes % 60;
    return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
  }

  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatDistance(km) {
  if (km === null || km === undefined || Number.isNaN(Number(km))) return "–";
  const rounded = Math.round(Number(km) * 100) / 100;
  return `${rounded.toLocaleString()} km`;
}

export function formatPace(minPerKm) {
  if (minPerKm === null || minPerKm === undefined || !Number.isFinite(Number(minPerKm)) || minPerKm <= 0) {
    return null;
  }
  const totalSeconds = Math.round(Number(minPerKm) * 60);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")} /km`;
}

export function formatSpeed(kmh) {
  if (kmh === null || kmh === undefined || !Number.isFinite(Number(kmh)) || kmh <= 0) {
    return null;
  }
  return `${(Math.round(Number(kmh) * 10) / 10).toFixed(1)} km/h`;
}

export function formatCaloriesEst(kcal) {
  if (kcal === null || kcal === undefined || Number.isNaN(Number(kcal))) return "–";
  return `~${Math.round(Number(kcal)).toLocaleString()} kcal est.`;
}

// Mirrors server/src/modules/activities/activity.calories.js exactly for live form preview.
const MET_TABLE = {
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

function selectMet(type, speedKmh) {
  const entry = MET_TABLE[type];
  if (!entry) return null;
  if (typeof speedKmh !== "number" || !Number.isFinite(speedKmh) || speedKmh <= 0) {
    return entry.default;
  }
  for (const band of entry.bands) {
    if (speedKmh < band.maxExclusive) return band.met;
  }
  return entry.default;
}

export function previewActivityMetrics({
  type,
  durationMinutes,
  distanceKm,
  weightKg = DEFAULT_WEIGHT_KG,
}) {
  const dur = Number(durationMinutes);
  const weight = Number(weightKg) > 0 ? Number(weightKg) : DEFAULT_WEIGHT_KG;
  if (!MET_TABLE[type] || !Number.isFinite(dur) || dur <= 0) {
    return null;
  }

  const parsedDist = distanceKm !== "" && distanceKm !== null && distanceKm !== undefined ? Number(distanceKm) : null;
  const hasDistance = parsedDist !== null && Number.isFinite(parsedDist) && parsedDist > 0;
  const durationHours = dur / 60;
  const rawSpeedKmh = hasDistance ? parsedDist / durationHours : null;
  const speedKmh = rawSpeedKmh !== null ? round2(rawSpeedKmh) : null;
  const paceMinPerKm =
    hasDistance && (type === "walking" || type === "running") ? round2(dur / parsedDist) : null;

  const metUsed = selectMet(type, rawSpeedKmh);
  const estimatedCalories = Math.max(0, Math.round(metUsed * weight * durationHours));

  return {
    estimatedCalories,
    metUsed,
    speedKmh,
    paceMinPerKm,
  };
}
