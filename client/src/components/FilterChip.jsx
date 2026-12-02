import { IconX } from "@tabler/icons-react";

// Filter Chip (Figma 62:240): an active filter. Clicking it removes the filter.
export default function FilterChip({ onRemove, children }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove filter: ${children}`}
      className="pressable chunky-sm inline-flex items-center gap-1.5 rounded-full border-ink bg-lime pt-[7px] pb-2 pl-3.5 pr-3 text-button-s text-primary whitespace-nowrap"
    >
      {children}
      <IconX size={16} stroke={2.5} aria-hidden="true" />
    </button>
  );
}
