import {
  IconBarbell,
  IconCalendarMonth,
  IconFlame,
  IconRun,
  IconSeedling,
  IconTrendingUp,
  IconTrophy,
} from "@tabler/icons-react";
import { useEffect, useRef } from "react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import ChoiceChip from "@/components/ChoiceChip.jsx";
import DayToggle from "@/components/DayToggle.jsx";
import GoalOption from "@/components/GoalOption.jsx";
import Pill from "@/components/Pill.jsx";
import StepProgress from "@/components/StepProgress.jsx";
import {
  EQUIPMENT,
  GOALS,
  LEVELS,
  QUIZ_STEPS,
  SESSION_LENGTHS,
  WEEKDAYS,
  dayLetter,
  dayName,
  daysSummary,
  isFullGym,
  isStepComplete,
  toggleDay,
  toggleEquipment,
} from "./programmeFormat.js";

const GOAL_ICONS = { build_muscle: IconBarbell, lose_fat: IconFlame, get_stronger: IconTrophy, general_fitness: IconRun };
const LEVEL_ICONS = { beginner: IconSeedling, intermediate: IconTrendingUp, advanced: IconBarbell };

// Step label, question and subtitle for each step (Figma "Programme quiz / Question header" 91:1556).
const QUESTIONS = {
  1: { label: "Goal", question: "What's your main goal?", subtitle: "Pick one. You can change it later." },
  2: { label: "Days", question: "Which days can you train?", subtitle: "Pick the days you're free. We'll put rest days in between." },
  3: { label: "Level", question: "Which best describes you?", subtitle: "Pick the one closest to how long you've been training." },
  4: { label: "Equipment", question: "What equipment can you use?", subtitle: "Pick everything you have access to." },
  5: { label: "Session length", question: "How long can each session be?", subtitle: "Includes a 5-minute warm-up." },
};

/**
 * The programme quiz, one question per step (Figma 84:799 to 84:1123).
 * The parent keeps the answers and the step, so they survive going back and forth
 * to the matches. The last step's button asks the server for matching templates.
 */
export default function ProgrammeQuiz({ step, answers, onChange, onStep, onSubmit, submitting, error }) {
  const heading = useRef(null);
  const { label, question, subtitle } = QUESTIONS[step];
  const complete = isStepComplete(step, answers);
  const isLast = step === QUIZ_STEPS;

  // Move focus to the new question so keyboard and screen-reader users start there.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  function next(event) {
    event.preventDefault();
    if (!complete || submitting) return;
    if (isLast) onSubmit();
    else onStep(step + 1);
  }

  return (
    <form onSubmit={next} className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-8 text-center">
      <StepProgress
        step={step}
        total={QUIZ_STEPS}
        tone="purple"
        onBack={step > 1 ? () => onStep(step - 1) : undefined}
        className="w-full"
      />

      <div className="flex flex-col items-center gap-2">
        <p className="text-label text-purple-ink">
          Step {step} · {label}
        </p>
        <h1 ref={heading} tabIndex={-1} className="text-h2 text-primary focus-visible:outline-none md:text-h1">
          {question}
        </h1>
        <p className="text-body-m text-body">{subtitle}</p>
      </div>

      {step === 1 && (
        <div role="group" aria-label="Your goal" className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
          {GOALS.map((goal) => (
            <GoalOption
              key={goal.value}
              icon={GOAL_ICONS[goal.value]}
              selected={answers.goal === goal.value}
              onClick={() => onChange({ goal: goal.value })}
            >
              {goal.label}
            </GoalOption>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col items-center gap-5">
          <div role="group" aria-label="Training days" className="flex flex-wrap justify-center gap-2.5">
            {WEEKDAYS.map((weekday) => (
              <DayToggle
                key={weekday}
                dayName={dayName(weekday)}
                selected={answers.trainingDays.includes(weekday)}
                onClick={() => onChange({ trainingDays: toggleDay(answers.trainingDays, weekday) })}
              >
                {dayLetter(weekday)}
              </DayToggle>
            ))}
          </div>
          <div aria-live="polite">
            <Pill icon={IconCalendarMonth}>{daysSummary(answers.trainingDays)}</Pill>
          </div>
        </div>
      )}

      {step === 3 && (
        <div role="group" aria-label="Your level" className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
          {LEVELS.map((level) => (
            <GoalOption
              key={level.value}
              icon={LEVEL_ICONS[level.value]}
              selected={answers.experience === level.value}
              onClick={() => onChange({ experience: level.value })}
            >
              <span className="flex flex-col gap-1">
                {level.label}
                <span className="text-caption text-body">{level.hint}</span>
              </span>
            </GoalOption>
          ))}
        </div>
      )}

      {step === 4 && (
        <div role="group" aria-label="Your equipment" className="flex flex-wrap justify-center gap-2.5">
          <ChoiceChip
            selected={isFullGym(answers.equipment)}
            onClick={() => onChange(toggleEquipment(answers, "full_gym"))}
          >
            Full gym
          </ChoiceChip>
          {EQUIPMENT.map((item) => (
            <ChoiceChip
              key={item.value}
              selected={answers.equipment.includes(item.value)}
              onClick={() => onChange(toggleEquipment(answers, item.value))}
            >
              {item.label}
            </ChoiceChip>
          ))}
          <ChoiceChip selected={answers.bodyweightOnly} onClick={() => onChange(toggleEquipment(answers, "bodyweight"))}>
            Bodyweight only
          </ChoiceChip>
        </div>
      )}

      {step === 5 && (
        <div role="group" aria-label="Session length" className="flex flex-wrap justify-center gap-2.5">
          {SESSION_LENGTHS.map((minutes) => (
            <ChoiceChip
              key={minutes}
              selected={answers.sessionMinutes === minutes}
              onClick={() => onChange({ sessionMinutes: minutes })}
            >
              {minutes} min
            </ChoiceChip>
          ))}
        </div>
      )}

      {error && <AlertBanner className="w-full text-left">{error}</AlertBanner>}

      <Button type="submit" disabled={!complete || submitting}>
        {isLast ? (submitting ? "Finding programmes…" : "Show programmes") : "Continue"}
      </Button>
    </form>
  );
}
