import { IconX } from "@tabler/icons-react";

/**
 * A short message at the bottom of the screen after a habit change, with Undo.
 * It stays until the next change or until closed, so there is no time limit to beat.
 * Screen readers hear the message because the box is a live status region.
 */
export default function UndoToast({ message, busy, onUndo, onClose }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex justify-center px-5">
      <div
        role="status"
        className="pointer-events-auto flex max-w-[560px] items-center gap-3 rounded-[16px] border-2 border-b-4 border-ink bg-ink py-2 pr-2 pl-5 text-white"
      >
        <p className="min-w-0 flex-1 text-label">{message}</p>
        <button
          type="button"
          onClick={onUndo}
          disabled={busy}
          className="min-h-11 rounded-xl px-3 text-label text-lime underline disabled:opacity-50"
        >
          Undo
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close message"
          className="flex size-11 items-center justify-center rounded-full hover:bg-white/10"
        >
          <IconX size={20} stroke={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
