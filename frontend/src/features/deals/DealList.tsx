import { Link } from "react-router";
import { formatDate, money } from "../../lib/format";
import { AlertBadge, StageBadge } from "../../ui/Badge";
import layout from "../../ui/RecordLayout.module.css";
import { isLate, type StageKey } from "./stages";

type DealItem = {
  id: number;
  name: string;
  stage: StageKey;
  value: number;
  close_date: string | null;
  organization_name?: string | null;
};

/** Deals listed in a record page's panel: name, value, stage, close date and the Late badge. */
export function DealList({ deals, empty }: { deals: DealItem[]; empty: string }) {
  if (!deals.length) return <p className={layout.empty}>{empty}</p>;
  return (
    <ul className={layout.list}>
      {deals.map((d) => (
        <li key={d.id} className={layout.item}>
          <div className={layout.itemMain}>
            <Link to={`/deals/${d.id}`}>{d.name}</Link>
            <div className={layout.itemSub}>
              {[d.organization_name, d.close_date ? `Closes ${formatDate(d.close_date)}` : "No close date"]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
          <div className={layout.itemSide}>
            <span className={layout.money}>{money(d.value)}</span>
            <span className={layout.badgeRow}>
              <StageBadge stage={d.stage} />
              {isLate(d) ? <AlertBadge /> : null}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
