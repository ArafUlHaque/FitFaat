import { useCallback, useEffect, useState } from "react";
import { getHabits } from "./habitService.js";
import { localDateISO, localTimeHHMM } from "./habitFormat.js";

const REMINDER_CHECK_MS = 60_000;

/**
 * Loads today's habits and keeps them fresh, because a reminder becomes due as the clock passes
 * its time and the day can roll over while the page is open. It asks again every minute and when
 * the tab comes back into view. These quiet refreshes never show the loading state or an error.
 *
 *   const { data, error, isLoading, reload, refresh } = useTodayHabits();
 *
 * `reload` shows the loading state (for "Try again"); `refresh` updates quietly (after a change).
 * Returns the same `data` as GET /habits: { date, completedCount, totalCount, habits, reminders }.
 */
export function useTodayHabits() {
  const [state, setState] = useState({ data: null, error: null, isLoading: true });
  const [attempt, setAttempt] = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const refresh = useCallback(() => setRefreshCount((n) => n + 1), []);

  // Loading state: on first open and on "Try again".
  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ ...previous, error: null, isLoading: true }));
    getHabits({ date: localDateISO(), time: localTimeHHMM(), signal: controller.signal })
      .then((data) => setState({ data, error: null, isLoading: false }))
      .catch((error) => {
        if (error.name !== "AbortError") setState({ data: null, error, isLoading: false });
      });
    return () => controller.abort();
  }, [attempt]);

  // Quiet refreshes: after a change, every minute, and when the tab is shown again.
  useEffect(() => {
    const controller = new AbortController();
    function quietly() {
      getHabits({ date: localDateISO(), time: localTimeHHMM(), signal: controller.signal })
        .then((data) => setState({ data, error: null, isLoading: false }))
        .catch(() => {}); // keep showing what we have; the next refresh tries again
    }
    function onVisible() {
      if (document.visibilityState === "visible") quietly();
    }

    if (refreshCount > 0) quietly();
    const timer = setInterval(quietly, REMINDER_CHECK_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshCount]);

  return { ...state, reload, refresh };
}
