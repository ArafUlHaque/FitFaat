import { IconPlus, IconSearch, IconX } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Input from "@/components/Input.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { useApiData } from "@/hooks/useApiData.js";
import { searchExercises } from "./exerciseService.js";

/**
 * Search the exercise library (wger, through our server) and pick one exercise.
 * Used by Add exercise in a live workout and in the programme review.
 * A native <dialog> keeps keyboard focus inside and closes on Escape.
 *
 *   <ExercisePickerDialog
 *     open={adding}
 *     onClose={() => setAdding(false)}
 *     isAdded={(id) => ids.has(id)}            // shows "Added" instead of "Add"
 *     addedLabel="is already in this workout"  // read out for an added exercise
 *     onPick={async (exercise) => save(exercise)}  // { id, name, muscles }; throw to show an error
 *   />
 *
 * The dialog closes after onPick finishes; if onPick throws, it stays open with the message.
 */
export default function ExercisePickerDialog({
  open,
  onClose,
  title = "Add exercise",
  isAdded = () => false,
  addedLabel = "is already added",
  onPick,
}) {
  const dialog = useRef(null);
  const searchBox = useRef(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [addingId, setAddingId] = useState(null);
  const [addError, setAddError] = useState(null);

  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
      searchBox.current?.focus(); // showModal would focus the close button first
    } else dialog.current?.close();
  }, [open]);

  // Search 300 ms after the last key press, as the library does.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const results = useApiData(
    (signal) => (search.length >= 2 ? searchExercises(search, signal) : Promise.resolve(null)),
    [search],
  );

  async function pick(exercise) {
    setAddingId(exercise.id);
    setAddError(null);
    try {
      await onPick(exercise);
      setText("");
      onClose();
    } catch (error) {
      setAddError(error.message);
    } finally {
      setAddingId(null);
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="exercise-picker-title"
      className="m-auto w-[min(560px,calc(100vw-40px))] rounded-[20px] border-2 border-b-4 border-ink bg-canvas p-0 text-primary backdrop:bg-ink/40"
    >
      <div className="flex max-h-[80dvh] flex-col gap-4 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="exercise-picker-title" className="text-h3">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 items-center justify-center rounded-full">
            <IconX size={22} stroke={2} aria-hidden="true" />
          </button>
        </div>

        <Input
          ref={searchBox}
          label="Search the exercise library"
          type="search"
          placeholder="Exercise name, e.g. squat"
          maxLength={50}
          value={text}
          onChange={(event) => setText(event.target.value)}
          trailing={<IconSearch size={22} stroke={2} className="shrink-0 text-body" aria-hidden="true" />}
        />
        {addError && <AlertBanner>{addError}</AlertBanner>}

        <div className="-mx-2 min-h-40 overflow-y-auto px-2" aria-live="polite">
          {search.length < 2 ? (
            <p className="py-6 text-center text-body-s text-body">Type at least 2 letters to search.</p>
          ) : results.error ? (
            <AlertBanner action={<Button size="s" variant="secondary" onClick={results.reload}>Try again</Button>}>
              {results.error.message}
            </AlertBanner>
          ) : !results.data ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-14 rounded-[14px]" />
              <Skeleton className="h-14 rounded-[14px]" />
              <Skeleton className="h-14 rounded-[14px]" />
            </div>
          ) : results.data.exercises.length === 0 ? (
            <p className="py-6 text-center text-body-s text-body">Nothing matches "{search}". Try another name.</p>
          ) : (
            <ul className="flex flex-col divide-y-2 divide-track">
              {results.data.exercises.map((exercise) => {
                const added = isAdded(exercise.id);
                return (
                  <li key={exercise.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-title text-primary">{exercise.name}</p>
                      {exercise.muscles.length > 0 && (
                        <p className="truncate text-body-s text-body">{exercise.muscles.join(", ")}</p>
                      )}
                    </div>
                    <Button
                      size="s"
                      variant={added ? "secondary" : "primary"}
                      icon={added ? undefined : IconPlus}
                      disabled={added || addingId !== null}
                      onClick={() => pick(exercise)}
                      aria-label={added ? `${exercise.name} ${addedLabel}` : `Add ${exercise.name}`}
                    >
                      {added ? "Added" : addingId === exercise.id ? "Adding…" : "Add"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  );
}
