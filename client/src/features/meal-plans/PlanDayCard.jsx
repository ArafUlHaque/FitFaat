import { IconCheck, IconMinus, IconPencil, IconPlus, IconToolsKitchen2, IconTrash } from "@tabler/icons-react";
import Button from "@/components/Button.jsx";
import Pill from "@/components/Pill.jsx";
import { cn } from "@/utils/cn.js";
import { NutritionLine, TargetMeter } from "./MealPlanParts.jsx";
import { amountLabel, canPlanOn, dayLabel, formatNumber, MEAL_OPTIONS, shortDate, stepPortion } from "./mealPlanFormat.js";

const MACRO_KEYS = ["proteinGrams", "carbsGrams", "fatGrams"];

function IconButton({ label, icon: Icon, onClick, disabled, tone = "default" }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-40",
        tone === "danger" ? "text-error hover:bg-error-bg" : "text-primary hover:bg-track",
      )}
    >
      <Icon size={20} stroke={2} aria-hidden="true" />
    </button>
  );
}

// One planned meal: portion stepper, nutrition, and Log / Edit / Remove.
function PlannedMealRow({ meal, selecting, selected, onToggle, onStep, onLog, onEdit, onRemove, busy }) {
  const logged = Boolean(meal.diaryEntryId);
  const down = stepPortion(meal.amount, meal.portionUnit, -1);
  const up = stepPortion(meal.amount, meal.portionUnit, 1);
  const canResize = meal.recipeStatus === null;

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-start gap-3">
        {selecting && (
          <label className="-my-2.5 -ml-2.5 flex size-11 shrink-0 cursor-pointer items-center justify-center">
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggle(meal.id)}
              aria-label={`Include ${meal.name} in the shopping list`}
              className="size-6 accent-[var(--ink-900)]"
            />
          </label>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 truncate text-title text-primary">{meal.name}</p>
            {logged && (
              <Pill colour="lime" icon={IconCheck}>
                Logged
              </Pill>
            )}
            {meal.recipeStatus === "deleted" && <Pill colour="pink">Recipe deleted</Pill>}
            {meal.recipeStatus === "unit_changed" && <Pill colour="pink">Recipe changed: edit to update</Pill>}
          </div>
          <NutritionLine nutrition={meal.nutrition} />
        </div>
      </div>

      <div className={cn("flex flex-wrap items-center justify-between gap-2", selecting && "hidden")}>
        <div className="-ml-2.5 flex items-center gap-1" role="group" aria-label={`Portion of ${meal.name}`}>
          <IconButton
            label={`Less ${meal.name}`}
            icon={IconMinus}
            disabled={!canResize || down === null || busy}
            onClick={() => onStep(meal, down)}
          />
          <span className="min-w-20 text-center text-label text-primary" aria-live="polite">
            {amountLabel(meal.amount, meal.portionUnit)}
          </span>
          <IconButton
            label={`More ${meal.name}`}
            icon={IconPlus}
            disabled={!canResize || up === null || busy}
            onClick={() => onStep(meal, up)}
          />
        </div>

        <div className="flex items-center gap-1">
          {!logged && (
            <Button size="s" variant="secondary" icon={IconToolsKitchen2} disabled={busy} onClick={() => onLog(meal)}>
              Log
            </Button>
          )}
          <IconButton label={`Edit ${meal.name}`} icon={IconPencil} disabled={busy} onClick={() => onEdit(meal)} />
          <IconButton label={`Remove ${meal.name}`} icon={IconTrash} tone="danger" disabled={busy} onClick={() => onRemove(meal)} />
        </div>
      </div>
    </li>
  );
}

/**
 * One day of the plan: its meals grouped by breakfast, lunch, dinner and snack,
 * the day's planned totals and, if targets are set, how they compare.
 */
export default function PlanDayCard({ day, today, selecting, selectedIds, onToggle, onAdd, busyId, ...rowActions }) {
  const isToday = day.date === today;
  const label = dayLabel(day.date, today);
  // New meals only go on today up to 4 weeks ahead; past days are for looking back and logging.
  const canAdd = canPlanOn(day.date, today);
  const emptyText = canAdd ? "Nothing planned yet." : day.date < today ? "Nothing was planned." : "Too far ahead to plan yet.";

  return (
    <section
      aria-labelledby={`day-${day.date}`}
      className={cn("chunky flex flex-col gap-4 rounded-[20px] border-ink p-5", isToday ? "bg-yellow-pale" : "bg-canvas")}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col">
          <h2 id={`day-${day.date}`} className="text-h3 text-primary">
            {label}
          </h2>
          {label !== shortDate(day.date) && <p className="text-body-s text-body">{shortDate(day.date)}</p>}
        </div>
        {!selecting && canAdd && (
          <Button size="s" variant="secondary" icon={IconPlus} onClick={() => onAdd(day.date)} aria-label={`Add a meal on ${label}`}>
            Add meal
          </Button>
        )}
      </div>

      {day.mealCount === 0 ? (
        <p className="text-body-s text-body">{emptyText}</p>
      ) : (
        <>
          <div className="flex flex-col divide-y-2 divide-track">
            {MEAL_OPTIONS.filter((option) => day.meals[option.value]?.length).map((option) => (
              <div key={option.value} className="pt-3 first:pt-0">
                <h3 className="text-caption tracking-wide text-body uppercase">{option.label}</h3>
                <ul className="flex flex-col divide-y divide-track">
                  {day.meals[option.value].map((meal) => (
                    <PlannedMealRow
                      key={meal.id}
                      meal={meal}
                      selecting={selecting}
                      selected={selectedIds.has(meal.id)}
                      onToggle={onToggle}
                      busy={busyId === meal.id}
                      {...rowActions}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 border-t-2 border-ink pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-label text-primary">Planned for the day</span>
              <span className="text-label text-primary">{formatNumber(day.totals.calories)} kcal</span>
            </div>
            {day.vsTargets ? (
              <div className="flex flex-col gap-2.5">
                {day.vsTargets.calories && <TargetMeter nutrientKey="calories" comparison={day.vsTargets.calories} />}
                <div className="flex flex-col gap-2.5">
                  {MACRO_KEYS.filter((key) => day.vsTargets[key]).map((key) => (
                    <TargetMeter key={key} nutrientKey={key} comparison={day.vsTargets[key]} compact />
                  ))}
                </div>
              </div>
            ) : (
              <NutritionLine nutrition={day.totals} />
            )}
          </div>
        </>
      )}
    </section>
  );
}
