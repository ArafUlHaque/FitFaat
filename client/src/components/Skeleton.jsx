import { cn } from "@/utils/cn.js";

/**
 * A grey placeholder shown while data loads. Give it the size of what it stands in for:
 *   <Skeleton className="h-[220px]" />
 * Not in Figma yet: the kit has no loading state, so this uses the quiet track colour.
 */
export default function Skeleton({ className }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-[20px] bg-track motion-reduce:animate-none", className)}
    />
  );
}
