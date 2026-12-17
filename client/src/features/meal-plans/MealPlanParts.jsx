import { IconX } from "@tabler/icons-react";
import { useEffect, useId, useRef } from "react";
import { cn } from "@/utils/cn.js";
import { formatNumber, NUTRIENT_LABELS, targetStatusText } from "./mealPlanFormat.js";

/**
 * A modal dialog in the playful style (the same frame as the Recipes and Habits dialogs).
 * A native <dialog> keeps keyboard focus inside and closes on Escape. `footer` holds the buttons.
 */
export function MealDialog({ open, onClose, title, subtitle, footer, children }) {
  const dialog = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby={titleId}
      className="m-auto w-[min(560px,calc(100vw-32px))] rounded-[20px] border-2 border-b-4 border-ink bg-cream p-0 text-primary backdrop:bg-ink/40"
    >
      {open && (
        <div className="flex max-h-[88dvh] flex-col gap-5 overflow-y-auto p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={titleId} className="text-h3">
                {title}
              </h2>
              {subtitle && <p className="text-body-s text-body">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-track"
            >
              <IconX size={22} stroke={2} aria-hidden="true" />
            </button>
          </div>
          {children}
          {footer && <div className="flex flex-wrap justify-end gap-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

// "435 kcal · P 39.8 g · C 59.3 g · F 2.3 g"
export function NutritionLine({ nutrition, className }) {
  return (
    <p className={cn("text-body-s text-body", className)}>
      <span className="text-label text-primary">{formatNumber(nutrition.calories)} kcal</span>
      {" · "}P {nutrition.proteinGrams} g · C {nutrition.carbsGrams} g · F {nutrition.fatGrams} g
    </p>
  );
}

const STATUS_STYLES = {
  under: { bar: "bg-yellow", text: "text-body" },
  on: { bar: "bg-success", text: "text-lime-ink" },
  over: { bar: "bg-error", text: "text-error" },
};

/**
 * Planned amount against the daily target: a bar plus words ("320 kcal under"),
 * so the status never depends on colour alone.
 */
export function TargetMeter({ nutrientKey, comparison, compact = false }) {
  const { label, unit } = NUTRIENT_LABELS[nutrientKey];
  const style = STATUS_STYLES[comparison.status];
  const width = Math.min(100, comparison.percent ?? 0);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className={cn("text-body", compact ? "text-caption" : "text-body-s")}>
          {label}{" "}
          <span className="text-primary">
            {formatNumber(comparison.planned)} / {formatNumber(comparison.target)} {unit}
          </span>
        </span>
        <span className={cn("text-caption whitespace-nowrap", style.text)}>{targetStatusText(comparison, nutrientKey)}</span>
      </div>
      <div
        role="meter"
        aria-label={`${label} planned against target`}
        aria-valuemin={0}
        aria-valuemax={comparison.target}
        aria-valuenow={comparison.planned}
        aria-valuetext={`${formatNumber(comparison.planned)} of ${formatNumber(comparison.target)} ${unit}, ${targetStatusText(comparison, nutrientKey)}`}
        className={cn("w-full overflow-hidden rounded-full border border-ink bg-track", compact ? "h-2" : "h-2.5")}
      >
        <span className={cn("block h-full", style.bar)} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
