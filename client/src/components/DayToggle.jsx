import { cn } from "@/utils/cn.js";

/**
 * Day Toggle (Figma 29:285): a 44px circle for one day of the week.
 * Pass the short label as children and the full day name as `dayName` for screen readers.
 *
 *   <DayToggle dayName="Monday" selected={days.includes("mon")} onClick={...}>M</DayToggle>
 */
export default function DayToggle({ dayName, selected = false, className, children, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={dayName}
      className={cn(
        "pressable chunky-sm flex size-11 shrink-0 items-center justify-center rounded-full text-label",
        // Unselected uses text-body rather than Figma's text-muted, which fails contrast.
        selected ? "border-ink bg-lime text-primary" : "border-field-border bg-canvas text-body",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
