import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { dealDelete } from "../../lib/deleteMessages";
import { formatDate, money, percent } from "../../lib/format";
import { usePageTitle } from "../../lib/usePageTitle";
import { useRecordId } from "../../lib/useRecordId";
import { AlertBadge, StageBadge, StatusBadge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { NotFound } from "../../ui/NotFound";
import { Panel } from "../../ui/Panel";
import { PanelHeading } from "../../ui/PanelHeading";
import { QueryState } from "../../ui/QueryState";
import { NotSet, RecordHeader } from "../../ui/RecordHeader";
import { RecordLink } from "../../ui/RecordLink";
import layout from "../../ui/RecordLayout.module.css";
import { useRecordDelete } from "../../ui/useRecordDelete";
import { useSavedToast } from "../../ui/useSavedToast";
import { ActivityForm } from "../activities/ActivityForm";
import type { TimelineEntry } from "../activities/api";
import { Timeline } from "../activities/Timeline";
import { dealDeleteImpact, useDeal, useDealTimeline, useDeleteDeal, type Deal } from "./api";
import { DealFormDialog } from "./DealForm";
import { StageControl } from "./StageControl";
import { expectedRevenue, isLate } from "./stages";
import { addedBy } from "../users/people";

export function DealPage() {
  const id = useRecordId();
  const deal = useDeal(id);
  const timeline = useDealTimeline(id);
  usePageTitle(deal.data?.name);
  if (Number.isNaN(id)) return <NotFound kind="deal" />;
  return (
    <QueryState queries={[deal, timeline]} kind="deal">
      {() => <DealView deal={deal.data!} timeline={timeline.data!} />}
    </QueryState>
  );
}

function DealView({ deal, timeline }: { deal: Deal; timeline: TimelineEntry[] }) {
  const [editing, setEditing] = useState(false);
  const saved = useSavedToast();
  const deleteDeal = useDeleteDeal(deal.id);
  const remover = useRecordDelete({
    name: deal.name,
    tablePath: "/deals",
    message: async () => dealDelete(deal.name, await dealDeleteImpact(deal.id)),
    remove: () => deleteDeal.mutateAsync(deal.id),
  });
  const late = isLate(deal);

  return (
    <div className={layout.page}>
      <RecordHeader
        name={deal.name}
        badges={
          <>
            <StageBadge stage={deal.stage} />
            {late ? <AlertBadge /> : null}
          </>
        }
        facts={[
          { label: "Value", value: <span className="num">{money(deal.value)}</span> },
          { label: "Probability of close", value: <span className="num">{percent(deal.probability)}</span> },
          { label: "Expected revenue", value: <span className="num">{money(expectedRevenue([deal]))}</span> },
          {
            label: "Close date",
            value: deal.close_date ? formatDate(deal.close_date) : <NotSet>No close date</NotSet>,
          },
          {
            label: "Organization",
            value: (
              <RecordLink
                to={deal.organization ? `/organizations/${deal.organization.id}` : null}
                name={deal.organization?.name ?? null}
                missing="No organization"
              />
            ),
          },
          {
            label: "Main contact",
            value: (
              <RecordLink
                to={deal.contact ? `/contacts/${deal.contact.id}` : null}
                name={deal.contact?.name ?? null}
                missing="No contact"
              />
            ),
          },
          { label: "Added by", value: addedBy(deal) },
        ]}
        actions={
          <>
            <Button icon={<Pencil aria-hidden="true" />} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button icon={<Trash2 aria-hidden="true" />} onClick={() => remover.ask(null)}>
              Delete
            </Button>
          </>
        }
      >
        <StageControl deal={deal} />
      </RecordHeader>

      <div className={layout.columns}>
        <Panel className={layout.main} aria-labelledby="deal-timeline">
          <PanelHeading id="deal-timeline" title="Timeline" sub="Activities and stage changes, newest first" />
          <ActivityForm target={{ deal_id: deal.id }} />
          <Timeline entries={timeline} emptyMessage="Nothing logged yet." />
        </Panel>
        <div className={layout.side}>
          <Panel aria-labelledby="deal-organization">
            <PanelHeading id="deal-organization" title="Organization" />
            {deal.organization ? (
              <Link to={`/organizations/${deal.organization.id}`}>{deal.organization.name}</Link>
            ) : (
              <p className={layout.empty}>No organization</p>
            )}
          </Panel>
          <Panel aria-labelledby="deal-contact">
            <PanelHeading id="deal-contact" title="Main contact" />
            {deal.contact ? (
              <div className={layout.item}>
                <div className={layout.itemMain}>
                  <Link to={`/contacts/${deal.contact.id}`}>{deal.contact.name}</Link>
                  {deal.contact.email ? (
                    <div className={layout.itemSub}>
                      <a href={`mailto:${deal.contact.email}`}>{deal.contact.email}</a>
                    </div>
                  ) : null}
                  {deal.contact.phone ? <div className={layout.itemSub}>{deal.contact.phone}</div> : null}
                </div>
                <div className={layout.itemSide}>
                  <StatusBadge status={deal.contact.status} />
                </div>
              </div>
            ) : (
              <p className={layout.empty}>No contact</p>
            )}
          </Panel>
        </div>
      </div>

      <DealFormDialog
        open={editing}
        onOpenChange={setEditing}
        deal={deal}
        onSaved={(d) => saved(d.name, `/deals/${d.id}`, false)}
      />
      {remover.dialog}
    </div>
  );
}
