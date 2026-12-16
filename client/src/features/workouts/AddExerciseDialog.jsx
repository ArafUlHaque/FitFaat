import ExercisePickerDialog from "@/features/exercises/ExercisePickerDialog.jsx";
import { addExercise } from "./workoutService.js";

/**
 * Add exercise: search the exercise library and add one to the live session.
 * Not in Figma yet (DESIGN.md → Known Issues). The search and list are the shared
 * ExercisePickerDialog; this part only saves the pick to the session.
 */
export default function AddExerciseDialog({ open, onClose, sessionId, exercises, run, onAdded }) {
  const inSession = new Set(exercises.map((e) => e.exerciseId));

  async function add(exercise) {
    const { session } = await run(() => addExercise(sessionId, { exerciseId: exercise.id, name: exercise.name }));
    onAdded(session.exercises.at(-1)?.id);
  }

  return (
    <ExercisePickerDialog
      open={open}
      onClose={onClose}
      isAdded={(id) => inSession.has(id)}
      addedLabel="is already in this workout"
      onPick={add}
    />
  );
}
