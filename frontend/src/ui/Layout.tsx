import { Tooltip } from "radix-ui";
import { Outlet } from "react-router";
import { NewDealProvider, useNewDeal } from "../features/deals/NewDealProvider";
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
        <NewDealProvider>
          <Frame />
        </NewDealProvider>
      </ToastProvider>
    </Tooltip.Provider>
  );
}

function Frame() {
  const openNewDeal = useNewDeal();
  return (
    <>
      <a className="skip-link" href="#main" onClick={skipToMain}>
        Skip to main content
      </a>
      <TopBar onNewDeal={() => openNewDeal()} />
      <main id="main" tabIndex={-1} className={styles.main}>
        <Outlet />
      </main>
    </>
  );
}
