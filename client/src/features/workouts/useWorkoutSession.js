import { useCallback, useEffect, useRef, useState } from "react";
import { useApiData } from "@/hooks/useApiData.js";
import { getSession } from "./workoutService.js";

/**
 * Loads one workout session and saves changes to it.
 *
 *   const workout = useWorkoutSession(id);
 *   workout.data       → { session, comparison } from the server, or null while loading
 *   await workout.run(() => updateSet(id, entryId, setId, { reps: 8 }));
 *
 * `run` sends one change at a time, in the order they were made. Typing a weight
 * and ticking the set straight after are two requests; without the queue the second
 * could reach the server first, or an older answer could replace a newer one.
 * Every change answers with the whole session, which replaces what the page shows.
 * `run` rejects with the server's error, so the caller can show it where it belongs.
 */
export function useWorkoutSession(id) {
  const workout = useApiData((signal) => getSession(id, signal), [id]);
  const { setData } = workout;
  const queue = useRef(Promise.resolve());
  const [pending, setPending] = useState(0);

  const run = useCallback(
    (request) => {
      const job = queue.current.then(async () => {
        setPending((n) => n + 1);
        try {
          const result = await request();
          setData(() => result);
          return result;
        } finally {
          setPending((n) => n - 1);
        }
      });
      queue.current = job.catch(() => {}); // one failed change doesn't block the next
      return job;
    },
    [setData],
  );

  // Resolves once every change sent so far has finished (Finish waits for this).
  const whenSaved = useCallback(() => queue.current, []);

  return { ...workout, run, whenSaved, isSaving: pending > 0 };
}

// The rest times the user picked, by library exercise id ({ 192: 120 }). Kept in this
// browser, so Bench press keeps its rest time in the next workout too.
const REST_KEY = "fitfaat.restSeconds";

function readRestChoices() {
  try {
    return JSON.parse(localStorage.getItem(REST_KEY)) || {};
  } catch {
    return {}; // missing or broken: start again with no picks
  }
}

export function useRestChoices() {
  const [choices, setChoices] = useState(readRestChoices);
  const choose = useCallback((exerciseId, seconds) => {
    setChoices((previous) => {
      const next = { ...previous, [exerciseId]: seconds };
      localStorage.setItem(REST_KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return [choices, choose];
}

// The current time, updated every `intervalMs`, for the rest timer.
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
