// Habit helpers with no React in them, so they are easy to test (AGENTS.md: keep business
// calculations separate from UI rendering). The server decides each habit's status and builds
// the history; this file only chooses wording, quick-add sizes and the form checks.

export const WEEKDAYS = [
  { key: "mon", short: "M", name: "Monday" },
  { key: "tue", short: "T", name: "Tuesday" },
  { key: "wed", short: "W", name: "Wednesday" },
  { key: "thu", short: "T", name: "Thursday" },
  { key: "fri", short: "F", name: "Friday" },
  { key: "sat", short: "S", name: "Saturday" },
  { key: "sun", short: "S", name: "Sunday" },
];

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// The browser's own calendar day and clock, as the server expects them (YYYY-MM-DD and HH:MM).
export function localDateISO(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function localTimeHHMM(now = new Date()) {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function parseDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// "Mon 3 Nov"
export function formatShortDate(iso) {
  const date = parseDate(iso);
  return `${DAY_NAMES[date.getDay()]} ${date.getDate()} ${MONTH_NAMES[date.getMonth()]}`;
}

// 0 = Monday ... 6 = Sunday, the order of the history grid's columns.
export function weekdayColumn(iso) {
  return (parseDate(iso).getDay() + 6) % 7;
}

// 2500 -> "2,500", 0.5 -> "0.5", 1.2345 -> "1.23"
export function formatAmount(value) {
  return (Math.round(value * 100) / 100).toLocaleString("en-GB", { maximumFractionDigits: 2 });
}

// Splits today's habits into the ones due today and the ones not scheduled today.
export function splitToday(habits) {
  const dueToday = habits.filter((h) => h.today.scheduled);
  const notToday = habits.filter((h) => !h.today.scheduled);
  return { dueToday, notToday };
}

// "Today · Mon 3 Nov · 1 of 4 done", counting only the habits due today.
export function todaySummary(date, habits) {
  const { dueToday } = splitToday(habits);
  const parts = [`Today · ${formatShortDate(date)}`];
  if (dueToday.length > 0) {
    const done = dueToday.filter((h) => h.today.status === "complete").length;
    parts.push(`${done} of ${dueToday.length} done`);
  } else if (habits.length > 0) {
    parts.push("nothing due today");
  }
  return parts.join(" · ");
}

// The size of the "+ 250 ml" button: about a sixth of the daily goal, rounded to an easy number.
export function quickStep(targetValue) {
  if (!(targetValue > 0)) return 1;
  if (targetValue < 1) return Math.round((targetValue / 4) * 100) / 100 || 0.01;
  const easy = [1, 5, 10, 25, 50, 100, 250, 500, 1000];
  const wanted = targetValue / 6;
  return easy.filter((step) => step <= wanted).at(-1) ?? 1;
}

// The amount the tile's "+" button adds: the user's own amount if they set one.
export function addAmountFor(habit) {
  return habit.quickAddAmount ?? quickStep(habit.targetValue);
}

export function formatRepeatDays(days) {
  const set = new Set(days);
  if (set.size === 7) return "Every day";
  const keys = WEEKDAYS.map((d) => d.key);
  const weekdays = keys.slice(0, 5);
  if (set.size === 5 && weekdays.every((k) => set.has(k))) return "Weekdays";
  if (set.size === 2 && set.has("sat") && set.has("sun")) return "Weekends";
  return WEEKDAYS.filter((d) => set.has(d.key))
    .map((d) => d.name.slice(0, 3))
    .join(", ");
}

// A habit with a small goal (5 portions) shows "3 / 5" in its ring; a big one (2,500 ml) shows a percentage.
const SMALL_GOAL = 20;

export function ringLabel(habit) {
  const { value, progressPercent } = habit.today;
  if (habit.goalType === "completion") return `${value >= 1 ? 1 : 0} / 1`;
  if (habit.targetValue <= SMALL_GOAL) return `${formatAmount(value)} / ${formatAmount(habit.targetValue)}`;
  return `${progressPercent}%`;
}

// The small line under a habit's name on its tile.
export function tileSubline(habit) {
  if (habit.today.status === "not_scheduled") return "Not scheduled today";
  if (habit.goalType === "completion") {
    return habit.reminderTime ? `Due ${habit.reminderTime}` : "Once a day";
  }
  const goal = formatAmount(habit.targetValue);
  if (habit.targetValue <= SMALL_GOAL) return `${goal} ${habit.unit} a day`;
  return `${formatAmount(habit.today.value)} / ${goal} ${habit.unit}`;
}

// "Every day · goal 2,500 ml · reminder 09:00"
export function habitDetailLine(habit) {
  const parts = [formatRepeatDays(habit.repeatDays)];
  parts.push(habit.goalType === "completion" ? "tick when done" : `goal ${formatAmount(habit.targetValue)} ${habit.unit}`);
  if (habit.reminderEnabled && habit.reminderTime) parts.push(`reminder ${habit.reminderTime}`);
  return parts.join(" · ");
}

// Lays the server's list of days out as calendar weeks (Monday first), with empty slots
// before the first day so every day sits under its own weekday letter.
export function buildHistoryWeeks(cells) {
  if (!cells.length) return [];
  const slots = [...Array(weekdayColumn(cells[0].date)).fill(null), ...cells];
  const weeks = [];
  for (let i = 0; i < slots.length; i += 7) weeks.push(slots.slice(i, i + 7));
  return weeks;
}

const STATE_WORDS = {
  met: "goal met",
  partly: "partly done",
  missed: "missed",
  not_scheduled: "not scheduled",
  not_started: "before this habit started",
};

// Read out by screen readers for each square of the grid, e.g. "Mon 3 Nov: goal met (2,500 ml)".
export function describeCell(cell, habit) {
  const amount = cell.value > 0 ? ` (${formatAmount(cell.value)} ${cell.unit ?? habit.unit})` : "";
  const word = cell.isToday && cell.state === "missed" ? "not done yet" : STATE_WORDS[cell.state];
  return `${formatShortDate(cell.date)}: ${word}${amount}`;
}

// The stat boxes under the habit's title.
export function historyStats(history) {
  const dayWord = history.scheduledDays === 1 ? "day" : "days";
  const first = { label: `Last ${Math.round(history.days / 7)} weeks`, value: `${history.daysMet} of ${history.scheduledDays} ${dayWord}` };
  const second =
    history.unit === "session"
      ? { label: "Completion rate", value: `${history.completionRate}%` }
      : { label: "Average a day", value: `${formatAmount(history.averagePerDay)} ${history.unit}` };
  const stats = [first, second];
  if (history.streak) {
    const { current, best } = history.streak;
    stats.push({ label: "Streak", value: `${current} ${current === 1 ? "day" : "days"}`, note: `Best ${best}` });
  }
  return stats;
}

// The message after a change, with Undo: "Added 250 ml to Drink water".
export function changeMessage(habit, change, date, today) {
  const when = date === today ? "" : ` for ${formatShortDate(date)}`;
  if (change.delta !== undefined) return `Added ${formatAmount(change.delta)} ${habit.unit} to ${habit.name}${when}`;
  if (habit.goalType === "completion") {
    return change.value >= 1 ? `Marked ${habit.name} done${when}` : `Cleared ${habit.name}${when}`;
  }
  return change.value > 0
    ? `Set ${habit.name} to ${formatAmount(change.value)} ${habit.unit}${when}`
    : `Cleared ${habit.name}${when}`;
}

// ----- New habit / Edit habit form -----

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function emptyDraft() {
  return {
    name: "",
    goalType: "completion",
    target: "",
    unit: "",
    quickAdd: "",
    repeatDays: WEEKDAYS.map((d) => d.key),
    reminderTime: "",
  };
}

const EVERY_DAY = WEEKDAYS.map((d) => d.key);

// Starting points in the New habit dialog. Picking one fills the form; everything stays editable.
export const HABIT_IDEAS = [
  { label: "Drink water", draft: { name: "Drink water", goalType: "measurable", target: "2500", unit: "ml", quickAdd: "250", repeatDays: EVERY_DAY, reminderTime: "09:00" } },
  { label: "Veg portions", draft: { name: "Veg portions", goalType: "measurable", target: "5", unit: "portions", quickAdd: "1", repeatDays: EVERY_DAY, reminderTime: "" } },
  { label: "Daily steps", draft: { name: "Daily steps", goalType: "measurable", target: "8000", unit: "steps", quickAdd: "1000", repeatDays: EVERY_DAY, reminderTime: "" } },
  { label: "Mobility session", draft: { name: "Mobility session", goalType: "completion", target: "", unit: "", quickAdd: "", repeatDays: ["mon", "wed", "fri"], reminderTime: "18:00" } },
  { label: "Lights out", draft: { name: "Lights out", goalType: "completion", target: "", unit: "", quickAdd: "", repeatDays: EVERY_DAY, reminderTime: "22:30" } },
];

export function draftFromHabit(habit) {
  const measurable = habit.goalType === "measurable";
  return {
    name: habit.name,
    goalType: habit.goalType,
    target: measurable ? String(habit.targetValue) : "",
    unit: measurable ? habit.unit : "",
    quickAdd: measurable && habit.quickAddAmount != null ? String(habit.quickAddAmount) : "",
    repeatDays: [...habit.repeatDays],
    reminderTime: habit.reminderTime ?? "",
  };
}

// Checks the form the same way the server does, so mistakes show next to the field
// before anything is sent. Returns the messages by field and the request body.
export function validateHabitDraft(draft) {
  const errors = {};
  const name = draft.name.trim();
  const measurable = draft.goalType === "measurable";

  if (name.length < 1 || name.length > 60) errors.name = "Give the habit a name, up to 60 characters";

  let targetValue = 1;
  let unit = "session";
  let quickAddAmount = null;
  if (measurable) {
    // People type "2,500", so commas are ignored.
    const parsed = draft.target.trim() === "" ? NaN : Number(draft.target.replace(/,/g, ""));
    if (!Number.isFinite(parsed) || parsed <= 0) errors.targetValue = "Daily goal must be a number greater than zero";
    else targetValue = parsed;

    unit = draft.unit.trim();
    if (unit.length < 1 || unit.length > 20) errors.unit = "Add a unit, such as ml or portions";

    // Optional: empty lets the app pick an amount from the goal.
    const quickAdd = (draft.quickAdd ?? "").trim();
    if (quickAdd !== "") {
      const parsedAdd = Number(quickAdd.replace(/,/g, ""));
      if (!Number.isFinite(parsedAdd) || parsedAdd <= 0) errors.quickAddAmount = "Amount per tap must be a number greater than zero";
      else quickAddAmount = parsedAdd;
    }
  }

  if (draft.repeatDays.length === 0) errors.repeatDays = "Pick at least one day";

  const reminderTime = draft.reminderTime.trim();
  if (reminderTime && !TIME_PATTERN.test(reminderTime)) errors.reminderTime = "Use the 24-hour format, such as 09:00";

  const repeatDays = WEEKDAYS.map((d) => d.key).filter((key) => draft.repeatDays.includes(key));

  return {
    errors,
    payload: {
      name,
      goalType: draft.goalType,
      targetValue,
      unit,
      quickAddAmount,
      repeatDays,
      reminderTime: reminderTime || null,
      reminderEnabled: Boolean(reminderTime),
    },
  };
}
