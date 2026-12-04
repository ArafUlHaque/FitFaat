import { useLocation } from "react-router";
import ExerciseCard from "@/components/ExerciseCard.jsx";
import Skeleton from "@/components/Skeleton.jsx";

const GRID = "grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

// Exercise cards with working hearts. `favourites` comes from useFavourites().
export default function ExerciseGrid({ exercises, favourites }) {
  // The detail page's back button returns to this exact list (tab, search, filters, page).
  const { pathname, search } = useLocation();

  return (
    <ul className={GRID}>
      {exercises.map((exercise) => (
        <li key={exercise.id} className="flex">
          <ExerciseCard
            exercise={exercise}
            to={`/exercises/${exercise.id}`}
            linkState={{ back: pathname + search }}
            saved={favourites.savedIds.has(exercise.id)}
            onToggleSaved={() => favourites.toggle(exercise)}
            toggleDisabled={!favourites.isReady || favourites.pendingIds.has(exercise.id)}
          />
        </li>
      ))}
    </ul>
  );
}

// Loading state: grey cards in the same grid. Not in Figma yet.
export function ExerciseGridSkeleton() {
  return (
    <div className={GRID} role="status" aria-label="Loading exercises">
      {Array.from({ length: 8 }, (_, index) => (
        <Skeleton key={index} className="h-[262px]" />
      ))}
    </div>
  );
}
