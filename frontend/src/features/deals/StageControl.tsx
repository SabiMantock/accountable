import { useToast } from "../../ui/Toasts";
import { errorMessage } from "../../lib/api";
import { useUpdateDeal, type Deal } from "./api";
import { STAGES, type StageKey } from "./stages";
import styles from "./StageControl.module.css";

/** All six stages; choosing one changes the stage under the STAGE-2 rules (DEAL-2). */
export function StageControl({ deal }: { deal: Deal }) {
  const update = useUpdateDeal(deal.id);
  const toast = useToast();

  function choose(stage: StageKey) {
    if (stage === deal.stage || update.isPending) return;
    update.mutate(
      { stage },
      {
        onSuccess: (saved) => toast({ message: `${saved.name} moved to ${STAGES.find((s) => s.key === stage)!.name}` }),
        onError: (error) => toast({ message: errorMessage(error), tone: "error" }),
      },
    );
  }

  return (
    <div className={styles.control} role="group" aria-label="Stage">
      {STAGES.map((s) => (
        <button
          key={s.key}
          type="button"
          className={styles.stage}
          aria-pressed={deal.stage === s.key}
          onClick={() => choose(s.key)}
          style={{ ["--c" as string]: s.color, ["--t" as string]: s.tint }}
        >
          <span className={[styles.dot, s.key === "lost" ? styles.ring : ""].join(" ")} aria-hidden="true" />
          {s.name}
        </button>
      ))}
    </div>
  );
}
