import { useState } from "react";
import {
  IconCalendarEvent,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconRefresh,
  IconShoppingCart,
  IconTarget,
} from "@tabler/icons-react";
import { useNavigate, useSearchParams } from "react-router";
import { FEATURE_GROUPS, groupNavPills, pathOf } from "@/app/navigation.js";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import Tabs from "@/components/Tabs.jsx";
import { useAuth } from "@/features/auth/useAuth.js";
import { getRecipes } from "@/features/recipes/recipeService.js";
import { useApiData } from "@/hooks/useApiData.js";
import { TargetMeter } from "./MealPlanParts.jsx";
import {
  addDays,
  canGoForward,
  defaultShoppingSelection,
  formatNumber,
  isISODate,
  lastPlanDate,
  PLAN_DAYS,
  rangeLabel,
  shortDate,
  todayLocalISO,
  whenLabel,
} from "./mealPlanFormat.js";
import {
  addPlannedMeal,
  createShoppingList,
  deletePlannedMeal,
  getMealPlan,
  logPlannedMeal,
  updatePlannedMeal,
} from "./mealPlanService.js";
import PlanDayCard from "./PlanDayCard.jsx";
import PlannedMealDialog from "./PlannedMealDialog.jsx";
import ShoppingListsPanel from "./ShoppingListsPanel.jsx";
import TargetsDialog from "./TargetsDialog.jsx";

const NUTRITION_GROUP = FEATURE_GROUPS.find((g) => g.key === "nutrition");
const TABS = [
  { value: "plan", label: "Week plan" },
  { value: "shopping", label: "Shopping lists" },
];

// "Daily targets: 2,000 kcal · Protein 120 g · Fat 70 g"
function targetsText(targets) {
  const parts = [`${formatNumber(targets.calories)} kcal`];
  if (targets.proteinGrams) parts.push(`Protein ${targets.proteinGrams} g`);
  if (targets.carbsGrams) parts.push(`Carbs ${targets.carbsGrams} g`);
  if (targets.fatGrams) parts.push(`Fat ${targets.fatGrams} g`);
  return parts.join(" · ");
}

/**
 * Meal scheduling and shopping list (requirement 4.9). Not in Figma: built from the
 * Recipes kit (DESIGN.md → Where the code differs → Meal plans).
 *
 * The week shown and the tab live in the address (?from=2026-12-18&tab=shopping),
 * so Back from a shopping list returns to the same place.
 */
