import { Building2, CircleDollarSign, LayoutDashboard, SquareKanban, Users } from "lucide-react";
import { NavLink } from "react-router";
import { SearchBox } from "../features/search/SearchBox";
import { UserMenu } from "../features/users/UserMenu";
import { Button } from "./Button";
import styles from "./TopBar.module.css";
import { Wordmark } from "./Wordmark";

const SECTIONS = [
  { to: "/", name: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/organizations", name: "Organizations", icon: Building2, end: false },
  { to: "/contacts", name: "Contacts", icon: Users, end: false },
  { to: "/deals", name: "Deals", icon: CircleDollarSign, end: false },
  { to: "/pipeline", name: "Pipeline", icon: SquareKanban, end: false },
];

/** The wordmark, the five sections (the current one a pill), then the search, "New deal" and the initials button. */
export function TopBar({ onNewDeal }: { onNewDeal: () => void }) {
  return (
    <header className={styles.topbar}>
      <Wordmark />
      <nav aria-label="Main" className={styles.nav}>
        <ul>
          {SECTIONS.map(({ to, name, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end} className={({ isActive }) => (isActive ? styles.current : undefined)}>
                <Icon aria-hidden="true" />
                {name}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.actions}>
        <SearchBox />
        <Button variant="primary" onClick={onNewDeal}>
          New deal
        </Button>
        <UserMenu />
      </div>
    </header>
  );
}
