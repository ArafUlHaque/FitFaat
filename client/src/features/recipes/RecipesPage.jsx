import { useState } from "react";
import {
  IconCheck,
  IconChefHat,
  IconPlus,
  IconRefresh,
  IconToolsKitchen2,
} from "@tabler/icons-react";
import { FEATURE_GROUPS, groupNavPills, pathOf } from "@/app/navigation.js";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { useAuth } from "@/features/auth/useAuth.js";
import { useApiData } from "@/hooks/useApiData.js";
import LogPortionPanel from "./LogPortionPanel.jsx";
import RecipeEditor from "./RecipeEditor.jsx";
import { createRecipe, deleteRecipe, getRecipes, updateRecipe } from "./recipeService.js";

const NUTRITION_GROUP = FEATURE_GROUPS.find((g) => g.key === "nutrition");

export default function RecipesPage() {
  const { user, signOut } = useAuth();
  const { data: recipes, error, isLoading, reload } = useApiData(
    (signal) => getRecipes({ signal }),
    [],
  );

  // "list" | "create" | "edit"
  const [viewMode, setViewMode] = useState("list");
  const [editingRecipe, setEditingRecipe] = useState(null);
  const [loggingRecipe, setLoggingRecipe] = useState(null);
  const [loggedBanner, setLoggedBanner] = useState(null);
  const [actionError, setActionError] = useState(null);

  function openCreate() {
    setEditingRecipe(null);
    setLoggingRecipe(null);
    setActionError(null);
    setViewMode("create");
  }

  function openEdit(recipe) {
    setEditingRecipe(recipe);
    setLoggingRecipe(null);
    setActionError(null);
    setViewMode("edit");
  }

  async function handleSaveRecipe(payload) {
    if (viewMode === "edit" && editingRecipe) {
      await updateRecipe(editingRecipe.id, payload);
    } else {
      await createRecipe(payload);
    }
    setViewMode("list");
    setEditingRecipe(null);
    reload();
  }

  async function handleDeleteRecipe(recipe) {
    setActionError(null);
    await deleteRecipe(recipe.id);
    if (loggingRecipe?.id === recipe.id) setLoggingRecipe(null);
    setViewMode("list");
    setEditingRecipe(null);
    reload();
  }

  function handlePortionLogged(entry, recipe) {
    setLoggingRecipe(null);
    setLoggedBanner({
      recipeName: recipe.name,
      date: entry.date,
      mealType: entry.mealType,
      calories: entry.calories,
    });
  }

  const list = recipes ?? [];
  const isEditing = viewMode === "create" || viewMode === "edit";

  return (
    <div className="min-h-dvh">
      <title>Recipes · FitFaat</title>
      <FeatureHeader
        group="Nutrition"
        page="Recipes"
        pages={groupNavPills(NUTRITION_GROUP)}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-8 pt-8 pb-20">
        {isEditing ? (
          <RecipeEditor
            initialRecipe={editingRecipe}
            onSave={handleSaveRecipe}
            onDelete={editingRecipe ? handleDeleteRecipe : undefined}
            onCancel={() => {
              setViewMode("list");
              setEditingRecipe(null);
            }}
            onLogPortion={(recipe) => {
              setViewMode("list");
              setEditingRecipe(null);
              setLoggingRecipe(recipe);
            }}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="text-h1 text-primary">Your recipes</h1>
                {!isLoading && !error && list.length > 0 && (
                  <p className="text-body-s text-body">
                    {list.length} {list.length === 1 ? "recipe" : "recipes"}
                  </p>
                )}
              </div>

              {list.length > 0 && (
                <Button size="s" icon={IconPlus} onClick={openCreate}>
                  New recipe
                </Button>
              )}
            </div>

            {loggedBanner && (
              <div
                role="status"
                className="chunky flex flex-wrap items-center justify-between gap-3 rounded-[20px] border-ink bg-lime-pale px-5 py-4"
              >
                <div className="flex items-center gap-2.5">
                  <IconCheck
                    size={20}
                    stroke={2.5}
                    className="shrink-0 text-lime-ink"
                    aria-hidden="true"
                  />
                  <p className="text-label text-primary">
                    Logged {loggedBanner.recipeName} ({loggedBanner.calories} kcal) to{" "}
                    {loggedBanner.mealType} on {loggedBanner.date}.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button to={pathOf("foodDiary")} variant="secondary" size="s">
                    View food diary
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="s"
                    onClick={() => setLoggedBanner(null)}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            )}

            {actionError && <AlertBanner>{actionError}</AlertBanner>}

            {loggingRecipe && (
              <LogPortionPanel
                recipe={loggingRecipe}
                onClose={() => setLoggingRecipe(null)}
                onLogged={handlePortionLogged}
              />
            )}

            {isLoading && (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
                <Skeleton className="h-44" />
                <Skeleton className="h-44" />
                <Skeleton className="h-44" />
              </div>
            )}

            {error && (
              <AlertBanner
                action={
                  <Button variant="secondary" size="s" icon={IconRefresh} onClick={reload}>
                    Try again
                  </Button>
                }
              >
                {error.message}
              </AlertBanner>
            )}

            {!isLoading && !error && list.length === 0 && (
              <div className="chunky flex flex-col items-center gap-3 rounded-[20px] border-ink bg-canvas px-6 py-16 text-center">
                <span className="flex size-14 items-center justify-center rounded-full bg-yellow-pale">
                  <IconChefHat size={28} stroke={2} className="text-yellow-ink" aria-hidden="true" />
                </span>
                <h2 className="text-h3 text-primary">Create your first recipe</h2>
                <p className="max-w-md text-body-s text-body">
                  Add your ingredients and the number of servings. We'll work out the calories and
                  macros in each serving.
                </p>
                <div className="pt-2">
                  <Button size="s" icon={IconPlus} onClick={openCreate}>
                    New recipe
                  </Button>
                </div>
              </div>
            )}

            {!isLoading && !error && list.length > 0 && (
              <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((recipe) => {
                  const isCooked = recipe.splitMode === "cooked_weight";
                  const portionSummary = isCooked
                    ? `${recipe.cookedWeightGrams} g cooked · ${recipe.perPortion.calories} kcal / 100 g`
                    : `${recipe.servings} ${recipe.servings === 1 ? "serving" : "servings"} · ${recipe.perPortion.calories} kcal each`;

                  return (
                    <li
                      key={recipe.id}
                      className="chunky flex flex-col justify-between gap-4 rounded-[20px] border-ink bg-canvas p-5"
                    >
                      <button
                        type="button"
                        onClick={() => openEdit(recipe)}
                        className="flex flex-col items-start gap-3 text-left"
                      >
                        <span className="flex size-11 items-center justify-center rounded-xl bg-yellow-pale">
                          <IconChefHat
                            size={22}
                            stroke={2}
                            className="text-yellow-ink"
                            aria-hidden="true"
                          />
                        </span>

                        <div className="flex w-full flex-col gap-1">
                          <h2 className="truncate text-h3 text-primary">{recipe.name}</h2>
                          <p className="text-body-s text-body">{portionSummary}</p>
                          <p className="text-caption text-body">
                            Protein {recipe.perPortion.proteinGrams}g · Carbs{" "}
                            {recipe.perPortion.carbsGrams}g · Fat {recipe.perPortion.fatGrams}g
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center justify-between gap-2 border-t border-track pt-3">
                        <Button
                          type="button"
                          variant="secondary"
                          size="s"
                          icon={IconToolsKitchen2}
                          onClick={() => {
                            setLoggedBanner(null);
                            setLoggingRecipe(recipe);
                          }}
                        >
                          {isCooked ? "Log portion" : "Log a serving"}
                        </Button>

                        <button
                          type="button"
                          onClick={() => openEdit(recipe)}
                          className="min-h-11 rounded-xl px-3 text-label text-purple-ink hover:bg-purple-pale"
                        >
                          Edit
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </PageContainer>
    </div>
  );
}