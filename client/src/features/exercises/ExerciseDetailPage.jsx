import { IconBarbell, IconPlayerPlay, IconPlugConnectedX, IconRefresh, IconZoomQuestion } from "@tabler/icons-react";
import { useState } from "react";
import { useLocation, useParams } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import EmptyState from "@/components/EmptyState.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { featurePage, groupNavPills } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { useApiData } from "@/hooks/useApiData.js";
import { cn } from "@/utils/cn.js";
import { getExercise } from "./exerciseService.js";
import { useFavourites } from "./useFavourites.js";

const LIBRARY = featurePage("library");

// Exercise detail (Figma 63:735) at /exercises/:id.
export default function ExerciseDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const favourites = useFavourites();
  const { data: exercise, error, reload } = useApiData((signal) => getExercise(id, signal), [id]);

  let content;
  if (error?.status === 404 || error?.status === 400) {
    content = (
      <EmptyState
        icon={IconZoomQuestion}
        title="Exercise not found"
        actions={
          <Button size="s" to="/exercises">
            Back to all exercises
          </Button>
        }
      >
        The wger library has no exercise with this number.
      </EmptyState>
    );
  } else if (error) {
    content = (
      <div className="flex flex-col gap-2">
        <AlertBanner>{error.message}</AlertBanner>
        <EmptyState
          icon={IconPlugConnectedX}
          title="Can't load this exercise"
          actions={
            <Button size="s" icon={IconRefresh} onClick={reload}>
              Try again
            </Button>
          }
        />
      </div>
    );
  } else if (!exercise) {
    content = (
      <div className="grid gap-10 lg:grid-cols-2" role="status" aria-label="Loading exercise">
        <Skeleton className="aspect-[4/3]" />
        <Skeleton className="h-80" />
      </div>
    );
  } else {
    content = <ExerciseDetail exercise={exercise} favourites={favourites} />;
  }

  return (
    <div className="min-h-dvh">
      <title>{`${exercise?.name ?? "Exercise"} · FitFaat`}</title>
      <FeatureHeader
        group={`${LIBRARY.group.label} › ${LIBRARY.title}`}
        page={exercise?.name ?? "Exercise"}
        pages={groupNavPills(LIBRARY.group)}
        // Back to the list the user came from, with its search and filters.
        back={{ to: location.state?.back ?? "/exercises", label: "All exercises" }}
        user={user}
        onSignOut={signOut}
      />
      <PageContainer as="main" className="pt-10 pb-16">
        {content}
      </PageContainer>
    </div>
  );
}

function ExerciseDetail({ exercise, favourites }) {
  const saved = favourites.savedIds.has(exercise.id);
  // "Strength · Chest", or just "Chest" when wger's category and main muscle are the same.
  const subtitle = [...new Set([exercise.category, exercise.muscles[0]])].filter(Boolean).join(" · ");
  const hasMuscles = exercise.muscles.length + exercise.musclesSecondary.length > 0;
  const { attribution } = exercise;

  return (
    <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-12">
      <ExerciseMedia exercise={exercise} />

      <div className="flex flex-col gap-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-h2 text-primary md:text-h1">{exercise.name}</h1>
            {subtitle && <p className="text-body-m text-body">{subtitle}</p>}
          </div>
          <Button
            variant={saved ? "primary" : "secondary"}
            aria-pressed={saved}
            disabled={!favourites.isReady || favourites.pendingIds.has(exercise.id)}
            onClick={() => favourites.toggle(exercise)}
          >
            {saved ? "Saved" : "Add to favourites"}
          </Button>
        </div>
        {favourites.saveError && <AlertBanner>{favourites.saveError}</AlertBanner>}

        <DetailSection title="Targeted muscles">
          {hasMuscles ? (
            <div className="flex flex-wrap gap-2">
              {exercise.muscles.map((muscle) => (
                <Pill key={muscle} colour="lime">
                  Main: {muscle}
                </Pill>
              ))}
              {exercise.musclesSecondary.map((muscle) => (
                <Pill key={muscle} colour="lime">
                  {muscle}
                </Pill>
              ))}
            </div>
          ) : (
            <p className="text-body-m text-body">wger doesn't list the muscles for this exercise.</p>
          )}
        </DetailSection>

        <DetailSection title="Equipment">
          <p className="text-body-m text-body">{exercise.equipment.join(", ") || "None listed"}</p>
        </DetailSection>

        <DetailSection title="How to do it">
          {exercise.instructions.length > 0 ? (
            <ol className="flex list-inside list-decimal flex-col gap-2 text-body-m text-body">
              {exercise.instructions.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          ) : (
            <p className="text-body-m text-body">wger has no instructions for this exercise yet.</p>
          )}
        </DetailSection>

        {/* wger's data is CC BY-SA, which requires this credit. */}
        <p className="text-caption text-body">
          Exercise data from{" "}
          <a href={attribution.sourceUrl} target="_blank" rel="noreferrer" className="underline">
            wger.de
          </a>
          {attribution.license && (
            <>
              , licensed{" "}
              <a href={attribution.licenseUrl} target="_blank" rel="noreferrer" className="underline">
                {attribution.license}
              </a>
            </>
          )}
          {attribution.author && `, by ${attribution.author}`}.
        </p>
      </div>
    </div>
  );
}

function DetailSection({ title, children }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-label text-primary">{title}</h2>
      {children}
    </section>
  );
}

// The main image or video, with thumbnails to switch between them when there is more than one.
// Images come first: they show at once, while a video waits for the play button.
function ExerciseMedia({ exercise }) {
  const media = [
    ...exercise.images.map((src) => ({ type: "image", src })),
    ...exercise.videos.map((src) => ({ type: "video", src })),
  ];
  const [selected, setSelected] = useState(0);
  const current = media[selected];

  return (
    <div className="flex flex-col gap-3">
      <div className="chunky flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[20px] border-ink bg-lime-pale">
        {!current && (
          <p className="flex flex-col items-center gap-3 px-6 text-center text-label text-lime-ink">
            <IconBarbell size={48} stroke={2} aria-hidden="true" />
            wger has no image or video for this exercise yet.
          </p>
        )}
        {current?.type === "video" && (
          <video key={current.src} src={current.src} controls preload="metadata" className="size-full object-contain" />
        )}
        {current?.type === "image" && (
          <img
            src={current.src}
            alt={`${exercise.name}, picture ${selected + 1}`}
            className="size-full object-contain p-4 mix-blend-multiply"
          />
        )}
      </div>

      {media.length > 1 && (
        <ul className="grid grid-cols-4 gap-2 sm:gap-3">
          {media.map((item, index) => (
            <li key={item.src}>
              <button
                type="button"
                aria-label={`Show ${item.type} ${index + 1}`}
                aria-pressed={index === selected}
                onClick={() => setSelected(index)}
                className={cn(
                  "chunky-sm flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-[14px] bg-lime-pale",
                  index === selected ? "border-purple-ink" : "border-ink",
                )}
              >
                {item.type === "video" ? (
                  <IconPlayerPlay size={28} stroke={2} aria-hidden="true" />
                ) : (
                  <img src={item.src} alt="" loading="lazy" className="size-full object-contain p-2 mix-blend-multiply" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
