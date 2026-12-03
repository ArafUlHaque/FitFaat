import assert from "node:assert/strict";
import { test } from "node:test";
import { firstName, formatHubDate, plural, todaysWorkout } from "../src/features/hub/hubSummary.js";

// 2 December 2026 is a Wednesday. Months are 0-based in new Date(y, m, d).
const WEDNESDAY = new Date(2026, 11, 2);
const SUNDAY = new Date(2026, 11, 6);

const day = (weekday, title, exerciseCount = 5) => ({
  weekday,
  title,
  exercises: Array.from({ length: exerciseCount }, (_, i) => ({ exerciseId: i + 1, name: `Exercise ${i + 1}` })),
});

const programme = (name, schedule) => ({ name, answers: { sessionMinutes: 45 }, schedule });

test("no saved programme means no workout", () => {
  assert.deepEqual(todaysWorkout([], WEDNESDAY), { kind: "none" });
  assert.deepEqual(todaysWorkout(null, WEDNESDAY), { kind: "none" });
});

test("a programme with a session today returns that session", () => {
  const saved = programme("Full Body", [day("mon", "Full body A"), day("wed", "Full body B"), day("fri", "Full body C")]);
  const result = todaysWorkout([saved], WEDNESDAY);
  assert.equal(result.kind, "today");
  assert.equal(result.day.title, "Full body B");
  assert.equal(result.programme, saved);
});

test("only the newest programme counts (the API sends newest first)", () => {
  const newest = programme("Newest", [day("mon", "Legs")]);
  const older = programme("Older", [day("wed", "Push")]);
  const result = todaysWorkout([newest, older], WEDNESDAY);
  assert.equal(result.kind, "rest");
  assert.equal(result.programme, newest);
});

test("on a rest day it finds the next session, wrapping past Sunday", () => {
  const saved = programme("Two days", [day("tue", "Upper"), day("sat", "Lower")]);
  const wednesday = todaysWorkout([saved], WEDNESDAY);
  assert.equal(wednesday.kind, "rest");
  assert.equal(wednesday.next.title, "Lower");
  assert.equal(wednesday.nextDayName, "Saturday");

  const sunday = todaysWorkout([saved], SUNDAY);
  assert.equal(sunday.next.title, "Upper");
  assert.equal(sunday.nextDayName, "Tuesday");
});

test("a programme with an empty schedule means no workout", () => {
  assert.deepEqual(todaysWorkout([programme("Empty", [])], WEDNESDAY), { kind: "none" });
});

test("firstName takes the first word and copes with extra spaces", () => {
  assert.equal(firstName("Araf Ul Haque"), "Araf");
  assert.equal(firstName("  Nadia  "), "Nadia");
  assert.equal(firstName(""), "");
});

test("formatHubDate matches the Figma format", () => {
  assert.equal(formatHubDate(WEDNESDAY), "Wednesday, 2 December");
});

test("plural uses the singular for exactly one", () => {
  assert.equal(plural(1, "favourite"), "1 favourite");
  assert.equal(plural(0, "favourite"), "0 favourites");
  assert.equal(plural(12, "favourite"), "12 favourites");
});
