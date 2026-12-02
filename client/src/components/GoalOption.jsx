import { cn } from "@/utils/cn.js";

/**
 * Goal Option (Figma 29:273): a large card for single-choice questions.
 * The parent keeps the chosen value; `selected` marks this one.
 *
 *   <div role="group" aria-label="Your goal">
 *     <GoalOption icon={IconBarbell} selected={goal === "muscle"} onClick={() => setGoal("muscle")}>
 *       Build muscle
 *     </GoalOption>
 *   </div>
 */
export default function GoalOption({ icon: Icon, selected = false, className, children, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "pressable chunky flex flex-col items-center gap-2.5 rounded-[18px] px-3 pt-5 pb-[22px] text-center text-title text-primary",
        selected ? "border-purple-ink bg-purple-pale" : "border-ink bg-canvas",
        className,
      )}
      {...props}
    >
      {Icon && (
        <Icon
          size={32}
          stroke={2}
          className={selected ? "text-purple-ink" : "text-primary"}
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}
