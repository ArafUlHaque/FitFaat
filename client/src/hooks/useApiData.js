import { useCallback, useEffect, useState } from "react";

/**
 * Loads data when a page opens and tracks the states every data screen needs:
 * loading, error and loaded (DESIGN.md → Screen Rules).
 *
 *   const { data, error, isLoading, reload } = useApiData(
 *     (signal) => apiRequest(`/exercises?search=${search}`, { signal }),
 *     [search],
 *   );
 *
 * `load` receives an AbortSignal: when the inputs change or the page closes,
 * the old request is cancelled so a slow answer can't overwrite a newer one.
 */
export function useApiData(load, deps) {
  const [state, setState] = useState({ data: null, error: null, isLoading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ ...previous, error: null, isLoading: true }));

    load(controller.signal)
      .then((data) => setState({ data, error: null, isLoading: false }))
      .catch((error) => {
        if (error.name === "AbortError") return;
        setState({ data: null, error, isLoading: false });
      });

    return () => controller.abort();
    // `load` is a new function on every render; the caller lists what it depends on in `deps`.
  }, [...deps, attempt]);

  // Runs the request again, e.g. from a "Try again" button.
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  // Changes the loaded data without asking the server again, e.g. after saving or deleting:
  // setData((list) => [newItem, ...list]).
  const setData = useCallback((update) => setState((previous) => ({ ...previous, data: update(previous.data) })), []);

  return { ...state, reload, setData };
}
