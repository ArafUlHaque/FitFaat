import assert from "node:assert/strict";
import { test } from "node:test";
import { openWorkoutMessage, startProgrammeDay } from "../src/features/workouts/startProgrammeDay.js";

const body = { date: "2026-12-15", programmeId: "p1", weekday: "tue" };

// Stand-ins for the workout API. `open` is the workout already open, or null.
function fakeApi(open) {
  const calls = [];
  return {
    calls,
    async startSession(request) {
      calls.push(["start", request]);
      if (open) {
        const error = new Error("You already have an unfinished workout. Finish or discard it first.");
        error.status = 409;
        error.details = { sessionId: open.id, name: open.name };
        throw error;
      }
      return { session: { id: "new", name: "Day A", exercises: [{ name: "Squats" }] } };
    },
    async getSession(id) {
      calls.push(["get", id]);
      return { session: open };
    },
    async deleteSession(id) {
      calls.push(["delete", id]);
      open = null;
    },
  };
}

test("with no workout open, the programme day just starts", async () => {
  const api = fakeApi(null);
  const { session } = await startProgrammeDay(body, api);
  assert.equal(session.name, "Day A");
  assert.deepEqual(api.calls, [["start", body]]);
});

test("an open workout with nothing in it is replaced by the programme day", async () => {
  const api = fakeApi({ id: "empty1", name: "Workout", exercises: [] });
  const { session } = await startProgrammeDay(body, api);
  assert.equal(session.exercises.length, 1);
  assert.deepEqual(api.calls.map((c) => c[0]), ["start", "get", "delete", "start"]);
  assert.deepEqual(api.calls[2], ["delete", "empty1"]);
});

test("an open workout with exercises is kept, and the error says which one", async () => {
  const api = fakeApi({ id: "busy1", name: "Legs", exercises: [{ name: "Squats" }] });
  await assert.rejects(startProgrammeDay(body, api), (error) => {
    assert.deepEqual(error.openSession, { id: "busy1", name: "Legs" });
    return true;
  });
  assert.ok(!api.calls.some((c) => c[0] === "delete"), "nothing is deleted");
  assert.match(openWorkoutMessage("Legs"), /^Legs is still open/);
});

test("other errors are passed on untouched", async () => {
  const api = fakeApi(null);
  api.startSession = async () => {
    throw Object.assign(new Error("Programme not found"), { status: 404 });
  };
  await assert.rejects(startProgrammeDay(body, api), /Programme not found/);
});
