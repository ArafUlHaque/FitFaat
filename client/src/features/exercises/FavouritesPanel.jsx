import { IconHeart, IconRefresh } from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import EmptyState from "@/components/EmptyState.jsx";
import ExerciseGrid, { ExerciseGridSkeleton } from "./ExerciseGrid.jsx";

/**
 * The "Favourites" tab. Favourites are stored with their name, muscles and equipment,
 * so this list still works when wger is down. Empty state: Figma 63:807.
 */
export default function FavouritesPanel({ favourites, onBrowse }) {
  if (favourites.error) {
    return (
      <AlertBanner
        action={
          <Button size="s" variant="secondary" icon={IconRefresh} onClick={favourites.reload}>
            Try again
          </Button>
        }
      >
        {favourites.error.message}
      </AlertBanner>
    );
  }
  if (!favourites.isReady) return <ExerciseGridSkeleton />;
  if (favourites.exercises.length === 0) {
    return (
      <EmptyState
        icon={IconHeart}
        title="Save your go-to exercises"
        actions={
          <Button size="s" onClick={onBrowse}>
            Browse exercises
          </Button>
        }
      >
        Tap the heart on any exercise and it shows up here, ready for your next workout.
      </EmptyState>
    );
  }
  return <ExerciseGrid exercises={favourites.exercises} favourites={favourites} />;
}
