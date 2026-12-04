import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { ContactStatus } from "../../ui/Badge";
import type { Recorded } from "../auth/api";
import type { StageKey } from "../deals/stages";

export type OrganizationRow = Recorded & {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  contact_count: number;
  open_deal_count: number;
  open_value: number;
};

export type Organization = OrganizationRow & {
  contacts: { id: number; name: string; status: ContactStatus; job_title: string | null; email: string | null }[];
  deals: { id: number; name: string; stage: StageKey; value: number; probability: number; close_date: string | null }[];
};

export type OrganizationInput = {
  name?: string;
  website?: string | null;
  industry?: string | null;
  notes?: string | null;
};

export const organizationKeys = {
  all: ["organizations"] as const,
  one: (id: number) => ["organizations", id] as const,
};

export function useOrganizations() {
  return useQuery({ queryKey: organizationKeys.all, queryFn: () => api<OrganizationRow[]>("/organizations") });
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: organizationKeys.one(id),
    queryFn: () => api<Organization>(`/organizations/${id}`),
    enabled: !Number.isNaN(id),
  });
}

export function useCreateOrganization() {
  return useMutation({ mutationFn: (input: OrganizationInput) => api<Organization>("/organizations", "POST", input) });
}

export function useUpdateOrganization(id: number) {
  return useMutation({
    mutationFn: (input: OrganizationInput) => api<Organization>(`/organizations/${id}`, "PATCH", input),
  });
}

/** Deletes by id. On a record's own page, pass its id so its cached data is dropped, not refetched. */
export function useDeleteOrganization(pageId?: number) {
  return useMutation({
    mutationFn: (id: number) => api<void>(`/organizations/${id}`, "DELETE"),
    meta: pageId ? { deleted: organizationKeys.one(pageId) } : undefined,
  });
}

export function organizationDeleteImpact(id: number) {
  return api<{ contacts: number; deals: number }>(`/organizations/${id}/delete-impact`);
}
