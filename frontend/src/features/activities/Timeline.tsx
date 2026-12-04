import { ArrowRight, Check, Clock, Mail, Pencil, Phone, StickyNote, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Link } from "react-router";
import { activityDelete } from "../../lib/deleteMessages";
import { formatDate, formatDateTime } from "../../lib/format";
import { IconButton } from "../../ui/Button";
import { Checkbox } from "../../ui/Checkbox";
import { EmptyState } from "../../ui/EmptyState";
import { useToast } from "../../ui/Toasts";
import { useDeleteDialog } from "../../ui/useDeleteDialog";
import { errorMessage } from "../../lib/api";
import { stage } from "../deals/stages";
import { ActivityForm } from "./ActivityForm";
import { useDeleteActivity, useUpdateActivity, type Activity, type ActivityType, type TimelineEntry } from "./api";
import { followUpBucket } from "./followUps";
import styles from "./Timeline.module.css";
import { personName } from "../users/people";

const TYPE_ICONS: Record<ActivityType, typeof Phone> = { note: StickyNote, call: Phone, email: Mail };
const TYPE_NAMES: Record<ActivityType, string> = { note: "Note", call: "Call", email: "Email" };

/** A record's history, newest first (ACT-2). On a contact's timeline, deal entries name their deal. */
export function Timeline({ entries, emptyMessage }: { entries: TimelineEntry[]; emptyMessage: string }) {
  const [editing, setEditing] = useState<number | null>(null);
  const remove = useDeleteActivity();
  const toast = useToast();
  const remover = useDeleteDialog<Activity>({
    message: (a) => activityDelete(a),
    remove: (a) => remove.mutateAsync(a.id),
    onDeleted: () => toast({ message: "Activity deleted" }),
  });

  if (!entries.length) return <EmptyState message={emptyMessage} />;

  return (
    <>
      <ol className={styles.timeline}>
        {entries.map((entry) => (
          <li key={entry.key} className={styles.entry}>
            {entry.kind === "activity" ? (
              editing === entry.id ? (
                <div className={styles.editing}>
                  <ActivityForm activity={entry} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />
                </div>
              ) : (
                <ActivityEntry entry={entry} onEdit={() => setEditing(entry.id)} onDelete={() => remover.ask(entry)} />
              )
            ) : entry.kind === "stage_change" ? (
              <>
                <span className={[styles.icon, styles.stageIcon].join(" ")} aria-hidden="true">
                  <ArrowRight />
                </span>
                <div className={styles.body}>
                  <div className={styles.when}>{formatDateTime(entry.at)}</div>
                  <p>
                    Moved from {stage(entry.from_stage).name} to {stage(entry.to_stage).name}
                  </p>
                  {entry.deal ? <DealLabel deal={entry.deal} /> : null}
                </div>
              </>
            ) : (
              <>
                <span className={[styles.icon, styles.customerIcon].join(" ")} aria-hidden="true">
                  <Check />
                </span>
                <div className={styles.body}>
                  <div className={styles.when}>{formatDateTime(entry.at)}</div>
                  <p>Became a customer</p>
                  <p className={styles.deal}>
                    Won{" "}
                    {entry.deal_id ? (
                      <Link to={`/deals/${entry.deal_id}`}>{entry.deal_name}</Link>
                    ) : (
                      <span>{entry.deal_name}</span>
                    )}
                  </p>
                </div>
              </>
            )}
          </li>
        ))}
      </ol>
      {remover.dialog}
    </>
  );
}

function DealLabel({ deal }: { deal: { id: number; name: string } }) {
  return (
    <p className={styles.deal}>
      Deal: <Link to={`/deals/${deal.id}`}>{deal.name}</Link>
    </p>
  );
}

function ActivityEntry({
  entry,
  onEdit,
  onDelete,
}: {
  entry: Extract<TimelineEntry, { kind: "activity" }>;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const Icon = TYPE_ICONS[entry.type];
  const name = `${entry.type} from ${formatDate(new Date(entry.occurred_at))}`;
  return (
    <>
      <span className={styles.icon} aria-hidden="true">
        <Icon />
      </span>
      <div className={styles.body}>
        <div className={styles.when}>
          {TYPE_NAMES[entry.type]} · {formatDateTime(entry.occurred_at)} · {personName(entry.created_by)}
        </div>
        <p className={styles.description}>{entry.description}</p>
        {entry.deal ? <DealLabel deal={entry.deal} /> : null}
        {entry.follow_up_date ? <FollowUpChip activity={entry} /> : null}
      </div>
      <div className={styles.entryActions}>
        <IconButton size="sm" label={`Edit ${name}`} icon={<Pencil aria-hidden="true" />} onClick={onEdit} />
        <IconButton
          size="sm"
          tone="danger"
          label={`Delete ${name}`}
          icon={<Trash2 aria-hidden="true" />}
          onClick={onDelete}
        />
      </div>
    </>
  );
}

/** "Follow up 18 Nov 2026" with a Done checkbox, in the alert style when overdue. */
function FollowUpChip({ activity }: { activity: Activity }) {
  const update = useUpdateActivity();
  const toast = useToast();
  const overdue = !activity.done && followUpBucket(activity.follow_up_date!) === "overdue";
  const checkboxId = useId();
  return (
    <div className={[styles.chip, overdue ? styles.overdue : "", activity.done ? styles.done : ""].join(" ")}>
      {overdue ? <Clock aria-hidden="true" /> : null}
      <span>
        Follow up {formatDate(activity.follow_up_date!)}
        {overdue ? <span className="sr-only">, overdue</span> : null}
      </span>
      <label className={styles.doneLabel} htmlFor={checkboxId}>
        <Checkbox
          id={checkboxId}
          checked={activity.done}
          tone={overdue ? "onAlert" : "default"}
          label={`Done: ${activity.description}`}
          disabled={update.isPending}
          onChange={(done) =>
            update.mutate(
              { id: activity.id, done },
              { onError: (error) => toast({ message: errorMessage(error), tone: "error" }) },
            )
          }
        />
        <span aria-hidden="true">Done</span>
      </label>
    </div>
  );
}
