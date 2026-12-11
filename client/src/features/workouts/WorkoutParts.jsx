import { IconCheck, IconChevronDown } from "@tabler/icons-react";
import Pill from "@/components/Pill.jsx";
import { cn } from "@/utils/cn.js";
import { EFFORTS } from "./workoutFormat.js";

// Small pieces shared by the Workouts pages (Figma "Workout sessions kit" 226:207).

// A field inside a set row: 44px tall, red when it has an error (Set Row → Error, Figma 227:2231).
const FIELD =
  "h-11 w-full rounded-[12px] border-2 bg-canvas px-3 text-label text-primary focus-visible:border-purple-ink focus-visible:outline-none disabled:opacity-60";
const fieldColours = (error) => (error ? "border-error bg-error-bg text-error" : "border-field-border");

// Weight or reps. `inputMode="decimal"` brings up the number pad on phones;
// it's a text box rather than type="number" so "-5" stays visible to explain the error.
export function SetNumberInput({ label, error, className, ...props }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      aria-invalid={error ? true : undefined}
      className={cn(FIELD, fieldColours(error), className)}
      {...props}
    />
  );
}

// Easy / Good / Hard. A native <select>, so the keyboard and phone pickers work.
export function EffortSelect({ label, value, error, className, ...props }) {
  return (
    <div className={cn("relative", className)}>
      <select
        aria-label={label}
        aria-invalid={error ? true : undefined}
        value={value ?? ""}
        className={cn(FIELD, fieldColours(error), "appearance-none pr-9", !value && "text-body")}
        {...props}
      >
        <option value="">Effort</option>
        {EFFORTS.map((effort) => (
          <option key={effort.value} value={effort.value}>
            {effort.label}
          </option>
        ))}
      </select>
      <IconChevronDown
        size={18}
        stroke={2}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body"
      />
    </div>
  );
}

// The Done tick box: 32px to look at, with a 44px target to press.
export function DoneCheckbox({ checked, label, className, ...props }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className={cn("flex size-11 items-center justify-center disabled:cursor-not-allowed disabled:opacity-50", className)}
      {...props}
    >
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-[10px] border-2 border-ink",
          checked ? "bg-lime" : "bg-canvas",
        )}
      >
        {checked && <IconCheck size={20} stroke={2.5} aria-hidden="true" />}
      </span>
    </button>
  );
}

export const effortLabel = (value) => EFFORTS.find((effort) => effort.value === value)?.label ?? "–";

// The lime muscle chips beside an exercise name ("Chest", "Triceps").
export function MusclePills({ muscles }) {
  if (!muscles?.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Muscles">
      {muscles.map((muscle) => (
        <li key={muscle}>
          <Pill colour="lime">{muscle}</Pill>
        </li>
      ))}
    </ul>
  );
}

// A number box such as "This week · 2 workouts" or "Volume · 6,090 kg".
export function StatCard({ label, value, className }) {
  return (
    <div className={cn("flex flex-col gap-1 rounded-[16px] border-2 border-track bg-canvas px-[18px] py-4", className)}>
      <p className="text-caption text-body">{label}</p>
      <p className="text-h3 text-primary">{value}</p>
    </div>
  );
}

// The white chunky card the tables sit in.
export function Card({ as: Element = "section", className, children, ...props }) {
  return (
    <Element className={cn("chunky rounded-[20px] border-ink bg-canvas", className)} {...props}>
      {children}
    </Element>
  );
}
