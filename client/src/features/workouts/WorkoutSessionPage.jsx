import { IconMoodEmpty, IconRefresh } from "@tabler/icons-react";
import { useParams } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import EmptyState from "@/components/EmptyState.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { featurePage, groupNavPills, pathOf } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import LiveSession from "./LiveSession.jsx";
import PastSession from "./PastSession.jsx";
import { useWorkoutSession } from "./useWorkoutSession.js";

const WORKOUTS = featurePage("workouts");

// The frame of the Workouts sub-pages: the feature header with ← Workouts.
export function WorkoutsFrame({ title, children }) {
  const { user, signOut } = useAuth();
  return (
    <div className="min-h-dvh">
      <title>{`${title} · FitFaat`}</title>
      <FeatureHeader
        group={WORKOUTS.group.label}
        page={WORKOUTS.title}
        pages={groupNavPills(WORKOUTS.group)}
        back={{ to: pathOf("workouts"), label: "Workouts" }}
        user={user}
        onSignOut={signOut}
      />
      <PageContainer as="main" className="flex flex-col gap-6 pt-10 pb-16">
        {children}
      </PageContainer>
    </div>
  );
}

// Loading, missing (404) and failed states, shared with the finish summary.
export function SessionLoadState({ workout }) {
  if (workout.error?.status === 404 || workout.error?.status === 400) {
    return (
      <EmptyState
        icon={IconMoodEmpty}
        title="Workout not found"
        actions={<Button to={pathOf("workouts")}>Back to Workouts</Button>}
      >
        It may have been discarded, or the link is wrong.
      </EmptyState>
    );
  }
  if (workout.error) {
    return (
      <AlertBanner
        action={
          <Button size="s" variant="secondary" icon={IconRefresh} onClick={workout.reload}>
            Try again
          </Button>
        }
      >
        {workout.error.message}
      </AlertBanner>
    );
  }
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only">Loading the workout</span>
      <Skeleton className="h-12 w-1/3 rounded-[14px]" />
      <Skeleton className="h-[260px]" />
      <Skeleton className="h-[260px]" />
    </div>
  );
}

/**
 * /workouts/:id: an unfinished session opens as the live session, a finished
 * one as its saved record. Reopening or finishing switches between them.
 */
export default function WorkoutSessionPage() {
  const { id } = useParams();
  const workout = useWorkoutSession(id);
  const session = workout.data?.session;

  if (session?.status === "in_progress") return <LiveSession key={session.id} workout={workout} />;

  return (
    <WorkoutsFrame title={session ? `${session.name} · Workouts` : "Workout"}>
      {session ? <PastSession key={session.id} workout={workout} /> : <SessionLoadState workout={workout} />}
    </WorkoutsFrame>
  );
}
