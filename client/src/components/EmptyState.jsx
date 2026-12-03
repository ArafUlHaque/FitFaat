import { cn } from "@/utils/cn.js";

/**
 * The empty or error state of a data screen: an icon tile, a heading, a short
 * explanation and its buttons. Examples are Favourites empty (Figma 63:807),
 * No results (63:852) and API unavailable (63:943).
 *
 *   <EmptyState icon={IconHeart} title="Save your go-to exercises" actions={<Button>Browse</Button>}>
 *     Tap the heart on any exercise and it shows up here.
 *   </EmptyState>
 */
export default function EmptyState({ icon: Icon, title, actions, className, children }) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <span className="chunky-sm flex size-14 items-center justify-center rounded-2xl border-ink bg-canvas">
        <Icon size={28} stroke={2} aria-hidden="true" />
      </span>
      <h2 className="text-h3 text-primary">{title}</h2>
      {children && <p className="max-w-md text-body-s text-body">{children}</p>}
      {actions && <div className="mt-2 flex flex-wrap justify-center gap-3">{actions}</div>}
    </div>
  );
}
