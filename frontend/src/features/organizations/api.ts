import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { ContactStatus } from "../../ui/Badge";
import type { StageKey } from "../deals/stages";

export type OrganizationRow = {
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
  return useQuery({ queryKey: organizationKeys.one(id), queryFn: () => api<Organization>(`/organizations/${id}`) });
}

export function useCreateOrganization() {
  return useMutation({ mutationFn: (input: OrganizationInput) => api<Organization>("/organizations", "POST", input) });
}

export function useUpdateOrganization(id: number) {
  return useMutation({
    mutationFn: (input: OrganizationInput) => api<Organization>(`/organizations/${id}`, "PATCH", input),
  });
}

export function useDeleteOrganization(id: number) {
  return useMutation({
    mutationFn: () => api<void>(`/organizations/${id}`, "DELETE"),
    meta: { deleted: organizationKeys.one(id) },
  });
}

export function organizationDeleteImpact(id: number) {
  return api<{ contacts: number; deals: number }>(`/organizations/${id}/delete-impact`);
}
