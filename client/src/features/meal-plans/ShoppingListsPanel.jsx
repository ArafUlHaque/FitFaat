import { IconChevronRight, IconRefresh, IconShoppingCart } from "@tabler/icons-react";
import { Link } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import EmptyState from "@/components/EmptyState.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { useApiData } from "@/hooks/useApiData.js";
import { checkedSummary, rangeLabel } from "./mealPlanFormat.js";
import { getShoppingLists } from "./mealPlanService.js";

// The Shopping lists tab: every saved list, newest first.
export default function ShoppingListsPanel({ onMakeList }) {
  const { data: lists, error, isLoading, reload } = useApiData((signal) => getShoppingLists({ signal }), []);

  if (isLoading && !lists) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    );
  }

  if (error) {
    return (
      <AlertBanner
        action={
          <Button variant="secondary" size="s" icon={IconRefresh} onClick={reload}>
            Try again
          </Button>
        }
      >
        {error.message}
      </AlertBanner>
    );
  }

  if (lists.length === 0) {
    return (
      <div className="chunky rounded-[20px] border-ink bg-canvas">
        <EmptyState
          icon={IconShoppingCart}
          title="No shopping lists yet"
          actions={
            <Button size="s" icon={IconShoppingCart} onClick={onMakeList}>
              Make a list from your plan
            </Button>
          }
        >
          Pick the planned meals you're shopping for, and we'll add up their ingredients.
        </EmptyState>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {lists.map((list) => (
        <li key={list.id}>
          <Link
            to={`/meal-plans/shopping-lists/${list.id}`}
            className="chunky flex items-center gap-4 rounded-[20px] border-ink bg-canvas p-4 hover:bg-yellow-pale"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-yellow-pale">
              <IconShoppingCart size={22} stroke={2} className="text-yellow-ink" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-title text-primary">{list.name}</span>
              <span className="text-body-s text-body">
                {list.fromDate && `${rangeLabel(list.fromDate, list.toDate)} · `}
                {list.itemCount === 0 ? "No items" : checkedSummary(list.items)}
              </span>
            </span>
            <IconChevronRight size={20} stroke={2} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