export default function MealPlansPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = todayLocalISO();
  const from = isISODate(params.get("from")) ? params.get("from") : today;
  const tab = params.get("tab") === "shopping" ? "shopping" : "plan";

  const plan = useApiData((signal) => getMealPlan(from, PLAN_DAYS, { signal }), [from]);
  const recipes = useApiData((signal) => getRecipes({ signal }), []);

  const [dialog, setDialog] = useState(null); // { meal } to edit, or { slot } to add, plus a key
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [logged, setLogged] = useState(null);
  const [creatingList, setCreatingList] = useState(false);

  const data = plan.data;

  function setParam(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    setParams(next);
  }

  function goToWeek(nextFrom) {
    setSelecting(false);
    setParam({ from: nextFrom === today ? null : nextFrom });
  }

  // Runs one change to a planned meal, then reloads the plan so every total comes from the server.
  async function act(meal, action) {
    setBusyId(meal?.id ?? null);
    setActionError(null);
    try {
      const result = await action();
      plan.reload();
      return result;
    } catch (err) {
      setActionError(err.message);
      return null;
    } finally {
      setBusyId(null);
    }
  }

  async function handleDialogSubmit(payload) {
    // Errors are thrown back to the dialog so it can show them beside the fields.
    if (dialog.meal) await updatePlannedMeal(dialog.meal.id, payload);
    else await addPlannedMeal(payload);
    setDialog(null);
    plan.reload();
  }

  async function handleLog(meal) {
    const result = await act(meal, () => logPlannedMeal(meal.id));
    if (result) setLogged({ name: meal.name, ...result.entry });
  }

  function handleRemove(meal) {
    const note = meal.diaryEntryId ? " It stays in your food diary." : "";
    if (!window.confirm(`Remove ${meal.name} from your plan?${note}`)) return;
    act(meal, () => deletePlannedMeal(meal.id));
  }

  function startShoppingList() {
    setParam({ tab: null });
    setSelecting(true);
    setSelectedIds(new Set(data ? defaultShoppingSelection(data.days) : []));
  }

  function toggleSelected(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function makeShoppingList() {
    setCreatingList(true);
    setActionError(null);
    try {
      const list = await createShoppingList([...selectedIds]);
      navigate(`/meal-plans/shopping-lists/${list.id}`);
    } catch (err) {
      setActionError(err.message);
      setCreatingList(false);
    }
  }

  const to = addDays(from, PLAN_DAYS - 1);

  return (
    <div className="min-h-dvh">
      <title>Meal plans · FitFaat</title>
      <FeatureHeader group="Nutrition" page="Meal plans" pages={groupNavPills(NUTRITION_GROUP)} user={user} onSignOut={signOut} />

      <PageContainer as="main" className="flex flex-col gap-6 pt-8 pb-32">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-h1 text-primary">Meal plan</h1>
            <p className="text-body-s text-body">Plan meals ahead, compare them with your targets and shop for them.</p>
          </div>
          {tab === "plan" && !selecting && (
            <Button size="s" variant="secondary" icon={IconShoppingCart} onClick={startShoppingList} disabled={!data?.summary.mealCount}>
              Make shopping list
            </Button>
          )}
        </div>

        <Tabs
          label="Meal plan views"
          panelId="meal-plan-panel"
          tabs={TABS}
          value={tab}
          onChange={(value) => {
            setSelecting(false);
            setParam({ tab: value === "plan" ? null : value });
          }}
        />

        <div role="tabpanel" id="meal-plan-panel" className="flex flex-col gap-6">
          {tab === "shopping" ? (
            <ShoppingListsPanel onMakeList={startShoppingList} />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button
                    size="s"
                    variant="secondary"
                    icon={IconChevronLeft}
                    onClick={() => goToWeek(addDays(from, -PLAN_DAYS))}
                    aria-label="Previous 7 days"
                  />
                  <p className="min-w-44 text-center text-title text-primary" aria-live="polite">
                    {rangeLabel(from, to)}
                  </p>
                  <Button
                    size="s"
                    variant="secondary"
                    icon={IconChevronRight}
                    onClick={() => goToWeek(addDays(from, PLAN_DAYS))}
                    disabled={!canGoForward(from, today)}
                    aria-label="Next 7 days"
                  />
                </div>
                {!canGoForward(from, today) && (
                  <p className="text-body-s text-body">
                    You can plan up to 4 weeks ahead, until {shortDate(lastPlanDate(today))}.
                  </p>
                )}
                {from !== today && (
                  <Button size="s" variant="secondary" onClick={() => goToWeek(today)}>
                    Back to today
                  </Button>
                )}
              </div>

              {logged && (
                <div
                  role="status"
                  className="chunky flex flex-wrap items-center justify-between gap-3 rounded-[20px] border-ink bg-lime-pale px-5 py-4"
                >
                  <p className="flex items-center gap-2.5 text-label text-primary">
                    <IconCheck size={20} stroke={2.5} className="shrink-0 text-lime-ink" aria-hidden="true" />
                    Logged {logged.name} ({formatNumber(logged.calories)} kcal) to {logged.mealType} {whenLabel(logged.date, today)}.
                  </p>
                  <div className="flex gap-2">
                    <Button to={pathOf("foodDiary")} variant="secondary" size="s">
                      View food diary
                    </Button>
                    <Button variant="secondary" size="s" onClick={() => setLogged(null)}>
                      Dismiss
                    </Button>
                  </div>
                </div>
              )}

              {actionError && <AlertBanner>{actionError}</AlertBanner>}

              {plan.error ? (
                <AlertBanner
                  action={
                    <Button variant="secondary" size="s" icon={IconRefresh} onClick={plan.reload}>
                      Try again
                    </Button>
                  }
                >
                  {plan.error.message}
                </AlertBanner>
              ) : !data || data.from !== from ? (
                <div className="flex flex-col gap-4" aria-busy="true">
                  <Skeleton className="h-28" />
                  <Skeleton className="h-48" />
                  <Skeleton className="h-48" />
                </div>
              ) : (
                <>
                  <section
                    aria-label="Nutrition targets"
                    className="chunky flex flex-col gap-4 rounded-[20px] border-ink bg-canvas p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-yellow-pale">
                          <IconTarget size={22} stroke={2} className="text-yellow-ink" aria-hidden="true" />
                        </span>
                        <div className="flex flex-col">
                          <h2 className="text-title text-primary">{data.targets ? "Daily targets" : "No targets yet"}</h2>
                          <p className="text-body-s text-body">
                            {data.targets ? targetsText(data.targets) : "Set daily targets to see how each planned day compares."}
                          </p>
                        </div>
                      </div>
                      <Button size="s" variant={data.targets ? "secondary" : "primary"} onClick={() => setTargetsOpen(true)}>
                        {data.targets ? "Edit targets" : "Set targets"}
                      </Button>
                    </div>
                    {data.summary.averageVsTargets?.calories && (
                      <div className="flex flex-col gap-1.5 border-t-2 border-track pt-4">
                        <p className="text-label text-primary">
                          Average over {data.summary.plannedDayCount} planned{" "}
                          {data.summary.plannedDayCount === 1 ? "day" : "days"}
                        </p>
                        <TargetMeter nutrientKey="calories" comparison={data.summary.averageVsTargets.calories} />
                      </div>
                    )}
                  </section>

                  {data.summary.mealCount === 0 && (
                    <div className="flex items-start gap-3 rounded-[20px] bg-yellow-pale px-5 py-4">
                      <IconCalendarEvent size={22} stroke={2} className="mt-0.5 shrink-0 text-yellow-ink" aria-hidden="true" />
                      {to < today ? (
                        <p className="text-body-s text-primary">
                          Nothing was planned for these days. Meals can be planned from today up to 4 weeks ahead.
                        </p>
                      ) : (
                        <p className="text-body-s text-primary">
                          Nothing planned for these days. Use <strong>Add meal</strong> on a day to plan a saved recipe or
                          any other food. Planned meals aren't counted as eaten until you log them.
                        </p>
                      )}
                    </div>
                  )}

                  {selecting && (
                    <p className="text-body-s text-body">
                      Tick the meals you're shopping for. Meals you've already logged start unticked.
                    </p>
                  )}

                  <div className="grid items-start gap-6 lg:grid-cols-2">
                    {data.days.map((day) => (
                      <PlanDayCard
                        key={day.date}
                        day={day}
                        today={today}
                        selecting={selecting}
                        selectedIds={selectedIds}
                        onToggle={toggleSelected}
                        busyId={busyId}
                        onAdd={(date) => setDialog({ key: Date.now(), slot: { date } })}
                        onEdit={(meal) => setDialog({ key: Date.now(), meal })}
                        onStep={(meal, amount) => act(meal, () => updatePlannedMeal(meal.id, { amount }))}
                        onLog={handleLog}
                        onRemove={handleRemove}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </PageContainer>

      {selecting && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t-2 border-ink bg-canvas">
          <PageContainer className="flex flex-wrap items-center justify-between gap-3 py-4">
            <p className="text-label text-primary" aria-live="polite">
              {selectedIds.size} {selectedIds.size === 1 ? "meal" : "meals"} selected
            </p>
            <div className="flex gap-3">
              <Button variant="secondary" size="s" onClick={() => setSelecting(false)}>
                Cancel
              </Button>
              <Button size="s" icon={IconShoppingCart} disabled={selectedIds.size === 0 || creatingList} onClick={makeShoppingList}>
                {creatingList ? "Making list…" : "Make list"}
              </Button>
            </div>
          </PageContainer>
        </div>
      )}

      {dialog && (
        <PlannedMealDialog
          key={dialog.key}
          open
          onClose={() => setDialog(null)}
          meal={dialog.meal ?? null}
          slot={dialog.slot}
          recipes={recipes}
          onSubmit={handleDialogSubmit}
        />
      )}

      {targetsOpen && data && (
        <TargetsDialog
          open
          targets={data.targets}
          onClose={() => setTargetsOpen(false)}
          onSaved={() => {
            setTargetsOpen(false);
            plan.reload();
          }}
        />
      )}
    </div>
  );
}
