import { IconChevronDown } from "@tabler/icons-react";
import { useId } from "react";
import { cn } from "@/utils/cn.js";

/**
 * A labelled dropdown in the Playful Input style (Muscle group and Equipment, Figma 63:490).
 * It is a native <select>, so the keyboard, screen readers and phone pickers all work.
 *
 *   <Select label="Equipment" options={[{ value: "", label: "Any" }, { value: "3", label: "Dumbbell" }]}
 *     value={equipment} onChange={(event) => setEquipment(event.target.value)} />
 */
export default function Select({ label, options, id, className, ...props }) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={selectId} className="text-label text-primary">
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          // The purple border is the focus indicator, as on Input.
          className="w-full appearance-none rounded-[14px] border-2 border-field-border bg-canvas py-[13px] pr-11 pl-4 text-body-m text-primary focus-visible:border-purple-ink focus-visible:outline-none disabled:opacity-60"
          {...props}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <IconChevronDown
          size={20}
          stroke={2}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-primary"
        />
      </div>
    </div>
  );
}
