import { get_translator } from "@/lib/idioma/idioma";
import { update_executor_medical_evaluation, remove_executor_from_permit } from "@/lib/permisos/participantes_ejecutantes_acciones";

interface ExecutorRowActionsProps {
  permitId: string;
  position: number;
  evaluation?: string;
  canRemove: boolean;
  canEvaluate: boolean;
}

/** Opciones de evaluación médica; su texto se traduce en `executors.evaluation`. */
const choices = ["fit", "unfit", "absent"] as const;

export async function ExecutorRowActions({ permitId, position, evaluation, canRemove, canEvaluate }: ExecutorRowActionsProps) {
  if (!canRemove && !canEvaluate) return null;
  const t = await get_translator();
  return (
    <div className="flex flex-wrap gap-2">
      {canEvaluate && choices.map((choice) => (
        <form key={choice} action={update_executor_medical_evaluation}>
          <input type="hidden" name="permitId" value={permitId} />
          <input type="hidden" name="position" value={position} />
          <input type="hidden" name="evaluation" value={choice} />
          <button type="submit" aria-pressed={evaluation === choice} className={`min-h-9 rounded-lg border px-3 py-1 text-xs font-bold ${evaluation === choice ? "border-brand-navy bg-brand-navy text-white" : "border-neutral-light hover:bg-neutral-light/40"}`}>
            {t(`executors.evaluation.${choice}`)}
          </button>
        </form>
      ))}
      {canRemove && <form action={remove_executor_from_permit}>
        <input type="hidden" name="permitId" value={permitId} />
        <input type="hidden" name="position" value={position} />
        <button type="submit" className="min-h-9 rounded-lg border border-red-300 px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-50">
          {t("executors.remove")}
        </button>
      </form>}
    </div>
  );
}
