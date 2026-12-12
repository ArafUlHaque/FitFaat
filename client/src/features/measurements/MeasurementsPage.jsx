import { useRef, useState } from "react";
import { IconCheck, IconRulerMeasure, IconX } from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { groupNavPills } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { useApiData } from "@/hooks/useApiData.js";
import GoalModal from "./GoalModal.jsx";
import GoalSummaryCard from "./GoalSummaryCard.jsx";
import MeasurementFormCard from "./MeasurementFormCard.jsx";
import MeasurementHistoryCard from "./MeasurementHistoryCard.jsx";
import ProgressChartCard from "./ProgressChartCard.jsx";
import {
  createMeasurement,
  deleteMeasurement,
  loadMeasurementsPageData,
  savePersonalGoal,
  updateMeasurement,
} from "./measurementService.js";

function MeasurementsLoading() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading measurements and goals">
      <Skeleton className="h-[260px] w-full" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <Skeleton className="h-[440px] lg:col-span-5" />
        <Skeleton className="h-[440px] lg:col-span-7" />
      </div>
      <Skeleton className="h-[280px] w-full" />
    </div>
  );
}

export default function MeasurementsPage({ page }) {
  const { user, signOut } = useAuth();
  const { data, error, isLoading, reload } = useApiData(loadMeasurementsPageData, []);

  const [editingEntry, setEditingEntry] = useState(null);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const weightInputRef = useRef(null);

  const progress = data?.progress ?? null;
  const measurements = data?.measurements ?? [];
  const latestWeight =
    measurements.length > 0 ? measurements[measurements.length - 1].weight : null;
  const isGoalAchieved = Boolean(
    progress?.goal &&
      (progress.goal.status === "achieved" || (progress.summary?.progressPercentage ?? 0) >= 100),
  );

  function focusCreateForm() {
    setEditingEntry(null);
    weightInputRef.current?.focus();
    weightInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function handleStartEdit(entry) {
    setEditingEntry(entry);
    setActionError("");
    setStatusMessage("");
    weightInputRef.current?.focus();
    weightInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function handleSaveMeasurement(payload, id) {
    setActionError("");
    if (id) {
      await updateMeasurement(id, payload);
      setEditingEntry(null);
      setStatusMessage("Measurement updated.");
    } else {
      await createMeasurement(payload);
      setStatusMessage("Measurement saved.");
    }
    reload();
  }

  async function handleDeleteMeasurement(id) {
    setActionError("");
    try {
      await deleteMeasurement(id);
      if (editingEntry?.id === id) {
        setEditingEntry(null);
      }
      setStatusMessage("Measurement deleted.");
      reload();
    } catch (err) {
      setActionError(err?.message || "Could not delete measurement.");
    }
  }

  async function handleSaveGoal(payload) {
    setActionError("");
    await savePersonalGoal(payload);
    setStatusMessage("Personal goal saved.");
    reload();
  }

  return (
    <div className="min-h-dvh">
      <title>{`${page.title} · FitFaat`}</title>

      <FeatureHeader
        group={page.group.label}
        page={page.title}
        pages={groupNavPills(page.group)}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-8 pt-8 pb-16">
        <div className="border-b-2 border-track pb-5">
          <div className="flex flex-col gap-2">
            <Pill colour="pink" icon={IconRulerMeasure} className="w-fit">
              Progress tracking
            </Pill>
            <h1 className="text-h2 text-primary md:text-h1">Measurements & goals</h1>
            <p className="max-w-2xl text-body-m text-body">
              Log body weight and measurements over time, set personal targets, and follow your progress charts.
            </p>
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-[14px] border-2 border-success bg-lime-pale px-4 py-3 text-label text-primary"
          >
            <div className="flex items-center gap-2">
              <IconCheck size={18} stroke={2.5} className="shrink-0 text-success" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage("")}
              aria-label="Dismiss status message"
              className="flex size-8 items-center justify-center rounded-lg text-primary hover:bg-canvas/60"
            >
              <IconX size={16} stroke={2} aria-hidden="true" />
            </button>
          </div>
        )}

        {actionError && (
          <AlertBanner
            action={
              <Button variant="secondary" size="s" onClick={() => setActionError("")}>
                Dismiss
              </Button>
            }
          >
            {actionError}
          </AlertBanner>
        )}

        {isLoading && !data ? (
          <MeasurementsLoading />
        ) : error && !data ? (
          <AlertBanner
            action={
              <Button variant="secondary" size="s" onClick={reload}>
                Try again
              </Button>
            }
          >
            {error.message || "We couldn't load your measurements right now."}
          </AlertBanner>
        ) : (
          <>
            <GoalSummaryCard
              progress={progress}
              onEditGoal={() => setIsGoalModalOpen(true)}
            />

            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              <MeasurementFormCard
                editingEntry={editingEntry}
                onSave={handleSaveMeasurement}
                onCancelEdit={() => setEditingEntry(null)}
                weightInputRef={weightInputRef}
              />

              <ProgressChartCard measurements={measurements} progress={progress} />
            </div>

            <MeasurementHistoryCard
              measurements={measurements}
              editingId={editingEntry?.id ?? null}
              onEdit={handleStartEdit}
              onDelete={handleDeleteMeasurement}
              onFocusCreateForm={focusCreateForm}
            />
          </>
        )}
      </PageContainer>

      <GoalModal
        isOpen={isGoalModalOpen}
        goal={progress?.goal ?? null}
        latestWeight={latestWeight}
        hasMeasurements={measurements.length > 0}
        isGoalAchieved={isGoalAchieved}
        onClose={() => setIsGoalModalOpen(false)}
        onSave={handleSaveGoal}
      />
    </div>
  );
}
