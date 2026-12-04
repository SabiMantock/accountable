import type { RouteObject } from "react-router";
import { ContactPage } from "./features/contacts/ContactPage";
import { ContactsPage } from "./features/contacts/ContactsPage";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { DealPage } from "./features/deals/DealPage";
import { DealsPage } from "./features/deals/DealsPage";
import { SignedIn } from "./features/auth/SignedIn";
import { OrganizationPage } from "./features/organizations/OrganizationPage";
import { OrganizationsPage } from "./features/organizations/OrganizationsPage";
import { PipelinePage } from "./features/pipeline/PipelinePage";
import { Layout } from "./ui/Layout";
import { NotFound } from "./ui/NotFound";

export const routes: RouteObject[] = [
  {
    // Signed out, every address shows the sign-in screen and keeps its address (AUTH-1).
    element: <SignedIn />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: "organizations", element: <OrganizationsPage /> },
          { path: "organizations/:id", element: <OrganizationPage /> },
          { path: "contacts", element: <ContactsPage /> },
          { path: "contacts/:id", element: <ContactPage /> },
          { path: "deals", element: <DealsPage /> },
          { path: "deals/:id", element: <DealPage /> },
          { path: "pipeline", element: <PipelinePage /> },
          { path: "*", element: <NotFound /> },
        ],
      },
    ],
  },
];
