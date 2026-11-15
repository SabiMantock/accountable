import { usePageTitle } from "../../lib/usePageTitle";
import { PageHeader } from "../../ui/PageHeader";
import { QueryState } from "../../ui/QueryState";
import { useDashboard } from "./api";

export function DashboardPage() {
  usePageTitle("Dashboard");
  const dashboard = useDashboard();
  return (
    <>
      <PageHeader title="Dashboard" />
      <QueryState queries={[dashboard]}>{() => <p>{dashboard.data?.open.count} open deals</p>}</QueryState>
    </>
  );
}
