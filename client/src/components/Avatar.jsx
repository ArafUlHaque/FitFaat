import { cn } from "@/utils/cn.js";

// Takes the first letter of the first and last word: "Araf Ul Haque" → "AH".
export function initialsOf(name = "") {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}

// Avatar (Figma 55:197): the profile button, showing initials. No photos.
// Other props (onClick, aria-*, and `ref`, used by AccountMenu) pass through to the <button>.
export default function Avatar({ name, className, ...props }) {
  return (
    <button
      type="button"
      aria-label={name ? `Account menu for ${name}` : "Account menu"}
      className={cn(
        "chunky-sm flex size-11 shrink-0 items-center justify-center rounded-full border-ink bg-purple-pale text-label text-purple-ink",
        className,
      )}
      {...props}
    >
      <span aria-hidden="true">{initialsOf(name)}</span>
    </button>
  );
}
