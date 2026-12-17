import { useState } from "react";
import { IconPlus, IconRefresh, IconShoppingCart, IconTrash, IconX } from "@tabler/icons-react";
import { useNavigate, useParams } from "react-router";
import { FEATURE_GROUPS, groupNavPills, pathOf } from "@/app/navigation.js";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import EmptyState from "@/components/EmptyState.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import Input from "@/components/Input.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { useAuth } from "@/features/auth/useAuth.js";
import { useApiData } from "@/hooks/useApiData.js";
import { cn } from "@/utils/cn.js";
import { checkedSummary, forMealsText, formatGrams, rangeLabel, validateShoppingDraft } from "./mealPlanFormat.js";
import { deleteShoppingList, getShoppingList, saveShoppingList } from "./mealPlanService.js";

const NUTRITION_GROUP = FEATURE_GROUPS.find((g) => g.key === "nutrition");
const LISTS_PATH = `${pathOf("mealPlans")}?tab=shopping`;

let nextKey = 1;
const toDraft = (list) => ({
  name: list.name,
  items: list.items.map((item) => ({
    key: item.id,
    id: item.id,
    name: item.name,
    grams: item.grams === null ? "" : String(item.grams),
    checked: item.checked,
    forMeals: item.forMeals ?? [],
  })),
});

