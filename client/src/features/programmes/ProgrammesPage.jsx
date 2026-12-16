import { IconCalendarMonth, IconCircleCheck, IconPlus, IconRefresh, IconTool } from "@tabler/icons-react";
import { useState } from "react";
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
import { Card } from "./ProgrammeParts.jsx";
import { CUSTOM_DRAFT_KEY, clearDraft, loadDraft } from "./programmeDraft.js";
import {
  estimateDayMinutes,
  formatDays,
  formatSavedDate,
  goalLabel,
  isCustom,
  makeCurrent,
  plural,
} from "./programmeFormat.js";
import { activateProgramme, listProgrammes } from "./programmeService.js";

const PROGRAMMES = featurePage("programmes");
const NEW_PATH = `${PROGRAMMES.path}/new`;
const CUSTOM_PATH = `${PROGRAMMES.path}/custom`;

// An unsaved programme from earlier in this tab: continue it or throw it away.
// The quiz's draft and a custom programme's draft each get their own banner.
function DraftBanner({ userId, custom = false }) {
  const key = custom ? CUSTOM_DRAFT_KEY : undefined;
  const [draft, setDraft] = useState(() => {
    const saved = loadDraft(key);
    if (saved?.userId !== userId) return null;
    // Only worth mentioning once something has been chosen.
    return (custom ? saved.proposal : saved.answers?.goal) ? saved : null;
  });
  if (!draft) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[16px] border-2 border-purple-ink bg-purple-pale px-5 py-3.5">
      <p className="min-w-0 flex-1 text-label text-primary">
        {draft.proposal ? `You haven't saved ${draft.proposal.name} yet.` : "You have a new programme in progress."}
      </p>
      <Button
        size="s"
        variant="secondary"
        onClick={() => {
          clearDraft(key);
          setDraft(null);
        }}
      >
        Discard
      </Button>
      <Button size="s" to={custom ? CUSTOM_PATH : NEW_PATH}>
        Continue
      </Button>
    </div>
  );
}

function ProgrammeCard({ programme, current, onUse, using }) {
  const days = programme.schedule.map((d) => d.weekday);
  const longest = Math.max(...programme.schedule.map((d) => estimateDayMinutes(d.exercises)));
  return (
    <Card as="article" aria-labelledby={`programme-${programme.id}`} className="flex flex-col items-start gap-3 p-5">
      <div className="flex flex-wrap gap-2">
        {current && <Pill className="border-2 border-purple-pale">Current</Pill>}
        <Pill colour="neutral" className="border-2 border-field-border">
          {isCustom(programme) ? "Built by you" : goalLabel(programme.answers.goal)}
        </Pill>
      </div>
      <h2 id={`programme-${programme.id}`} className="text-h3 text-primary">
        {programme.name}
      </h2>
      <p className="text-body-m text-body">
        {plural(days.length, "day")} a week · {formatDays(days)} · up to about {longest} min
      </p>
      <p className="text-caption text-body">Saved {formatSavedDate(programme.createdAt)}</p>
      <div className="mt-1 flex flex-wrap gap-2">
        <Button to={`${PROGRAMMES.path}/${programme.id}`} size="s" variant={current ? "primary" : "secondary"}>
          View programme
        </Button>
        {!current && (
          <Button size="s" variant="secondary" onClick={() => onUse(programme)} disabled={using}>
            {using ? "Switching…" : "Use in Workouts"}
          </Button>
        )}
      </div>
    </Card>
  );
}

/**
 * Programmes home at /programmes: the user's saved programmes and New programme.
 * The first is "Current": the one Workouts and the hub use. A new programme becomes
 * current when it's saved, and "Use in Workouts" makes another one current.
 * Not in Figma yet (DESIGN.md → Where the code differs).
 */
export default function ProgrammesPage() {
  const { user, signOut } = useAuth();
  const programmes = useApiData(listProgrammes, []);
  const [usingId, setUsingId] = useState(null);
  const [useError, setUseError] = useState(null);
  const [notice, setNotice] = useState(null);

  async function use(programme) {
    setUsingId(programme.id);
    setUseError(null);
    setNotice(null);
    try {
      const current = await activateProgramme(programme.id);
      // The chosen one moves to the front, which is where the server now lists it.
      programmes.setData((list) => makeCurrent(list, current));
      window.scrollTo(0, 0);
      setNotice(`${programme.name} is now your current programme. Workouts and your home page use it.`);
    } catch (error) {
      setUseError(error.message);
    } finally {
      setUsingId(null);
    }
  }

  return (
    <div className="min-h-dvh">
      <title>Programmes · FitFaat</title>
      <FeatureHeader
        group={PROGRAMMES.group.label}
        page={PROGRAMMES.title}
        pages={groupNavPills(PROGRAMMES.group)}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-8 pt-10 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-h2 text-primary md:text-h1">{PROGRAMMES.title}</h1>
            <p className="text-body-m text-body">
              Answer five questions and get a weekly plan that fits your time and equipment, or build your own.
            </p>
          </div>
          {programmes.data?.length > 0 && (
            <div className="flex flex-wrap gap-3">
              <Button to={CUSTOM_PATH} variant="secondary" icon={IconTool}>
                Build your own
              </Button>
              <Button to={NEW_PATH} icon={IconPlus}>
                New programme
              </Button>
            </div>
          )}
        </div>

        <DraftBanner userId={user?.id} />
        <DraftBanner userId={user?.id} custom />

        {notice && (
          <p
            role="status"
            className="flex items-center gap-2.5 rounded-[14px] border-2 border-success bg-lime-pale px-[18px] py-3.5 text-label text-primary"
          >
            <IconCircleCheck size={20} stroke={2} aria-hidden="true" className="shrink-0 text-lime-ink" />
            {notice}
          </p>
        )}
        {useError && <AlertBanner>{useError}</AlertBanner>}

        {programmes.error ? (
          <AlertBanner
            action={
              <Button size="s" variant="secondary" icon={IconRefresh} onClick={programmes.reload}>
                Try again
              </Button>
            }
          >
            {programmes.error.message}
          </AlertBanner>
        ) : !programmes.data ? (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
            <span className="sr-only">Loading your programmes</span>
            <Skeleton className="h-[230px]" />
            <Skeleton className="h-[230px]" />
          </div>
        ) : programmes.data.length === 0 ? (
          <Card>
            <EmptyState
              icon={IconCalendarMonth}
              title="Build your first programme"
              actions={
                <>
                  <Button to={CUSTOM_PATH} variant="secondary" icon={IconTool}>
                    Build your own
                  </Button>
                  <Button to={NEW_PATH} icon={IconPlus}>
                    New programme
                  </Button>
                </>
              }
            >
              Tell us your goal, the days you can train, your experience, equipment and session length. We'll match you to a
              programme you can change before saving. Or build your own, day by day, from the exercise library.
            </EmptyState>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {programmes.data.map((programme, index) => (
              <ProgrammeCard
                key={programme.id}
                programme={programme}
                current={index === 0}
                onUse={use}
                using={usingId === programme.id}
              />
            ))}
          </div>
        )}
      </PageContainer>
    </div>
  );
}
