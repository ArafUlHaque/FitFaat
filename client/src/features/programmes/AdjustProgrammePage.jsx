import { IconBarbell, IconCalendarX, IconClock, IconInfoCircle, IconRefresh, IconZoomQuestion } from "@tabler/icons-react";
import { useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import ChoiceChip from "@/components/ChoiceChip.jsx";
import EmptyState from "@/components/EmptyState.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { featurePage, groupNavPills } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { todayISO } from "@/features/workouts/workoutFormat.js";
import { useApiData } from "@/hooks/useApiData.js";
import { cn } from "@/utils/cn.js";
import {
  ADJUSTMENT_KINDS,
  changeLabel,
  changesByDay,
  dayMinutesWith,
  emptyDayAfter,
  emptyForm,
  equipmentChoices,
  formatMissedDate,
  formProblem,
  longestDay,
  missedChoices,
  tickedSummary,
  timeChoices,
  toPreviewBody,
  toVersionBody,
} from "./adjustmentFormat.js";
import { Card } from "./ProgrammeParts.jsx";
import { dayName, dayShort } from "./programmeFormat.js";
import { getProgramme, listMissed, previewAdjustment, saveAdjustment } from "./programmeService.js";

const PROGRAMMES = featurePage("programmes");
const KIND_ICONS = { equipment: IconBarbell, time: IconClock, missed: IconCalendarX };

/**
 * Adjust a saved programme at /programmes/:id/adjust (requirement 4.8).
 *   1. Pick what changed: equipment missing, less time, or a missed session.
 *   2. Answer one question about it.
 *   3. The server proposes changes, each with a reason. Every change starts ticked;
 *      untick any to keep that part as it is.
 *   4. Save: only the ticked changes become a new version. Earlier versions and
 *      logged workouts don't change.
 * ?kind=missed&weekday=wed (from the Workouts banner) opens with that session chosen.
 * Figma: Member Features → "Member 1 — Programme adjustment (4.8)" 258:3327.
 */
export default function AdjustProgrammePage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const programme = useApiData((signal) => getProgramme(id, signal), [id]);
  const missed = useApiData((signal) => listMissed(id, todayISO(), signal), [id]);

  const startKind = ADJUSTMENT_KINDS.some((k) => k.value === params.get("kind")) ? params.get("kind") : null;
  const [kind, setKind] = useState(startKind);
  const [form, setForm] = useState(() => (startKind ? emptyForm(startKind, { weekday: params.get("weekday") }) : null));
  const [formError, setFormError] = useState(null);
  const [proposal, setProposal] = useState(null);
  const [ticked, setTicked] = useState([]);
  const [busy, setBusy] = useState(null); // "preview" | "save"
  const [error, setError] = useState(null); // { message, stale? }
  const proposalTop = useRef(null);

  const data = programme.data;
  const backTo = `${PROGRAMMES.path}/${id}`;

  function chooseKind(value) {
    setKind(value);
    setForm(emptyForm(value));
    setProposal(null);
    setFormError(null);
    setError(null);
  }

  // Any new answer makes the old proposal out of date.
  function updateForm(changes) {
    setForm((previous) => ({ ...previous, ...changes }));
    setProposal(null);
    setFormError(null);
    setError(null);
  }

  async function askForProposal(currentForm = form) {
    const problem = formProblem(kind, currentForm);
    if (problem) {
      setFormError(problem);
      return;
    }
    setBusy("preview");
    setError(null);
    try {
      const result = await previewAdjustment(id, toPreviewBody(kind, currentForm));
      setProposal(result);
      setTicked(result.changes.map((c) => c.id)); // every change starts ticked
      requestAnimationFrame(() => {
        proposalTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (err) {
      setError({ message: err.message });
    } finally {
      setBusy(null);
    }
  }

  // Missed session: picking a different day to move to asks for a new proposal.
  function moveTo(weekday) {
    const next = { ...form, toWeekday: weekday };
    setForm(next);
    askForProposal(next);
  }

  function toggle(changeId) {
    setTicked((list) => (list.includes(changeId) ? list.filter((x) => x !== changeId) : [...list, changeId]));
    setError(null);
  }

  async function save() {
    if (!ticked.length) {
      setError({ message: "Tick at least one change to save, or cancel to keep the programme as it is." });
      return;
    }
    const empty = emptyDayAfter(data.schedule, proposal.changes, ticked);
    if (empty) {
      setError({ message: empty });
      return;
    }
    setBusy("save");
    setError(null);
    try {
      const result = await saveAdjustment(id, toVersionBody(proposal, ticked));
      navigate(backTo, { state: { adjusted: result.version } });
    } catch (err) {
      // 409: the programme changed since this proposal (e.g. in another tab).
      setError({ message: err.message, stale: err.status === 409 });
      setBusy(null);
    }
  }

  return (
    <div className="min-h-dvh">
      <title>{data ? `Adjust ${data.name} · FitFaat` : "Adjust programme · FitFaat"}</title>
      <FeatureHeader
        group={PROGRAMMES.group.label}
        page="Adjust"
        pages={groupNavPills(PROGRAMMES.group)}
        back={{ to: backTo, label: data?.name ?? "Programme" }}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-6 pt-10 pb-16">
        {programme.error?.status === 404 ? (
          <Card>
            <EmptyState icon={IconZoomQuestion} title="Programme not found" actions={<Button to={PROGRAMMES.path}>All programmes</Button>}>
              It may have been deleted.
            </EmptyState>
          </Card>
        ) : programme.error ? (
          <AlertBanner
            action={
              <Button size="s" variant="secondary" icon={IconRefresh} onClick={programme.reload}>
                Try again
              </Button>
            }
          >
            {programme.error.message}
          </AlertBanner>
        ) : !data ? (
          <div className="flex flex-col gap-6" aria-busy="true">
            <span className="sr-only">Loading the programme</span>
            <Skeleton className="h-14 w-[420px] max-w-full rounded-[14px]" />
            <Skeleton className="h-[140px]" />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-h2 text-primary md:text-h1">Adjust {data.name}</h1>
                <Pill className="border-2 border-purple-pale">Version {data.version ?? 1}</Pill>
              </div>
              <p className="text-body-m text-body">
                Tell us what's changed. You'll see every change, and why, before anything is saved.
              </p>
            </div>

            <section aria-labelledby="what-changed" className="flex flex-col gap-3">
              <h2 id="what-changed" className="text-h3 text-primary">
                What's changed?
              </h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {ADJUSTMENT_KINDS.map((option) => {
                  const Icon = KIND_ICONS[option.value];
                  const selected = kind === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => chooseKind(option.value)}
                      className={cn(
                        "pressable chunky flex flex-col items-start gap-1 rounded-[18px] px-5 py-4 text-left",
                        selected ? "border-ink bg-purple-pale" : "border-field-border bg-canvas",
                      )}
                    >
                      <span className="flex size-10 items-center justify-center rounded-full border-2 border-ink bg-purple text-primary">
                        <Icon size={20} stroke={2} aria-hidden="true" />
                      </span>
                      <span className="mt-1 text-title text-primary">{option.label}</span>
                      <span className="text-body-s text-body">{option.hint}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {kind && (
              <Card className="flex flex-col gap-4 px-5 py-5">
                <Question
                  kind={kind}
                  form={form}
                  programme={data}
                  missed={missed.data?.missed}
                  onChange={updateForm}
                />
                {formError && <p className="text-label text-error">{formError}</p>}
                <div>
                  <Button onClick={() => askForProposal()} disabled={busy === "preview"}>
                    {busy === "preview" ? "Working it out…" : "See proposal"}
                  </Button>
                </div>
              </Card>
            )}

            {error && !proposal && <AlertBanner>{error.message}</AlertBanner>}

            {proposal && (
              <div ref={proposalTop} className="scroll-mt-6">
                <Proposal
                  programme={data}
                  proposal={proposal}
                  ticked={ticked}
                  onToggle={toggle}
                  onMoveTo={moveTo}
                  onSave={save}
                  onRefresh={() => askForProposal()}
                  saving={busy === "save"}
                  refreshing={busy === "preview"}
                  error={error}
                  backTo={backTo}
                />
              </div>
            )}
          </>
        )}
      </PageContainer>
    </div>
  );
}

// The one question for the chosen kind of adjustment.
function Question({ kind, form, programme, missed, onChange }) {
  if (kind === "equipment") {
    const choices = equipmentChoices(programme);
    if (!choices.length) {
      return <p className="text-body-m text-body">This programme only uses your bodyweight, so there's no equipment to swap out.</p>;
    }
    const toggle = (value) =>
      onChange({
        missingEquipment: form.missingEquipment.includes(value)
          ? form.missingEquipment.filter((v) => v !== value)
          : [...form.missingEquipment, value],
      });
    return (
      <fieldset className="flex flex-col gap-3">
        <legend className="text-title text-primary">Which equipment can't you use?</legend>
        <p className="text-body-s text-body">Pick all that apply. Exercises that need them get swapped for ones that don't.</p>
        <div className="flex flex-wrap gap-2.5">
          {choices.map((item) => (
            <ChoiceChip key={item.value} selected={form.missingEquipment.includes(item.value)} onClick={() => toggle(item.value)}>
              {item.label}
            </ChoiceChip>
          ))}
        </div>
      </fieldset>
    );
  }

  if (kind === "time") {
    return (
      <fieldset className="flex flex-col gap-3">
        <legend className="text-title text-primary">How long can a session be now?</legend>
        <p className="text-body-s text-body">Your longest day takes about {longestDay(programme.schedule)} minutes now.</p>
        <div className="flex flex-wrap gap-2.5">
          {timeChoices(programme.schedule).map((minutes) => (
            <ChoiceChip key={minutes} selected={form.sessionMinutes === minutes} onClick={() => onChange({ sessionMinutes: minutes })}>
              {minutes} min
            </ChoiceChip>
          ))}
        </div>
      </fieldset>
    );
  }

  const choices = missedChoices(programme.schedule, missed);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-title text-primary">Which session did you miss?</legend>
      <p className="text-body-s text-body">
        {missed?.length
          ? "Sessions you missed in the last 7 days come first. The one you pick moves to a free day each week."
          : "No missed sessions in the last 7 days. You can still move any day to a free day each week."}
      </p>
      <div className="flex flex-wrap gap-2.5">
        {choices.map((choice) => (
          <ChoiceChip
            key={choice.weekday}
            selected={form.weekday === choice.weekday}
            onClick={() => onChange({ weekday: choice.weekday, toWeekday: null })}
          >
            {dayShort(choice.weekday)} · {choice.title}
            {choice.missedOn && <span className="text-error"> · missed {formatMissedDate(choice.missedOn)}</span>}
          </ChoiceChip>
        ))}
      </div>
    </fieldset>
  );
}

// The proposed changes, grouped by day, each with a tick box and its reason.
function Proposal({ programme, proposal, ticked, onToggle, onMoveTo, onSave, onRefresh, saving, refreshing, error, backTo }) {
  const groups = changesByDay(programme.schedule, proposal.changes);
  const minutes = Object.fromEntries((proposal.days ?? []).map((d) => [d.weekday, d]));
  const nextVersion = proposal.baseVersion + 1;
  const hasChanges = proposal.changes.length > 0;

  return (
    <Card aria-labelledby="proposal-heading" className="overflow-hidden">
      <div className="flex flex-col gap-1 border-b-2 border-ink bg-purple-pale px-5 py-4">
        <h2 id="proposal-heading" className="text-h3 text-primary">
          {hasChanges ? proposal.summary : "Nothing needs to change"}
        </h2>
        {hasChanges && <p className="text-body-s text-body">Nothing is saved until you accept. Untick a change to keep that part as it is.</p>}
      </div>

      {proposal.notes.length > 0 && (
        <ul className="flex flex-col gap-2 border-b-2 border-track bg-yellow-pale px-5 py-3.5">
          {proposal.notes.map((note) => (
            <li key={note} className="flex gap-2.5 text-body-m text-primary">
              <IconInfoCircle size={20} stroke={2} aria-hidden="true" className="mt-0.5 shrink-0 text-yellow-ink" />
              {note}
            </li>
          ))}
        </ul>
      )}

      {proposal.options?.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 border-b-2 border-track px-5 py-3.5 text-label text-primary">
          Move it to
          <select
            value={proposal.changes[0]?.after.weekday ?? ""}
            disabled={refreshing}
            onChange={(event) => onMoveTo(event.target.value)}
            className="h-9 rounded-[10px] border-2 border-field-border bg-canvas px-2 text-label text-primary focus-visible:border-purple-ink focus-visible:outline-none"
          >
            {proposal.options.map((weekday, i) => (
              <option key={weekday} value={weekday}>
                {dayName(weekday)}
                {i === 0 ? " (suggested)" : ""}
              </option>
            ))}
          </select>
        </label>
      )}

      {groups.map((group) => {
        const day = minutes[group.weekday];
        const after = day && dayMinutesWith(programme.schedule, proposal.changes, ticked, group.weekday);
        const tooLong = day && proposal.inputs.sessionMinutes && after > proposal.inputs.sessionMinutes;
        return (
          <section key={group.weekday} aria-label={`${dayName(group.weekday)} changes`} className="border-b-2 border-track px-5 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
              <h3 className="text-title text-primary">
                {dayName(group.weekday)} · {group.title}
              </h3>
              {day && (
                <p className={cn("text-body-s", tooLong ? "text-error" : "text-body")}>
                  about {day.minutesBefore} → {after} min{tooLong && `, longer than ${proposal.inputs.sessionMinutes}`}
                </p>
              )}
            </div>
            <ul className="divide-y-2 divide-track">
              {group.changes.map((change) => {
                const label = changeLabel(change);
                const on = ticked.includes(change.id);
                return (
                  <li key={change.id}>
                    <label className="flex cursor-pointer gap-3 py-3">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => onToggle(change.id)}
                        className="mt-1 size-5 shrink-0 accent-purple-ink"
                      />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-label text-primary">
                          {label.name} <span className={cn("text-body", !on && "line-through")}>{label.detail}</span>
                        </span>
                        <span className="text-body-s text-body">{change.why}</span>
                        {!on && <span className="text-caption text-purple-ink">Kept as it is</span>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <div className="flex flex-col gap-3 px-5 py-4">
        {error && (
          <AlertBanner
            action={
              error.stale && (
                <Button size="s" variant="secondary" icon={IconRefresh} onClick={onRefresh}>
                  Get a new proposal
                </Button>
              )
            }
          >
            {error.message}
          </AlertBanner>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {hasChanges && <p className="text-body-s text-body">{tickedSummary(ticked.length, proposal.changes.length)}</p>}
          <div className="flex-1" />
          <Button variant="secondary" to={backTo}>
            {hasChanges ? "Cancel" : "Back to programme"}
          </Button>
          {hasChanges && (
            <Button onClick={onSave} disabled={saving}>
              {saving ? "Saving…" : `Save as version ${nextVersion}`}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
