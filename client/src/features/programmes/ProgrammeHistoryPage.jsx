import { IconArrowBackUp, IconChevronDown, IconCircleCheck, IconRefresh, IconZoomQuestion } from "@tabler/icons-react";
import { useState } from "react";
import { useParams } from "react-router";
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
import { VERSION_REASONS, changeLabel, versionMeta } from "./adjustmentFormat.js";
import { Card } from "./ProgrammeParts.jsx";
import { dayName, dayShort, formatPlan, formatSavedDate } from "./programmeFormat.js";
import { getProgramme, getVersion, listVersions, restoreVersion } from "./programmeService.js";

const PROGRAMMES = featurePage("programmes");

/**
 * A programme's versions at /programmes/:id/history (requirement 4.8), newest first.
 * View shows what a version changed and its whole week. Restore brings an older version
 * back by saving it as a NEW version, so nothing in the history is ever rewritten.
 * Figma: Member Features → "Member 1 — Programme adjustment (4.8)" 258:3327.
 */
export default function ProgrammeHistoryPage() {
  const { id } = useParams();
  const { user, signOut } = useAuth();
  const programme = useApiData((signal) => getProgramme(id, signal), [id]);
  const history = useApiData((signal) => listVersions(id, signal), [id]);
  const [open, setOpen] = useState(null); // the version number being viewed
  const [restoring, setRestoring] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const name = programme.data?.name;
  const backTo = `${PROGRAMMES.path}/${id}`;
  const notFound = programme.error?.status === 404 || history.error?.status === 404;
  const loadError = programme.error ?? history.error;

  async function restore(number) {
    if (!window.confirm(`Make version ${number} your programme again? It's saved as a new version, so nothing is lost.`)) return;
    setRestoring(number);
    setError(null);
    setNotice(null);
    try {
      const result = await restoreVersion(id, number);
      programme.setData(() => result.programme);
      history.reload();
      setOpen(null);
      setNotice(`Version ${number} is back, saved as version ${result.version}. Workouts you've already logged don't change.`);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setRestoring(null);
    }
  }

  return (
    <div className="min-h-dvh">
      <title>{name ? `${name} history · FitFaat` : "Programme history · FitFaat"}</title>
      <FeatureHeader
        group={PROGRAMMES.group.label}
        page="History"
        pages={groupNavPills(PROGRAMMES.group)}
        back={{ to: backTo, label: name ?? "Programme" }}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-6 pt-10 pb-16">
        {notFound ? (
          <Card>
            <EmptyState icon={IconZoomQuestion} title="Programme not found" actions={<Button to={PROGRAMMES.path}>All programmes</Button>}>
              It may have been deleted.
            </EmptyState>
          </Card>
        ) : loadError ? (
          <AlertBanner
            action={
              <Button
                size="s"
                variant="secondary"
                icon={IconRefresh}
                onClick={() => {
                  programme.reload();
                  history.reload();
                }}
              >
                Try again
              </Button>
            }
          >
            {loadError.message}
          </AlertBanner>
        ) : !history.data || !programme.data ? (
          <div className="flex flex-col gap-4" aria-busy="true">
            <span className="sr-only">Loading the history</span>
            <Skeleton className="h-14 w-[420px] max-w-full rounded-[14px]" />
            <Skeleton className="h-[260px]" />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-h2 text-primary md:text-h1">{name} history</h1>
              <p className="text-body-m text-body">
                Every change saves a new version. Older versions never change, and neither do workouts you've logged.
              </p>
            </div>

            {notice && (
              <p
                role="status"
                className="flex items-center gap-2.5 rounded-[14px] border-2 border-success bg-lime-pale px-[18px] py-3.5 text-label text-primary"
              >
                <IconCircleCheck size={20} stroke={2} aria-hidden="true" className="shrink-0 text-lime-ink" />
                {notice}
              </p>
            )}
            {error && <AlertBanner>{error}</AlertBanner>}

            <Card as="ol" aria-label="Versions" className="divide-y-2 divide-track overflow-hidden">
              {history.data.versions.map((version) => {
                const current = version.number === history.data.current;
                const isOpen = open === version.number;
                return (
                  <li key={version.number} className={cn(current && "bg-purple-pale")}>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                      <Pill colour={current ? "purple" : "neutral"} className={cn("border-2", current ? "border-purple-ink" : "border-field-border")}>
                        v{version.number}
                        {current && " · current"}
                      </Pill>
                      <div className="min-w-48 flex-1">
                        <p className="text-title text-primary">{version.summary}</p>
                        <p className="text-body-s text-body">{versionMeta(version, formatSavedDate)}</p>
                      </div>
                      <Button
                        size="s"
                        variant="secondary"
                        icon={IconChevronDown}
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : version.number)}
                      >
                        {isOpen ? "Hide" : "View"}
                      </Button>
                      {!current && (
                        <Button
                          size="s"
                          variant="secondary"
                          icon={IconArrowBackUp}
                          disabled={Boolean(restoring)}
                          onClick={() => restore(version.number)}
                        >
                          {restoring === version.number ? "Restoring…" : "Restore"}
                        </Button>
                      )}
                    </div>
                    {isOpen && <VersionDetail programmeId={id} version={version} />}
                  </li>
                );
              })}
            </Card>
          </>
        )}
      </PageContainer>
    </div>
  );
}

// What one version changed (with the reasons the user accepted) and its whole week.
function VersionDetail({ programmeId, version }) {
  const full = useApiData((signal) => getVersion(programmeId, version.number, signal), [programmeId, version.number]);
  const schedule = full.data?.version.schedule;

  return (
    <div className="flex flex-col gap-4 border-t-2 border-track bg-canvas px-5 py-4">
      {version.changes.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-label text-primary">What changed</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body-s text-body marker:text-purple-ink">
            {version.changes.map((change) => {
              const label = changeLabel(change);
              return (
                <li key={change.id}>
                  <span className="text-label text-primary">
                    {dayShort(change.weekday)} · {label.name} {label.detail}
                  </span>
                  <br />
                  {change.why}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {version.reason === "edited" && <p className="text-body-s text-body">You edited the programme by hand.</p>}
      {version.restoredFrom && <p className="text-body-s text-body">A copy of version {version.restoredFrom}.</p>}

      <h3 className="text-label text-primary">
        The week in version {version.number}
        <span className="sr-only"> ({VERSION_REASONS[version.reason]})</span>
      </h3>
      {full.error ? (
        <AlertBanner
          action={
            <Button size="s" variant="secondary" icon={IconRefresh} onClick={full.reload}>
              Try again
            </Button>
          }
        >
          {full.error.message}
        </AlertBanner>
      ) : !schedule ? (
        <Skeleton className="h-24" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {schedule.map((day) => (
            <div key={day.weekday} className="rounded-[14px] border-2 border-field-border px-4 py-3">
              <p className="text-title text-primary">
                {dayName(day.weekday)} · {day.title}
              </p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {day.exercises.map((exercise, i) => (
                  <li key={`${exercise.exerciseId}-${i}`} className="flex justify-between gap-3 text-body-s text-body">
                    <span className="text-primary">{exercise.name}</span>
                    <span className="shrink-0">{formatPlan(exercise)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
