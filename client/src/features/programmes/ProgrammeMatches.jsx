import { IconArrowRight, IconZoomQuestion } from "@tabler/icons-react";
import Button from "@/components/Button.jsx";
import { pathOf } from "@/app/navigation.js";
import { AnswerPills, TemplateCard } from "./ProgrammeParts.jsx";
import { plural } from "./programmeFormat.js";

// "Edit answers" as a text link, after the answer pills (Figma 85:1039).
function EditAnswersLink({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 px-1 text-button-s text-purple-ink underline underline-offset-2"
    >
      Edit answers
    </button>
  );
}

/**
 * The result of the quiz: up to 3 matching templates (Figma 85:1039), or
 * "No programme fits those answers yet" with the reasons and suggested changes (85:1526).
 */
export default function ProgrammeMatches({ answers, result, onChoose, onEditAnswers }) {
  if (result.noFit) {
    const { reasons, suggestions } = result.noFit;
    return (
      <div className="mx-auto flex max-w-[640px] flex-col items-center gap-4 py-6 text-center">
        <span className="chunky-sm flex size-16 items-center justify-center rounded-full border-ink bg-purple-pale text-purple-ink">
          <IconZoomQuestion size={32} stroke={2} aria-hidden="true" />
        </span>
        <h1 className="text-h2 text-primary">No programme fits those answers yet</h1>
        <AnswerPills answers={answers} />
        <ul className="flex flex-col gap-1 text-body-m text-body">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        <h2 className="mt-2 text-title text-primary">Try one of these changes</h2>
        <ul className="flex flex-col items-center gap-2">
          {suggestions.map((suggestion) => (
            <li
              key={suggestion}
              className="flex items-start gap-2 rounded-[14px] bg-purple-pale px-4 py-2 text-left text-label text-purple-ink"
            >
              <IconArrowRight size={18} stroke={2} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
              {suggestion}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          <Button variant="secondary" to={pathOf("library")}>
            Browse exercise library
          </Button>
          <Button variant="secondary" to={`${pathOf("programmes")}/custom`}>
            Build your own
          </Button>
          <Button onClick={onEditAnswers}>Edit answers</Button>
        </div>
      </div>
    );
  }

  const count = result.matches.length;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-h2 text-primary md:text-h1">
          {count === 1 ? "1 programme matches" : `${plural(count, "programme")} match`} your answers
        </h1>
        <p className="text-body-m text-body">Choose one to see the full plan. You can still change exercises after.</p>
      </div>
      <AnswerPills answers={answers}>
        <EditAnswersLink onClick={onEditAnswers} />
      </AnswerPills>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {result.matches.map((match) => (
          <TemplateCard key={match.templateKey} match={match} onChoose={onChoose} />
        ))}
      </div>
      <p className="text-body-s text-body">
        Templates are matched on goal, training days, experience, equipment and session length.
      </p>
    </div>
  );
}
