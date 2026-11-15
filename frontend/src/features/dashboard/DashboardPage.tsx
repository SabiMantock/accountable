import { usePageTitle } from "../../lib/usePageTitle";
import { QueryState } from "../../ui/QueryState";
import { useDashboard } from "./api";
import { FollowUps } from "./FollowUps";
import { Funnel } from "./Funnel";
import { Headline } from "./Headline";
import { RecentActivity } from "./RecentActivity";
import { RevenueChart } from "./RevenueChart";
import { WonLostChart } from "./WonLostChart";
import styles from "./Dashboard.module.css";

/** How sales are going, at a glance. Fetched again every time it's opened (DASH-8). */
export function DashboardPage() {
  usePageTitle("Dashboard");
  const dashboard = useDashboard();
  return (
    <QueryState queries={[dashboard]}>
      {() => {
        const data = dashboard.data!;
        return (
          <div className={styles.grid}>
            <section className={[styles.panel, styles.hero].join(" ")} aria-label="Headline figures">
              <Headline data={data} />
              <RevenueChart months={data.months} />
            </section>
            <div className={[styles.panel, styles.funnelPanel].join(" ")}>
              <Funnel funnel={data.funnel} />
            </div>
            <div className={[styles.panel, styles.barsPanel].join(" ")}>
              <WonLostChart months={data.months} />
            </div>
            <div className={[styles.panel, styles.followupsPanel].join(" ")}>
              <FollowUps items={data.follow_ups} />
            </div>
            <div className={[styles.panel, styles.recentPanel].join(" ")}>
              <RecentActivity items={data.recent} />
            </div>
          </div>
        );
      }}
    </QueryState>
  );
}
