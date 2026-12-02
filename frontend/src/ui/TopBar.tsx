import { Building2, CircleDollarSign, LayoutDashboard, SquareKanban, Users } from "lucide-react";
import { NavLink } from "react-router";
import { Button } from "./Button";
import { ModeToggle } from "./ModeToggle";
import styles from "./TopBar.module.css";

const SECTIONS = [
  { to: "/", name: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/organizations", name: "Organizations", icon: Building2, end: false },
  { to: "/contacts", name: "Contacts", icon: Users, end: false },
  { to: "/deals", name: "Deals", icon: CircleDollarSign, end: false },
  { to: "/pipeline", name: "Pipeline", icon: SquareKanban, end: false },
];

/** The wordmark, the five sections (the current one a pill), the mode toggle and "New deal". */
export function TopBar({ onNewDeal }: { onNewDeal: () => void }) {
  return (
    <header className={styles.topbar}>
      <div className={styles.wordmark}>
        <span className={styles.mark} aria-hidden="true" />
        Accountable
      </div>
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
        <ModeToggle />
        <Button variant="primary" onClick={onNewDeal}>
          New deal
        </Button>
      </div>
    </header>
  );
}
