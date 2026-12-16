import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import { featurePage, groupNavPills } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import ProgrammeMatches from "./ProgrammeMatches.jsx";
import ProgrammeQuiz from "./ProgrammeQuiz.jsx";
import ProgrammeReview from "./ProgrammeReview.jsx";
import { clearDraft, loadDraft, saveDraft } from "./programmeDraft.js";
import { emptyAnswers, proposalFromMatch, saveErrors, toApiAnswers, toSaveBody } from "./programmeFormat.js";
import { generateProgrammes, saveProgramme } from "./programmeService.js";

const PROGRAMMES = featurePage("programmes");

// A fresh draft. `stage` is which screen shows: "quiz", "matches" or "review".
function newDraft(userId) {
  return { userId, stage: "quiz", step: 1, answers: emptyAnswers(), result: null, proposal: null, selectedDay: null, edited: false };
}

// Pick up the draft from this tab, unless it belongs to someone who signed out.
function startingDraft(userId) {
  const saved = loadDraft();
  return saved?.userId === userId && saved.answers ? saved : newDraft(userId);
}

/**
 * New programme at /programmes/new (requirement 4.7, Figma section 84:798):
 * quiz → matching templates (or "no template fits") → review and edit → save.
 * The draft is kept in sessionStorage, so a refresh or a trip to another page doesn't lose it.
 */
export default function NewProgrammePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(() => startingDraft(user?.id));
  const [submitting, setSubmitting] = useState(false);
  const [quizError, setQuizError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const update = (changes) => setDraft((previous) => ({ ...previous, ...changes }));

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);
  // Each screen starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [draft.stage]);

  async function findProgrammes() {
    setSubmitting(true);
    setQuizError(null);
    try {
      const { matches, noFit } = await generateProgrammes(toApiAnswers(draft.answers));
      update({ stage: "matches", result: { matches, noFit }, proposal: null });
    } catch (error) {
      setQuizError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  // Changing answers makes the matches out of date, so they are found again afterwards.
  function editAnswers() {
    update({ stage: "quiz", step: 1, result: null, proposal: null, edited: false });
  }

  function choose(match) {
    const proposal = proposalFromMatch(match);
    setSaveError(null);
    update({ stage: "review", proposal, selectedDay: proposal.schedule[0].weekday, edited: false });
  }

  function otherTemplates() {
    if (draft.edited && !window.confirm(`Go back to the other templates? Your changes to ${draft.proposal.name} will be lost.`)) {
      return;
    }
    update({ stage: "matches", proposal: null, edited: false });
  }

  async function save() {
    setSaving(true);
    setSaveError(null);
    try {
      const { programme } = await saveProgramme(toSaveBody(draft.proposal, draft.answers));
      clearDraft();
      navigate(`${PROGRAMMES.path}/${programme.id}`, { state: { saved: true } });
    } catch (error) {
      setSaveError({ message: error.message, ...saveErrors(error.details, draft.proposal.schedule) });
      setSaving(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <title>New programme · FitFaat</title>
      <FeatureHeader
        group={PROGRAMMES.group.label}
        page="New programme"
        pages={groupNavPills(PROGRAMMES.group)}
        back={{ to: PROGRAMMES.path, label: "Programmes" }}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="pt-10 pb-16">
        {draft.stage === "quiz" && (
          <ProgrammeQuiz
            step={draft.step}
            answers={draft.answers}
            onChange={(changes) => update({ answers: { ...draft.answers, ...changes } })}
            onStep={(step) => update({ step })}
            onSubmit={findProgrammes}
            submitting={submitting}
            error={quizError}
          />
        )}

        {draft.stage === "matches" && draft.result && (
          <ProgrammeMatches answers={draft.answers} result={draft.result} onChoose={choose} onEditAnswers={editAnswers} />
        )}

        {draft.stage === "review" && draft.proposal && (
          <ProgrammeReview
            proposal={draft.proposal}
            answers={draft.answers}
            selectedDay={draft.selectedDay}
            onSelectDay={(selectedDay) => update({ selectedDay })}
            onChange={(proposal) => {
              setSaveError(null);
              update({ proposal, edited: true });
            }}
            onSave={save}
            saving={saving}
            saveError={saveError}
            secondary={{ label: "Other templates", onClick: otherTemplates }}
          />
        )}
      </PageContainer>
    </div>
  );
}
