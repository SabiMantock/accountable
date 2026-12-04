import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { ContactStatus } from "../../ui/Badge";
import type { Recorded } from "../auth/api";
import type { TimelineEntry } from "../activities/api";
import type { StageKey } from "./stages";

export type DealRow = Recorded & {
  id: number;
  name: string;
  organization_id: number | null;
  organization_name: string | null;
  contact_id: number | null;
  contact_name: string | null;
  stage: StageKey;
  value: number;
  probability: number;
  close_date: string | null;
  position: number;
};

export type Deal = DealRow & {
  organization: { id: number; name: string } | null;
  contact: { id: number; name: string; status: ContactStatus; email: string | null; phone: string | null } | null;
};

export type DealInput = {
  name?: string;
  stage?: StageKey;
  value?: number;
  probability?: number;
  close_date?: string | null;
  organization_id?: number | null;
  contact_id?: number | null;
};

export const dealKeys = {
  all: ["deals"] as const,
  one: (id: number) => ["deals", id] as const,
  timeline: (id: number) => ["deals", id, "timeline"] as const,
};

export function useDeals() {
  return useQuery({ queryKey: dealKeys.all, queryFn: fetchDeals });
}

export function fetchDeals() {
  return api<DealRow[]>("/deals");
}

export function useDeal(id: number) {
  return useQuery({ queryKey: dealKeys.one(id), queryFn: () => api<Deal>(`/deals/${id}`), enabled: !Number.isNaN(id) });
}

export function useDealTimeline(id: number) {
  return useQuery({
    queryKey: dealKeys.timeline(id),
    queryFn: () => api<TimelineEntry[]>(`/deals/${id}/timeline`),
    enabled: !Number.isNaN(id),
  });
}

export function useCreateDeal() {
  return useMutation({ mutationFn: (input: DealInput) => api<Deal>("/deals", "POST", input) });
}

export function useUpdateDeal(id: number) {
  return useMutation({ mutationFn: (input: DealInput) => api<Deal>(`/deals/${id}`, "PATCH", input) });
}

/** Moves a card: `index` is its place in the target column, 0 at the top. */
export function moveDeal(id: number, stage: StageKey, index: number) {
  return api<Deal>(`/deals/${id}/move`, "POST", { stage, index });
}

export function useDeleteDeal(pageId?: number) {
  return useMutation({
    mutationFn: (id: number) => api<void>(`/deals/${id}`, "DELETE"),
    meta: pageId ? { deleted: dealKeys.one(pageId) } : undefined,
  });
}

export function dealDeleteImpact(id: number) {
  return api<{ activities: number }>(`/deals/${id}/delete-impact`);
}
