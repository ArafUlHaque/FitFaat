import { IconArrowRight, IconCalendarMonth } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import Button from "@/components/Button.jsx";
import DayToggle from "@/components/DayToggle.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import Input from "@/components/Input.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import { featurePage, groupNavPills } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { Card } from "./ProgrammeParts.jsx";
import ProgrammeReview from "./ProgrammeReview.jsx";
import { CUSTOM_DRAFT_KEY, clearDraft, loadDraft, saveDraft } from "./programmeDraft.js";
import {
  WEEKDAYS,
  checkCustomSetup,
  dayLetter,
  dayName,
  daysSummary,
  emptyDayProblem,
  newCustomProgramme,
  saveErrors,
  toCustomBody,
  toggleDay,
} from "./programmeFormat.js";
import { saveCustomProgramme } from "./programmeService.js";

const PROGRAMMES = featurePage("programmes");

// A fresh draft. `stage` is "setup" (name and days) or "build" (the editor).
function newDraft(userId) {
  return { userId, stage: "setup", name: "", days: [], proposal: null, selectedDay: null };
}

// Pick up the draft from this tab, unless it belongs to someone who signed out.
function startingDraft(userId) {
  const saved = loadDraft(CUSTOM_DRAFT_KEY);
  return saved?.userId === userId && saved.stage ? saved : newDraft(userId);
}

// Step 1: the programme's name and the days the user wants to train.
function SetupForm({ draft, onChange, onContinue }) {
  const [errors, setErrors] = useState({});

  function next(event) {
    event.preventDefault();
    const problems = checkCustomSetup(draft);
    if (Object.keys(problems).length) return setErrors(problems);
    onContinue();
  }

  return (
    <Card as="form" onSubmit={next} noValidate className="flex flex-col gap-6 p-6 md:p-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-h2 text-primary md:text-h1">Build your own programme</h1>
        <p className="text-body-m text-body">
          Name it and pick the days you'll train. Next you'll add exercises from the library to each day.
        </p>
      </div>

      <Input
        label="Programme name"
        value={draft.name}
        maxLength={60}
        autoComplete="off"
        helper='For example "Push pull legs"'
        error={errors.name}
        onChange={(event) => {
          onChange({ name: event.target.value });
          setErrors((previous) => ({ ...previous, name: undefined }));
        }}
        className="w-[min(420px,100%)]"
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-label text-primary">Training days</legend>
        <div className="flex flex-wrap gap-2.5">
          {WEEKDAYS.map((weekday) => (
            <DayToggle
              key={weekday}
              dayName={dayName(weekday)}
              selected={draft.days.includes(weekday)}
              onClick={() => {
                onChange({ days: toggleDay(draft.days, weekday) });
                setErrors((previous) => ({ ...previous, days: undefined }));
              }}
            >
              {dayLetter(weekday)}
            </DayToggle>
          ))}
        </div>
        <div aria-live="polite" className="flex flex-col items-start gap-1.5">
          <Pill icon={IconCalendarMonth}>{daysSummary(draft.days)}</Pill>
          {errors.days && <p className="text-caption text-error">{errors.days}</p>}
        </div>
        <p className="text-caption text-body">You can add, remove or move days later.</p>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" to={PROGRAMMES.path}>
          Cancel
        </Button>
        <Button type="submit" icon={IconArrowRight}>
          Start building
        </Button>
      </div>
    </Card>
  );
}

/**
 * Custom programme at /programmes/custom: a programme the user builds from scratch,
 * with no quiz. Setup (name and days) → the same editor as a generated programme, where
 * rest days can be added and days removed → save with POST /programmes/custom.
 * The draft is kept in sessionStorage, so a refresh doesn't lose it.
 * Not in Figma yet (DESIGN.md → Where the code differs).
 */
export default function CustomProgrammePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(() => startingDraft(user?.id));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const update = (changes) => setDraft((previous) => ({ ...previous, ...changes }));

  useEffect(() => {
    saveDraft(draft, CUSTOM_DRAFT_KEY);
  }, [draft]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [draft.stage]);

  function startBuilding() {
    const proposal = newCustomProgramme(draft.name, draft.days);
    update({ stage: "build", proposal, selectedDay: proposal.schedule[0].weekday });
  }

  function startOver() {
    if (!window.confirm("Start over? The days and exercises you've added will be lost.")) return;
    setSaveError(null);
    setDraft(newDraft(user?.id));
  }

  async function save() {
    const problem = emptyDayProblem(draft.proposal.schedule);
    if (problem) {
      setSaveError({ message: problem, byExercise: {}, other: [] });
      window.scrollTo(0, 0);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const { programme } = await saveCustomProgramme(toCustomBody(draft.proposal));
      clearDraft(CUSTOM_DRAFT_KEY);
      navigate(`${PROGRAMMES.path}/${programme.id}`, { state: { saved: true } });
    } catch (error) {
      setSaveError({ message: error.message, ...saveErrors(error.details, draft.proposal.schedule) });
      setSaving(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <title>Build your own programme · FitFaat</title>
      <FeatureHeader
        group={PROGRAMMES.group.label}
        page="Build your own"
        pages={groupNavPills(PROGRAMMES.group)}
        back={{ to: PROGRAMMES.path, label: "Programmes" }}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-6 pt-10 pb-16">
        {draft.stage === "setup" || !draft.proposal ? (
          <SetupForm draft={draft} onChange={update} onContinue={startBuilding} />
        ) : (
          <ProgrammeReview
            custom
            proposal={draft.proposal}
            selectedDay={draft.selectedDay}
            onSelectDay={(selectedDay) => update({ selectedDay })}
            onChange={(proposal) => {
              update({ proposal });
              setSaveError(null);
            }}
            onSave={save}
            saving={saving}
            saveError={saveError}
            secondary={{ label: "Start over", onClick: startOver }}
          />
        )}
      </PageContainer>
    </div>
  );
}
