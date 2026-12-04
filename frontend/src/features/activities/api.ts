import { useMutation } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { Recorded } from "../auth/api";
import type { StageKey } from "../deals/stages";

export type ActivityType = "note" | "call" | "email";

export type Activity = Recorded & {
  id: number;
  type: ActivityType;
  contact_id: number | null;
  deal_id: number | null;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  done: boolean;
};

type DealLink = { id: number; name: string } | null;

export type TimelineEntry =
  | ({ key: string; kind: "activity"; at: string; deal: DealLink } & Activity)
  | {
      key: string;
      kind: "stage_change";
      at: string;
      id: number;
      from_stage: StageKey;
      to_stage: StageKey;
      deal: DealLink;
    }
  | { key: string; kind: "became_customer"; at: string; id: number; deal_id: number | null; deal_name: string };

export type ActivityInput = {
  type?: ActivityType;
  contact_id?: number;
  deal_id?: number;
  description?: string;
  occurred_at?: string;
  follow_up_date?: string | null;
  done?: boolean;
};

export const ACTIVITY_TYPES: { key: ActivityType; name: string }[] = [
  { key: "note", name: "Note" },
  { key: "call", name: "Call" },
  { key: "email", name: "Email" },
];

export function useCreateActivity() {
  return useMutation({ mutationFn: (input: ActivityInput) => api<Activity>("/activities", "POST", input) });
}

export function useUpdateActivity() {
  return useMutation({
    mutationFn: ({ id, ...input }: ActivityInput & { id: number }) =>
      api<Activity>(`/activities/${id}`, "PATCH", input),
  });
}

export function useDeleteActivity() {
  return useMutation({ mutationFn: (id: number) => api<void>(`/activities/${id}`, "DELETE") });
}
