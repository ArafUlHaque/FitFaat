import { IconHeart } from "@tabler/icons-react";
import { cn } from "@/utils/cn.js";

/**
 * Heart Toggle (Figma 62:232): the 44px favourite button, lime when saved.
 * `aria-pressed` tells screen readers whether it is saved, so the label stays the same:
 *
 *   <HeartToggle saved={saved} label="Save Bench press to favourites" onClick={toggle} />
 */
export default function HeartToggle({ saved, label, className, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={label}
      className={cn(
        "pressable chunky-sm flex size-11 items-center justify-center rounded-full border-ink text-primary",
        "disabled:cursor-not-allowed disabled:opacity-60",
        saved ? "bg-lime" : "bg-canvas",
        className,
      )}
      {...props}
    >
      <IconHeart size={20} stroke={2} aria-hidden="true" />
    </button>
  );
}
