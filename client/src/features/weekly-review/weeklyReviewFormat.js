const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function addDaysISO(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * Returns the Monday YYYY-MM-DD of the current UTC week, matching the server's resolveWeekWindow.
 */
export function currentWeekMondayISO() {
  const todayISO = new Date().toISOString().slice(0, 10);
  const [year, month, day] = todayISO.split("-").map(Number);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceMonday = (utcDay + 6) % 7;
  return addDaysISO(todayISO, -daysSinceMonday);
}

/**
 * Formats a Monday–Sunday ISO range for display, e.g. "7 Dec – 13 Dec 2026".
 */
export function formatWeekRange(startISO, endISO) {
  if (!startISO || !endISO) return "";
  const [sYear, sMonth, sDay] = startISO.split("-").map(Number);
  const [eYear, eMonth, eDay] = endISO.split("-").map(Number);
  const startMonth = MONTH_SHORT[sMonth - 1];
  const endMonth = MONTH_SHORT[eMonth - 1];

  if (sYear !== eYear) {
    return `${sDay} ${startMonth} ${sYear} – ${eDay} ${endMonth} ${eYear}`;
  }
  if (sMonth !== eMonth) {
    return `${sDay} ${startMonth} – ${eDay} ${endMonth} ${eYear}`;
  }
  return `${sDay} – ${eDay} ${endMonth} ${eYear}`;
}

export function formatKg(value) {
  if (value === null || value === undefined) return "–";
  const rounded = Math.round(value * 100) / 100;
  return `${rounded.toLocaleString()} kg`;
}

export function formatMinutes(minutes) {
  if (minutes === null || minutes === undefined) return "Not recorded";
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`;
}

export function formatSignedDelta(value, unit = "") {
  if (value === null || value === undefined) return null;
  const rounded = Math.round(value * 100) / 100;
  const prefix = rounded > 0 ? "+" : "";
  const suffix = unit ? ` ${unit}` : "";
  return `${prefix}${rounded}${suffix}`;
}

export const PACE_STATUS_META = {
  on_track: { label: "On track", colour: "lime" },
  behind_pace: { label: "Behind pace", colour: "yellow" },
  stalled: { label: "Stalled", colour: "orange" },
  moving_away: { label: "Moving away", colour: "pink" },
  insufficient_data: { label: "Needs more weigh-ins", colour: "neutral" },
};

export const SUGGESTION_CATEGORY_META = {
  performance: { label: "Performance", colour: "lime" },
  workout: { label: "Workout", colour: "orange" },
  goal: { label: "Goal", colour: "pink" },
  activity: { label: "Activity", colour: "neutral" },
};

export const EFFORT_LABELS = {
  easy: "Easy",
  good: "Good",
  hard: "Hard",
};
