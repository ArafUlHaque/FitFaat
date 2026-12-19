import { useEffect, useRef, useState } from "react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import { deleteHabit } from "./habitService.js";

/**
 * Asks before deleting a habit, because its whole history goes with it. Not in Figma yet
 * (DESIGN.md → Known Issues); it follows the Habits dialog frame. Mount it to open it.
 */
export default function DeleteHabitDialog({ habit, onClose, onDeleted }) {
  const dialog = useRef(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function handleDelete() {
    if (isDeleting) return;
    setIsDeleting(true);
    setError(null);
    try {
      await deleteHabit(habit.id);
      onDeleted(habit);
    } catch (err) {
      setError(err.message);
      setIsDeleting(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="delete-habit-title"
      className="m-auto w-[min(480px,calc(100vw-40px))] rounded-[20px] border-2 border-b-4 border-ink bg-canvas p-0 text-primary backdrop:bg-ink/50"
    >
      <div className="flex flex-col gap-4 p-8">
        <h2 id="delete-habit-title" className="text-h2">
          Delete habit?
        </h2>
        <p className="text-body-m text-body">
          "{habit.name}" and its history will be deleted. This can't be undone.
        </p>
        {error && <AlertBanner>{error}</AlertBanner>}
        <div className="flex flex-wrap justify-end gap-3 pt-1">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="dark" onClick={handleDelete} disabled={isDeleting}>
            {isDeleting ? "Deleting…" : "Delete habit"}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
