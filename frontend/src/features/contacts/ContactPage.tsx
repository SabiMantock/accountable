import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { contactDelete } from "../../lib/deleteMessages";
import { plural } from "../../lib/format";
import { usePageTitle } from "../../lib/usePageTitle";
import { useRecordId } from "../../lib/useRecordId";
import { StatusBadge } from "../../ui/Badge";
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
import { DealList } from "../deals/DealList";
import { contactDeleteImpact, useContact, useContactTimeline, useDeleteContact, type Contact } from "./api";
import { ContactFormDialog } from "./ContactForm";
import { addedBy } from "../users/people";

export function ContactPage() {
  const id = useRecordId();
  const contact = useContact(id);
  const timeline = useContactTimeline(id);
  usePageTitle(contact.data?.name);
  if (Number.isNaN(id)) return <NotFound kind="contact" />;
  return (
    <QueryState queries={[contact, timeline]} kind="contact">
      {() => <ContactView contact={contact.data!} timeline={timeline.data!} />}
    </QueryState>
  );
}

function ContactView({ contact, timeline }: { contact: Contact; timeline: TimelineEntry[] }) {
  const [editing, setEditing] = useState(false);
  const saved = useSavedToast();
  const deleteContact = useDeleteContact(contact.id);
  const remover = useRecordDelete({
    name: contact.name,
    tablePath: "/contacts",
    message: async () => contactDelete(contact.name, await contactDeleteImpact(contact.id)),
    remove: () => deleteContact.mutateAsync(contact.id),
  });

  return (
    <div className={layout.page}>
      <RecordHeader
        name={contact.name}
        badges={<StatusBadge status={contact.status} />}
        facts={[
          { label: "Job title", value: contact.job_title ?? <NotSet /> },
          {
            label: "Organization",
            value: (
              <RecordLink
                to={contact.organization ? `/organizations/${contact.organization.id}` : null}
                name={contact.organization?.name ?? null}
                missing="No organization"
              />
            ),
          },
          {
            label: "Email",
            value: contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : <NotSet />,
          },
          {
            label: "Phone",
            value: contact.phone ? (
              <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>{contact.phone}</a>
            ) : (
              <NotSet />
            ),
          },
          { label: "Added by", value: addedBy(contact) },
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
      />

      <div className={layout.columns}>
        <Panel className={layout.main} aria-labelledby="contact-timeline">
          <PanelHeading
            id="contact-timeline"
            title="Timeline"
            sub="Everything that has happened with them and their deals, newest first"
          />
          <ActivityForm target={{ contact_id: contact.id }} />
          <Timeline entries={timeline} emptyMessage="Nothing logged yet." />
        </Panel>
        <div className={layout.side}>
          <Panel aria-labelledby="contact-deals">
            <PanelHeading
              id="contact-deals"
              title="Deals"
              sub={`${plural(contact.deals.length, "deal", "deals")} where they're the main contact`}
            />
            <DealList deals={contact.deals} empty="No deals yet." />
          </Panel>
        </div>
      </div>

      <ContactFormDialog
        open={editing}
        onOpenChange={setEditing}
        contact={contact}
        onSaved={(c) => saved(c.name, `/contacts/${c.id}`, false)}
      />
      {remover.dialog}
    </div>
  );
}
