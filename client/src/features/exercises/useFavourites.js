import { useState } from "react";
import { useApiData } from "@/hooks/useApiData.js";
import { addFavourite, listFavourites, removeFavourite } from "./exerciseService.js";

/**
 * The signed-in user's favourite exercises, and the toggle behind every heart.
 *
 * The heart changes straight away. If the server refuses, it changes back and
 * `saveError` explains why. While a request is running, that exercise's heart is
 * disabled (`pendingIds`), so a double click can't send a save and a delete at once.
 *
 * `exercises` uses the same shape as search results ({ id, name, muscles, ... }),
 * so the same card shows both.
 */
export function useFavourites() {
  const { data, error, isLoading, reload, setData } = useApiData(listFavourites, []);
  const [pendingIds, setPendingIds] = useState(new Set());
  const [saveError, setSaveError] = useState(null);

  const exercises = (data ?? []).map((favourite) => ({ ...favourite, id: favourite.exerciseId }));
  const savedIds = new Set(exercises.map((exercise) => exercise.id));

  async function toggle(exercise) {
    if (!data || pendingIds.has(exercise.id)) return;
    const removing = savedIds.has(exercise.id);
    const withoutIt = (list) => list.filter((favourite) => favourite.exerciseId !== exercise.id);
    const withIt = (list) => [{ ...exercise, exerciseId: exercise.id }, ...list];

    setSaveError(null);
    setPendingIds((ids) => new Set(ids).add(exercise.id));
    setData(removing ? withoutIt : withIt);
    try {
      await (removing ? removeFavourite(exercise.id) : addFavourite(exercise.id));
    } catch (err) {
      // 404 (already removed) and 409 (already saved) mean the server already agrees.
      if (err.status !== 404 && err.status !== 409) {
        setData(removing ? withIt : withoutIt);
        setSaveError(`Couldn't ${removing ? "remove" : "save"} ${exercise.name}. ${err.message}`);
      }
    } finally {
      setPendingIds((ids) => {
        const next = new Set(ids);
        next.delete(exercise.id);
        return next;
      });
    }
  }

  return { exercises, savedIds, pendingIds, isReady: data !== null, isLoading, error, reload, toggle, saveError };
}
