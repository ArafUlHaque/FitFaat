import { useRef } from "react";
import { cn } from "@/utils/cn.js";

/**
 * Tab (Figma 62:239): switches views inside one page, such as All exercises and Favourites.
 * The parent keeps the selected value and shows the matching content in an element with
 * role="tabpanel" and id={panelId}. Arrow keys move between tabs, as screen-reader users expect.
 *
 *   <Tabs
 *     label="Exercise views"
 *     panelId="library-panel"
 *     tabs={[{ value: "all", label: "All exercises" }, { value: "favourites", label: "Favourites" }]}
 *     value={view}
 *     onChange={setView}
 *   />
 *   <div role="tabpanel" id="library-panel">...</div>
 */
export default function Tabs({ tabs, value, onChange, label, panelId, className }) {
  const buttons = useRef([]);

  function handleKeyDown(event, index) {
    const moves = { ArrowRight: 1, ArrowLeft: -1 };
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const target = event.key === "Home" ? 0 : tabs.length - 1;
      onChange(tabs[target].value);
      buttons.current[target]?.focus();
      return;
    }
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = (index + moves[event.key] + tabs.length) % tabs.length;
    onChange(tabs[next].value);
    buttons.current[next]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} className={cn("flex gap-6", className)}>
      {tabs.map((tab, index) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "flex flex-col items-stretch gap-2 px-0.5 pt-1 text-title",
              selected ? "text-primary" : "text-body",
            )}
          >
            {tab.label}
            <span className={cn("h-[3px] rounded-[2px]", selected && "bg-ink")} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
