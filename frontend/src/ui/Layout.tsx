import { Tooltip } from "radix-ui";
import { Outlet } from "react-router";
import { ToastProvider } from "./Toasts";
import { TopBar } from "./TopBar";
import styles from "./Layout.module.css";

function skipToMain(event: React.MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  document.getElementById("main")?.focus();
}

/** The frame: skip link, top bar and the page. */
export function Layout() {
  return (
    <Tooltip.Provider delayDuration={300}>
      <ToastProvider>
        <a className="skip-link" href="#main" onClick={skipToMain}>
          Skip to main content
        </a>
        <TopBar onNewDeal={() => {}} />
        <main id="main" tabIndex={-1} className={styles.main}>
          <Outlet />
        </main>
      </ToastProvider>
    </Tooltip.Provider>
  );
}
