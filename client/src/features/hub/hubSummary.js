// Calculations for the home hub, kept apart from the page so they're easy to check.

// Date.getDay() numbers the days from Sunday; programmes use these keys.
const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAY_NAMES = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

export function firstName(name = "") {
  return name.trim().split(/\s+/)[0] ?? "";
}

// "Thursday, 30 October", as on the Figma hub.
export function formatHubDate(date) {
  const weekday = date.toLocaleDateString("en-GB", { weekday: "long" });
  const dayMonth = date.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  return `${weekday}, ${dayMonth}`;
}

export function plural(count, word, plural = `${word}s`) {
  return `${count} ${count === 1 ? word : plural}`;
}

/**
 * What the "Today's workout" card shows, from the newest saved programme
 * (programmes arrive newest first). The user's local date decides the weekday.
 *
 *   { kind: "none" }                          no saved programme
 *   { kind: "today", programme, day }         the programme has a session today
 *   { kind: "rest", programme, next, nextDayName }  rest day; `next` is the next session
 */
export function todaysWorkout(programmes, date = new Date()) {
  const programme = programmes?.[0];
  if (!programme || !programme.schedule?.length) return { kind: "none" };

  const dayOn = (offset) => {
    const weekday = WEEKDAY_KEYS[(date.getDay() + offset) % 7];
    return programme.schedule.find((day) => day.weekday === weekday);
  };

  const today = dayOn(0);
  if (today) return { kind: "today", programme, day: today };

  for (let offset = 1; offset < 7; offset += 1) {
    const next = dayOn(offset);
    if (next) return { kind: "rest", programme, next, nextDayName: WEEKDAY_NAMES[next.weekday] };
  }
  return { kind: "none" };
}
