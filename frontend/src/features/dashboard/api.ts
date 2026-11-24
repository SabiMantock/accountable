import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { ActivityType } from "../activities/api";
import type { FollowUpBucket } from "../activities/followUps";
import type { StageKey } from "../deals/stages";

type Link = { id: number; name: string } | null;

export type Dashboard = {
  today: string;
  open: { count: number; value: number; expected: number; late: number };
  won_this_month: { month: string; count: number; value: number };
  won_last_month: { month: string; count: number; value: number };
  follow_up_counts: {
    overdue: number;
    today: number;
    next_7_days: number;
    later: number;
    upcoming: number;
    open: number;
  };
  months: { month: string; won_value: number; won_count: number; lost_count: number }[];
  funnel: { stage: StageKey; count: number; value: number; carried_on: number | null }[];
  follow_ups: {
    id: number;
    type: ActivityType;
    description: string;
    follow_up_date: string;
    group: FollowUpBucket;
    days_overdue: number;
    contact: Link;
    deal: Link;
  }[];
  recent: (
    | {
        key: string;
        kind: "activity";
        id: number;
        at: string;
        type: ActivityType;
        description: string;
        contact: Link;
        deal: Link;
      }
    | {
        key: string;
        kind: "stage_change";
        id: number;
        at: string;
        from_stage: StageKey;
        to_stage: StageKey;
        contact: null;
        deal: Link;
      }
  )[];
};

/** Fetched again every time the dashboard is opened (DASH-8). */
export function useDashboard() {
  return useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("/dashboard"), refetchOnMount: "always" });
}
