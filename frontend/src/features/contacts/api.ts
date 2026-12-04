import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { ContactStatus } from "../../ui/Badge";
import type { Recorded } from "../auth/api";
import type { TimelineEntry } from "../activities/api";
import type { StageKey } from "../deals/stages";

export type ContactRow = Recorded & {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  organization_name: string | null;
  status: ContactStatus;
};

export type Contact = ContactRow & {
  organization: { id: number; name: string } | null;
  deals: {
    id: number;
    name: string;
    stage: StageKey;
    value: number;
    probability: number;
    close_date: string | null;
    organization_name: string | null;
  }[];
};

export type ContactInput = {
  name?: string;
  email?: string | null;
  phone?: string | null;
  job_title?: string | null;
  organization_id?: number | null;
  status?: ContactStatus;
};

export const contactKeys = {
  all: ["contacts"] as const,
  one: (id: number) => ["contacts", id] as const,
  timeline: (id: number) => ["contacts", id, "timeline"] as const,
};

export function useContacts() {
  return useQuery({ queryKey: contactKeys.all, queryFn: () => api<ContactRow[]>("/contacts") });
}

export function useContact(id: number) {
  return useQuery({
    queryKey: contactKeys.one(id),
    queryFn: () => api<Contact>(`/contacts/${id}`),
    enabled: !Number.isNaN(id),
  });
}

export function useContactTimeline(id: number) {
  return useQuery({
    queryKey: contactKeys.timeline(id),
    queryFn: () => api<TimelineEntry[]>(`/contacts/${id}/timeline`),
    enabled: !Number.isNaN(id),
  });
}

export function useCreateContact() {
  return useMutation({ mutationFn: (input: ContactInput) => api<Contact>("/contacts", "POST", input) });
}

export function useUpdateContact(id: number) {
  return useMutation({ mutationFn: (input: ContactInput) => api<Contact>(`/contacts/${id}`, "PATCH", input) });
}

export function useDeleteContact(pageId?: number) {
  return useMutation({
    mutationFn: (id: number) => api<void>(`/contacts/${id}`, "DELETE"),
    meta: pageId ? { deleted: contactKeys.one(pageId) } : undefined,
  });
}

export function contactDeleteImpact(id: number) {
  return api<{ deals: number; activities: number }>(`/contacts/${id}/delete-impact`);
}
