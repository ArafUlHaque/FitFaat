// Labels and small calculations for programme adjustment and versions (requirement 4.8).
// Plain functions with no React and no network (tests: client/test/adjustmentFormat.test.js).
// The server works out the proposal; the browser only shows it and lets the user tick
// changes, so applyChanges here mirrors server/src/modules/programmes/programme.adjust.js.

import { EQUIPMENT, SESSION_LENGTHS, WEEKDAYS, dayName, dayShort, estimateDayMinutes, plural } from "./programmeFormat.js";

// ---------- Choosing the reason ----------

export const ADJUSTMENT_KINDS = [
  { value: "equipment", label: "Equipment missing", hint: "Swap what you can't use" },
  { value: "time", label: "Less time", hint: "Shorter sessions" },
  { value: "missed", label: "Missed a session", hint: "Move it to another day" },
];

// The equipment the programme's exercises could be using. A generated programme
// saved the user's equipment; a custom one never asked, so every item is offered.
export function equipmentChoices(programme) {
  if (programme.source === "custom") return EQUIPMENT;
  const has = programme.answers?.equipment ?? [];
  return EQUIPMENT.filter((item) => has.includes(item.value));
}

// The longest day now, in minutes.
export const longestDay = (schedule) => Math.max(...schedule.map((day) => estimateDayMinutes(day.exercises)));

// Session lengths shorter than the longest day (anything longer changes nothing).
export function timeChoices(schedule) {
  const longest = longestDay(schedule);
  const shorter = SESSION_LENGTHS.filter((m) => m < longest);
  return shorter.length ? shorter : SESSION_LENGTHS.slice(0, 1);
}

// The programme's days for "Which session did you miss?", each marked with the date it
// was missed if the server found one. Missed days come first.
export function missedChoices(schedule, missed = []) {
  const dates = Object.fromEntries([...missed].reverse().map((m) => [m.weekday, m.date]));
  return schedule
    .map((day) => ({ weekday: day.weekday, title: day.title, missedOn: dates[day.weekday] ?? null }))
    .sort((a, b) => Boolean(b.missedOn) - Boolean(a.missedOn) || WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday));
}

// The form for one kind, before the user has chosen anything.
export function emptyForm(kind, { weekday } = {}) {
  if (kind === "equipment") return { missingEquipment: [] };
  if (kind === "time") return { sessionMinutes: null };
  return { weekday: weekday ?? null, toWeekday: null };
}

// What still needs choosing before a proposal can be asked for, or null.
export function formProblem(kind, form) {
  if (kind === "equipment" && !form.missingEquipment.length) return "Pick the equipment you can't use.";
  if (kind === "time" && !form.sessionMinutes) return "Pick how long a session can be now.";
  if (kind === "missed" && !form.weekday) return "Pick the session you missed.";
  return null;
}

// The body for POST /adjustments/preview.
export function toPreviewBody(kind, form) {
  if (kind === "equipment") return { kind, missingEquipment: form.missingEquipment };
  if (kind === "time") return { kind, sessionMinutes: form.sessionMinutes };
  return { kind, weekday: form.weekday, ...(form.toWeekday ? { toWeekday: form.toWeekday } : {}) };
}

// The body for POST /versions: the same inputs the preview used, plus the ticked ids.
export const toVersionBody = (proposal, ticked) => ({
  ...proposal.inputs,
  accept: proposal.changes.filter((c) => ticked.includes(c.id)).map((c) => c.id),
  baseVersion: proposal.baseVersion,
});

// ---------- Reviewing the proposal ----------

// The schedule with only the ticked changes made. Removals go last so the
// indexes in the other changes still point at the right exercise.
export function applyChanges(schedule, changes) {
  const result = schedule.map((day) => ({ ...day, exercises: day.exercises.map((e) => ({ ...e })) }));
  const dayOf = (weekday) => result.find((d) => d.weekday === weekday);
  for (const change of changes) {
    if (change.type === "swap" || change.type === "trim") Object.assign(dayOf(change.weekday).exercises[change.index], change.after);
  }
  for (const change of changes) {
    if (change.type === "remove") dayOf(change.weekday).exercises[change.index] = null;
  }
  for (const change of changes) {
    if (change.type === "move") dayOf(change.weekday).weekday = change.after.weekday;
  }
  return result
    .map((day) => ({ ...day, exercises: day.exercises.filter(Boolean) }))
    .sort((a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday));
}

// The changes grouped under the day they belong to, in week order.
export function changesByDay(schedule, changes) {
  return schedule
    .map((day) => ({ weekday: day.weekday, title: day.title, changes: changes.filter((c) => c.weekday === day.weekday) }))
    .filter((group) => group.changes.length);
}

// The short "before → after" line for a change row.
export function changeLabel(change) {
  if (change.type === "swap") return { name: change.before.name, detail: `→ ${change.after.name}` };
  if (change.type === "remove") return { name: change.before.name, detail: "dropped" };
  if (change.type === "move") return { name: change.before.title, detail: `${dayShort(change.weekday)} → ${dayShort(change.after.weekday)}` };
  const parts = [];
  if (change.after.sets !== change.before.sets) parts.push(`${change.before.sets} → ${change.after.sets} sets`);
  if (change.after.restSeconds !== change.before.restSeconds) parts.push(`rest ${change.before.restSeconds} s → ${change.after.restSeconds} s`);
  return { name: change.before.name, detail: parts.join(" · ") };
}

// A day's length with only the ticked changes, for "Mon · 60 → 45 min".
export function dayMinutesWith(schedule, changes, ticked, weekday) {
  const after = applyChanges(schedule, changes.filter((c) => ticked.includes(c.id)));
  const day = after.find((d) => d.weekday === weekday);
  return day ? estimateDayMinutes(day.exercises) : null;
}

export const tickedSummary = (ticked, total) => `${ticked} of ${plural(total, "change")} ticked`;

// A day the ticked changes would leave empty can't be saved: say which, or null.
export function emptyDayAfter(schedule, changes, ticked) {
  const day = applyChanges(schedule, changes.filter((c) => ticked.includes(c.id))).find((d) => !d.exercises.length);
  return day ? `${dayName(day.weekday)} would have no exercises left. Untick one of its changes.` : null;
}

// ---------- Versions ----------

export const VERSION_REASONS = {
  created: "First version",
  edited: "Edited",
  equipment: "Equipment",
  time: "Less time",
  missed: "Missed session",
  restored: "Restored",
};

// "Equipment · 2 changes · 5 Dec 2026"
export function versionMeta(version, formatDate) {
  const parts = [VERSION_REASONS[version.reason] ?? version.reason];
  if (version.changes?.length) parts.push(plural(version.changes.length, "change"));
  parts.push(formatDate(version.createdAt));
  return parts.join(" · ");
}

// ---------- Missed-session banner on Workouts ----------

// "2026-12-09" -> "Wed 9 Dec"
export function formatMissedDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

// The banner for the newest missed day, or null. history adds a line when that day
// is missed often.
export function missedBanner({ missed = [], history = [] } = {}) {
  const latest = missed[0];
  if (!latest) return null;
  const pattern = history.find((h) => h.weekday === latest.weekday && h.missed >= 2);
  return {
    weekday: latest.weekday,
    date: latest.date,
    title: `You missed ${latest.title} on ${formatMissedDate(latest.date)}`,
    detail: pattern
      ? `You've missed ${dayName(latest.weekday)} ${pattern.missed} of the last ${pattern.planned} weeks. Moving it may help.`
      : "Move it to another day of the week, or carry on as planned.",
  };
}
