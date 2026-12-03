import { IconSearch } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import Input from "@/components/Input.jsx";
import Select from "@/components/Select.jsx";

const byLabel = (a, b) => a.label.localeCompare(b.label);

// [{ id, name }] from the server → Select options, sorted, with "Any" first.
function toOptions(items = []) {
  const options = items.map((item) => ({ value: String(item.id), label: item.name })).sort(byLabel);
  return [{ value: "", label: "Any" }, ...options];
}

/**
 * Search, Muscle group and Equipment (Figma 63:490 → Filters).
 * `filters` is the server's { muscles, equipment } list, or null while it loads or if it failed.
 * `onChange` receives the changed values, e.g. { muscle: "4" }.
 */
export default function ExerciseFilters({ query, filters, onChange }) {
  const [text, setText] = useState(query.search);

  // Show the URL's search when it changes from outside (Clear, or the back button).
  useEffect(() => setText(query.search), [query.search]);

  // Search 300 ms after the last key press, not on every letter.
  // `replace` keeps each typed word out of the browser history.
  useEffect(() => {
    const search = text.trim();
    if (search === query.search) return;
    const timer = setTimeout(() => onChange({ search }, { replace: true }), 300);
    return () => clearTimeout(timer);
  }, [text, query.search]);

  return (
    <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr] md:gap-6">
      <Input
        label="Search"
        type="search"
        placeholder="Exercise name, e.g. squat"
        maxLength={50}
        value={text}
        onChange={(event) => setText(event.target.value)}
        trailing={<IconSearch size={22} stroke={2} className="shrink-0 text-body" aria-hidden="true" />}
      />
      <Select
        label="Muscle group"
        options={toOptions(filters?.muscles)}
        value={query.muscle}
        onChange={(event) => onChange({ muscle: event.target.value })}
        disabled={!filters}
      />
      <Select
        label="Equipment"
        options={toOptions(filters?.equipment)}
        value={query.equipment}
        onChange={(event) => onChange({ equipment: event.target.value })}
        disabled={!filters}
      />
    </div>
  );
}
