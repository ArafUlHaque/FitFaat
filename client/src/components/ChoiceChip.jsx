import { IconCheck } from "@tabler/icons-react";
import { cn } from "@/utils/cn.js";

// Choice Chip (Figma 29:280): a rounded option for one or several short choices.
export default function ChoiceChip({ selected = false, className, children, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "pressable chunky-sm inline-flex items-center gap-1.5 rounded-full px-4 pt-2.5 pb-[11px] text-label text-primary whitespace-nowrap",
        selected ? "border-ink bg-lime" : "border-field-border bg-canvas",
        className,
      )}
      {...props}
    >
      {selected && <IconCheck size={16} stroke={2.5} aria-hidden="true" />}
      {children}
    </button>
  );
}
