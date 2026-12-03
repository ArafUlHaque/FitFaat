import { IconArrowLeft } from "@tabler/icons-react";
import { cn } from "@/utils/cn.js";

const DONE = {
  lime: "bg-lime", // Step Header (Figma 29:313), sign-up
  purple: "bg-purple", // Quiz Progress (Figma 83:242), programme quiz
};

/**
 * Back arrow, one segment per step, and "X of Y".
 * Leave out `onBack` on the first step to hide the back arrow.
 */
export default function StepProgress({ step, total, onBack, tone = "lime", className }) {
  return (
    <div className={cn("flex h-6 items-center gap-3", className)}>
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          aria-label="Previous step"
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-primary"
        >
          <IconArrowLeft size={24} stroke={2} aria-hidden="true" />
        </button>
      ) : (
        <span className="size-6 shrink-0" aria-hidden="true" />
      )}
      <div
        className="flex flex-1 gap-1.5"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={step}
        aria-label={`Step ${step} of ${total}`}
      >
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={cn(
              "h-2.5 flex-1 rounded-full",
              index < step ? cn(DONE[tone], "border-[1.5px] border-ink") : "bg-track",
            )}
          />
        ))}
      </div>
      <span className="shrink-0 text-caption text-body" aria-hidden="true">
        {step} of {total}
      </span>
    </div>
  );
}
