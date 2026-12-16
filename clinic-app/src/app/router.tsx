import { Navigate, createBrowserRouter, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import Login from "@/pages/Login";
import { RequireAuth } from "@/app/auth";
import { useClinic } from "@/app/clinic-context";
import { ClinicLayout } from "@/layouts/ClinicLayout";
import Dashboard from "@/pages/clinic/Dashboard";
import Queue from "@/pages/clinic/Queue";
import Patients from "@/pages/clinic/Patients";
import Scribe from "@/pages/clinic/Scribe";
import ScribeReview from "@/pages/clinic/ScribeReview";
import QuickVisit from "@/pages/clinic/QuickVisit";
import FollowUps from "@/pages/clinic/FollowUps";
import ClinicSettings from "@/pages/clinic/ClinicSettings";
import { CreateClinic } from "@/components/CreateClinic";
import { RouteError } from "@/components/RouteError";
import { lazyWithRetry } from "@/lib/lazy-retry";

function AddClinic() {
  const navigate = useNavigate();
  const { email } = useClinic();
  return <CreateClinic email={email} onCancel={() => navigate("/clinic/dashboard")} />;
}

/** Pages that belong to the website or the owner app are separate pages of the same site, so leave this app with a full load. */
function Leave({ to }: { to: string }) {
  useEffect(() => window.location.replace(to), [to]);
  return null;
}

export const router = createBrowserRouter([
  {
    // Every route shares one branded error screen (stale files after a deploy reload once by themselves).
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <Leave to="/" /> },
      { path: "/clinic/login", element: <Login /> },
      { path: "/owner/login", element: <Leave to="/owner-login" /> },
      { path: "/app/*", element: <Leave to="/owner" /> },
      { path: "/share/:token", lazy: lazyWithRetry(async () => ({ Component: (await import("@/pages/PublicView")).default })) },
      {
        element: <RequireAuth role="clinic" />,
        children: [
          {
            path: "/clinic",
            element: <ClinicLayout />,
            errorElement: <RouteError />,
            children: [
              { index: true, element: <Navigate to="dashboard" replace /> },
              { path: "dashboard", element: <Dashboard /> },
              { path: "queue", element: <Queue /> },
              { path: "scribe", element: <Scribe /> },
              { path: "scribe/:sessionId", element: <ScribeReview /> },
              { path: "quick-visit", element: <QuickVisit /> },
              { path: "patients", element: <Patients /> },
              {
                path: "patients/:petId",
                errorElement: <RouteError />,
                lazy: lazyWithRetry(async () => ({ Component: (await import("@/pages/clinic/hub/PatientHub")).default })),
              },
              { path: "follow-ups", element: <FollowUps /> },
              { path: "settings", element: <ClinicSettings /> },
              { path: "new-clinic", element: <AddClinic /> },
            ],
          },
        ],
      },
      { path: "*", element: <Leave to="/" /> },
    ],
  },
]);
