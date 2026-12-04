import { IconPlugConnectedX, IconRefresh, IconZoomQuestion } from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import EmptyState from "@/components/EmptyState.jsx";
import FilterChip from "@/components/FilterChip.jsx";
import { useApiData } from "@/hooks/useApiData.js";
import { cn } from "@/utils/cn.js";
import ExerciseFilters from "./ExerciseFilters.jsx";
import ExerciseGrid, { ExerciseGridSkeleton } from "./ExerciseGrid.jsx";
import { getFilters, listExercises } from "./exerciseService.js";
import { noResultsMessage } from "./libraryQuery.js";

// Name of the selected muscle or equipment, for its filter chip: "4" → "Chest".
const nameOf = (items, id) => items?.find((item) => String(item.id) === id)?.name;

/**
 * The "All exercises" tab (Figma 63:490): filters, active filter chips, the result count,
 * then the results with their loading, no-results (63:852) and wger-down (63:943) states.
 */
export default function AllExercisesPanel({ query, updateQuery, favourites, onViewFavourites }) {
  const { search, muscle, equipment, page } = query;
  const filters = useApiData(getFilters, []);
  const results = useApiData((signal) => listExercises(query, signal), [search, muscle, equipment, page]);

  const muscleName = nameOf(filters.data?.muscles, muscle);
  const equipmentName = nameOf(filters.data?.equipment, equipment);
  const total = results.data?.total;

  function retry() {
    results.reload();
    if (filters.error) filters.reload();
  }

  function goToPage(next) {
    updateQuery({ page: next });
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="flex flex-col gap-6">
      <ExerciseFilters query={query} filters={filters.data} onChange={updateQuery} />

      <div className="flex min-h-9 flex-wrap items-center gap-3">
        {muscleName && <FilterChip onRemove={() => updateQuery({ muscle: "" })}>{muscleName}</FilterChip>}
        {equipmentName && <FilterChip onRemove={() => updateQuery({ equipment: "" })}>{equipmentName}</FilterChip>}
        {(muscle || equipment) && (
          <button
            type="button"
            onClick={() => updateQuery({ muscle: "", equipment: "" })}
            className="text-button-s text-primary underline underline-offset-2"
          >
            Clear filters
          </button>
        )}
        <p className="ml-auto text-body-s text-body" aria-live="polite">
          {total !== undefined && `${total} ${total === 1 ? "exercise" : "exercises"}`}
        </p>
      </div>

      {results.error ? (
        <div className="flex flex-col gap-2">
          <AlertBanner>{results.error.message}</AlertBanner>
          <EmptyState
            icon={IconPlugConnectedX}
            title="Can't reach the exercise library"
            actions={
              <>
                <Button size="s" icon={IconRefresh} onClick={retry}>
                  Try again
                </Button>
                <Button size="s" variant="secondary" onClick={onViewFavourites}>
                  View favourites
                </Button>
              </>
            }
          >
            Your favourites are still saved.
          </EmptyState>
        </div>
      ) : !results.data ? (
        <ExerciseGridSkeleton />
      ) : results.data.exercises.length === 0 ? (
        <EmptyState
          icon={IconZoomQuestion}
          title="No exercises match"
          actions={
            <Button size="s" onClick={() => updateQuery({ search: "", muscle: "", equipment: "" })}>
              Clear search and filters
            </Button>
          }
        >
          {noResultsMessage(search, [muscleName, equipmentName].filter(Boolean))} Try another name or remove a filter.
        </EmptyState>
      ) : (
        // While the next results load, the current ones stay on screen, faded.
        <div aria-busy={results.isLoading} className={cn("flex flex-col gap-8", results.isLoading && "opacity-60")}>
          <ExerciseGrid exercises={results.data.exercises} favourites={favourites} />
          {results.data.totalPages > 1 && (
            <nav aria-label="Result pages" className="flex items-center justify-center gap-4">
              <Button size="s" variant="secondary" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                Previous
              </Button>
              <p className="text-label text-primary">
                Page {page} of {results.data.totalPages}
              </p>
              <Button
                size="s"
                variant="secondary"
                disabled={page >= results.data.totalPages}
                onClick={() => goToPage(page + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