// The list's editor, made fresh for each list loaded so its draft starts from the saved list.
function ShoppingListEditor({ list }) {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(list);
  const [draft, setDraft] = useState(() => toDraft(list));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [newItem, setNewItem] = useState({ name: "", grams: "" });
  const [newItemError, setNewItemError] = useState(null);

  function edit(changes) {
    setDraft((d) => ({ ...d, ...changes }));
    setDirty(true);
  }

  function editItem(key, changes) {
    edit({ items: draft.items.map((item) => (item.key === key ? { ...item, ...changes } : item)) });
  }

  async function persist(next) {
    const { errors: found, payload } = validateShoppingDraft(next);
    setErrors(found);
    setSaveError(null);
    if (Object.keys(found).length) {
      setSaveError("Fix the highlighted items, then save.");
      return;
    }
    setSaving(true);
    try {
      const result = await saveShoppingList(saved.id, payload);
      setSaved(result);
      setDraft(toDraft(result));
      setDirty(false);
    } catch (err) {
      if (err.details && typeof err.details === "object") setErrors(err.details);
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Ticking an item saves straight away, so the list is up to date while shopping.
  function toggle(key) {
    const next = { ...draft, items: draft.items.map((i) => (i.key === key ? { ...i, checked: !i.checked } : i)) };
    setDraft(next);
    persist(next);
  }

  function addItem(event) {
    event.preventDefault();
    const name = newItem.name.trim();
    const grams = newItem.grams.trim();
    if (!name) {
      setNewItemError("Enter what to buy");
      return;
    }
    if (grams !== "" && !(Number(grams) >= 0.1)) {
      setNewItemError("Enter at least 0.1 g, or leave the amount empty");
      return;
    }
    edit({ items: [...draft.items, { key: `new-${nextKey++}`, id: null, name, grams, checked: false, forMeals: [] }] });
    setNewItem({ name: "", grams: "" });
    setNewItemError(null);
  }

  async function handleDelete() {
    if (!window.confirm(`Delete “${saved.name}”? This can't be undone. Your meal plan stays as it is.`)) return;
    try {
      await deleteShoppingList(saved.id);
      navigate(LISTS_PATH);
    } catch (err) {
      setSaveError(err.message);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-1 basis-72 flex-col gap-2">
          <Input
            label="List name"
            maxLength={80}
            value={draft.name}
            error={errors.name}
            onChange={(e) => edit({ name: e.target.value })}
          />
          <p className="text-body-s text-body">
            {saved.fromDate && `For meals planned ${rangeLabel(saved.fromDate, saved.toDate)} · `}
            {checkedSummary(draft.items)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {dirty && <span className="text-caption text-body">Unsaved changes</span>}
          <Button onClick={() => persist(draft)} disabled={!dirty || saving}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>

      {saveError && <AlertBanner>{saveError}</AlertBanner>}

      <section aria-label="Items" className="chunky rounded-[20px] border-ink bg-canvas p-5">
        {draft.items.length === 0 ? (
          <EmptyState icon={IconShoppingCart} title="This list is empty">
            Add the things you need below.
          </EmptyState>
        ) : (
          <ul className="flex flex-col divide-y-2 divide-track">
            {draft.items.map((item, index) => (
              <li key={item.key} className="flex items-start gap-2 py-3 sm:gap-3">
                <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() => toggle(item.key)}
                    disabled={saving}
                    aria-label={`Bought ${item.name || "item"}`}
                    className="size-6 accent-[var(--ink-900)]"
                  />
                </label>
                <div className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-2">
                  <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
                    <Input
                      label={`Item ${index + 1}`}
                      className={cn("[&_label]:sr-only", item.checked && "[&_input]:line-through [&_input]:text-body")}
                      maxLength={100}
                      value={item.name}
                      error={errors[`items[${index}].name`]}
                      onChange={(e) => editItem(item.key, { name: e.target.value })}
                    />
                    {forMealsText(item) && (
                      <p className="text-caption text-body">{forMealsText(item)}</p>
                    )}
                  </div>
                  <Input
                    label={`Amount of item ${index + 1} (g)`}
                    className="w-36 [&_label]:sr-only"
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    placeholder="Amount"
                    value={item.grams}
                    error={errors[`items[${index}].grams`]}
                    helper={Number(item.grams) >= 1000 ? formatGrams(Number(item.grams)) : undefined}
                    onChange={(e) => editItem(item.key, { grams: e.target.value })}
                    trailing={<span className="text-body-s text-body">g</span>}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => edit({ items: draft.items.filter((i) => i.key !== item.key) })}
                  aria-label={`Remove ${item.name || "item"}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl text-error hover:bg-error-bg"
                >
                  <IconX size={20} stroke={2} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form noValidate onSubmit={addItem} className="mt-4 flex flex-wrap items-end gap-3 border-t-2 border-ink pt-4">
          <Input
            label="Add an item"
            className="min-w-0 flex-1 basis-56"
            placeholder="e.g. Milk"
            maxLength={100}
            value={newItem.name}
            error={newItemError}
            onChange={(e) => {
              setNewItem((n) => ({ ...n, name: e.target.value }));
              setNewItemError(null);
            }}
          />
          <Input
            label="Amount (g, optional)"
            className="w-44"
            type="number"
            inputMode="decimal"
            min="0.1"
            value={newItem.grams}
            onChange={(e) => {
              setNewItem((n) => ({ ...n, grams: e.target.value }));
              setNewItemError(null);
            }}
          />
          <Button type="submit" variant="secondary" icon={IconPlus} className={newItemError ? "mb-6" : undefined}>
            Add
          </Button>
        </form>
      </section>

      <div className="flex flex-wrap justify-between gap-3">
        <Button to={LISTS_PATH} variant="secondary" size="s">
          All shopping lists
        </Button>
        <button
          type="button"
          onClick={handleDelete}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-label text-error hover:bg-error-bg"
        >
          <IconTrash size={18} stroke={2} aria-hidden="true" />
          Delete list
        </button>
      </div>
    </div>
  );
}

/** One saved shopping list (/meal-plans/shopping-lists/:id): tick, edit, add and remove items. */
export default function ShoppingListPage() {
  const { id } = useParams();
  const { user, signOut } = useAuth();
  const { data: list, error, isLoading, reload } = useApiData((signal) => getShoppingList(id, { signal }), [id]);

  return (
    <div className="min-h-dvh">
      <title>{`${list?.name ?? "Shopping list"} · FitFaat`}</title>
      <FeatureHeader
        group="Nutrition"
        page="Meal plans"
        pages={groupNavPills(NUTRITION_GROUP)}
        back={{ to: LISTS_PATH, label: "Shopping lists" }}
        user={user}
        onSignOut={signOut}
      />
      <PageContainer as="main" className="flex flex-col gap-6 pt-8 pb-20">
        <h1 className="text-h1 text-primary">Shopping list</h1>
        {error ? (
          <AlertBanner
            action={
              error.status === 404 ? (
                <Button to={LISTS_PATH} variant="secondary" size="s">
                  All shopping lists
                </Button>
              ) : (
                <Button variant="secondary" size="s" icon={IconRefresh} onClick={reload}>
                  Try again
                </Button>
              )
            }
          >
            {error.message}
          </AlertBanner>
        ) : isLoading || !list ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-20" />
            <Skeleton className="h-64" />
          </div>
        ) : (
          <ShoppingListEditor key={list.id} list={list} />
        )}
      </PageContainer>
    </div>
  );
}
