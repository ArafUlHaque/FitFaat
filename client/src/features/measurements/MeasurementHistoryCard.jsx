import { useState } from "react";
import { IconPencil, IconPlus, IconRulerMeasure, IconTrash } from "@tabler/icons-react";
import Button from "@/components/Button.jsx";
import Pill from "@/components/Pill.jsx";
import { cn } from "@/utils/cn.js";
import { formatShortDate } from "./measurementValidation.js";

function formatCell(val, unit = "") {
  if (val === null || val === undefined) return "—";
  return unit ? `${val} ${unit}` : String(val);
}

export default function MeasurementHistoryCard({
  measurements,
  editingId,
  onEdit,
  onDelete,
  onFocusCreateForm,
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const ordered = [...measurements].reverse();

  async function handleConfirmDelete(id) {
    setDeletingId(id);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section
      aria-labelledby="history-heading"
      className="chunky flex flex-col gap-6 rounded-[20px] border-ink bg-canvas p-6 md:p-8"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-track pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="history-heading" className="text-h2 text-primary">
              Historical records
            </h2>
            <Pill colour="neutral">
              {measurements.length} {measurements.length === 1 ? "entry" : "entries"}
            </Pill>
          </div>
          <p className="text-body-s text-body">
            Complete log of your saved body metrics. Edit or delete any entry.
          </p>
        </div>
      </div>

      {ordered.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
          <div className="chunky-sm mb-4 flex size-16 items-center justify-center rounded-[20px] border-ink bg-pink-pale text-pink-ink">
            <IconRulerMeasure size={30} stroke={2} aria-hidden="true" />
          </div>
          <h3 className="text-h3 text-primary">No measurements recorded yet</h3>
          <p className="mt-2 mb-6 max-w-md text-body-m text-body">
            Log your body weight and optional measurements to start tracking your progress charts and goal milestones.
          </p>
          <Button variant="primary" icon={IconPlus} onClick={onFocusCreateForm}>
            Log your first measurement
          </Button>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-ink bg-cream text-caption text-body">
                  <th className="px-4 py-3 font-extrabold">Date</th>
                  <th className="px-4 py-3 font-extrabold">Weight (kg)</th>
                  <th className="px-4 py-3 font-extrabold">Waist (cm)</th>
                  <th className="px-4 py-3 font-extrabold">Chest (cm)</th>
                  <th className="px-4 py-3 font-extrabold">Hips (cm)</th>
                  <th className="px-4 py-3 font-extrabold">Arms (cm)</th>
                  <th className="px-4 py-3 font-extrabold">Body fat (%)</th>
                  <th className="px-4 py-3 font-extrabold">BMI</th>
                  <th className="px-4 py-3 font-extrabold">Notes</th>
                  <th className="px-4 py-3 text-right font-extrabold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-track text-body-s font-bold text-primary">
                {ordered.map((entry) => {
                  const isBeingEdited = editingId === entry.id;
                  const isConfirming = confirmDeleteId === entry.id;
                  const isDeleting = deletingId === entry.id;

                  return (
                    <tr
                      key={entry.id}
                      className={cn(
                        "transition-colors",
                        isBeingEdited ? "bg-pink-pale/50" : "hover:bg-cream",
                      )}
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">{formatShortDate(entry.date)}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap font-extrabold">
                        {formatCell(entry.weight, "kg")}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-body">{formatCell(entry.waist, "cm")}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-body">{formatCell(entry.chest, "cm")}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-body">{formatCell(entry.hips, "cm")}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-body">{formatCell(entry.arms, "cm")}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-body">{formatCell(entry.bodyFat, "%")}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-body">{formatCell(entry.bmi)}</td>
                      <td className="max-w-[180px] truncate px-4 py-3.5 text-body" title={entry.notes || ""}>
                        {entry.notes ? entry.notes : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleConfirmDelete(entry.id)}
                              className="min-h-[36px] rounded-xl border-2 border-ink bg-error px-3 py-1 text-caption font-extrabold text-white disabled:opacity-50"
                            >
                              {isDeleting ? "Deleting..." : "Confirm delete"}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[36px] rounded-xl border-2 border-field-border bg-canvas px-3 py-1 text-caption font-extrabold text-primary"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onEdit(entry)}
                              aria-label={`Edit measurement from ${formatShortDate(entry.date)}`}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border-2 border-field-border bg-canvas px-3 py-1 text-caption font-extrabold text-primary hover:border-ink"
                            >
                              <IconPencil size={15} stroke={2} aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              aria-label={`Delete measurement from ${formatShortDate(entry.date)}`}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border-2 border-field-border bg-canvas px-3 py-1 text-caption font-extrabold text-error hover:border-error hover:bg-error-bg"
                            >
                              <IconTrash size={15} stroke={2} aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <ul className="flex flex-col gap-3 md:hidden">
            {ordered.map((entry) => {
              const isBeingEdited = editingId === entry.id;
              const isConfirming = confirmDeleteId === entry.id;
              const isDeleting = deletingId === entry.id;

              return (
                <li
                  key={entry.id}
                  className={cn(
                    "rounded-[16px] border-2 p-4",
                    isBeingEdited ? "border-pink bg-pink-pale/40" : "border-field-border bg-cream",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-caption text-body">{formatShortDate(entry.date)}</p>
                      <p className="text-h3 text-primary">{formatCell(entry.weight, "kg")}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!isConfirming && (
                        <>
                          <button
                            type="button"
                            onClick={() => onEdit(entry)}
                            aria-label={`Edit measurement from ${formatShortDate(entry.date)}`}
                            className="flex size-11 items-center justify-center rounded-xl border-2 border-field-border bg-canvas text-primary"
                          >
                            <IconPencil size={18} stroke={2} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            aria-label={`Delete measurement from ${formatShortDate(entry.date)}`}
                            className="flex size-11 items-center justify-center rounded-xl border-2 border-field-border bg-canvas text-error"
                          >
                            <IconTrash size={18} stroke={2} aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 text-caption">
                    <div>
                      <dt className="text-body">Waist</dt>
                      <dd className="font-extrabold text-primary">{formatCell(entry.waist, "cm")}</dd>
                    </div>
                    <div>
                      <dt className="text-body">Chest</dt>
                      <dd className="font-extrabold text-primary">{formatCell(entry.chest, "cm")}</dd>
                    </div>
                    <div>
                      <dt className="text-body">Hips</dt>
                      <dd className="font-extrabold text-primary">{formatCell(entry.hips, "cm")}</dd>
                    </div>
                    <div>
                      <dt className="text-body">Arms</dt>
                      <dd className="font-extrabold text-primary">{formatCell(entry.arms, "cm")}</dd>
                    </div>
                    <div>
                      <dt className="text-body">Body fat</dt>
                      <dd className="font-extrabold text-primary">{formatCell(entry.bodyFat, "%")}</dd>
                    </div>
                    <div>
                      <dt className="text-body">BMI</dt>
                      <dd className="font-extrabold text-primary">{formatCell(entry.bmi)}</dd>
                    </div>
                  </dl>

                  {entry.notes && (
                    <p className="mt-2.5 border-t border-track pt-2 text-caption text-body">
                      {entry.notes}
                    </p>
                  )}

                  {isConfirming && (
                    <div className="mt-3 flex gap-2 border-t border-track pt-3">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleConfirmDelete(entry.id)}
                        className="min-h-[44px] flex-1 rounded-xl border-2 border-ink bg-error px-3 text-caption font-extrabold text-white disabled:opacity-50"
                      >
                        {isDeleting ? "Deleting..." : "Confirm delete"}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[44px] rounded-xl border-2 border-field-border bg-canvas px-4 text-caption font-extrabold text-primary"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
