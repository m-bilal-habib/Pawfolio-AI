import { Navigate, createBrowserRouter, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import Login from "@/pages/Login";
import { RequireAuth } from "@/app/auth";
import { ClinicLayout } from "@/layouts/ClinicLayout";
import Queue from "@/pages/clinic/Queue";
import Patients from "@/pages/clinic/Patients";
import Scribe from "@/pages/clinic/Scribe";
import ScribeReview from "@/pages/clinic/ScribeReview";
import QuickVisit from "@/pages/clinic/QuickVisit";
import FollowUps from "@/pages/clinic/FollowUps";
import { CreateClinic } from "@/components/CreateClinic";

function AddClinic() {
  const navigate = useNavigate();
  return <CreateClinic onCancel={() => navigate("/clinic/queue")} />;
}

/** Pages that belong to the website or the owner app are separate pages of the same site, so leave this app with a full load. */
function Leave({ to }: { to: string }) {
  useEffect(() => window.location.replace(to), [to]);
  return null;
}

export const router = createBrowserRouter([
  { path: "/", element: <Leave to="/" /> },
  { path: "/clinic/login", element: <Login role="clinic" /> },
  { path: "/owner/login", element: <Leave to="/owner-login" /> },
  { path: "/app/*", element: <Leave to="/owner" /> },
  { path: "/share/:token", lazy: async () => ({ Component: (await import("@/pages/PublicView")).default }) },
  {
    element: <RequireAuth role="clinic" />,
    children: [
      {
        path: "/clinic",
        element: <ClinicLayout />,
        children: [
          { index: true, element: <Navigate to="queue" replace /> },
          { path: "queue", element: <Queue /> },
          { path: "scribe", element: <Scribe /> },
          { path: "scribe/:sessionId", element: <ScribeReview /> },
          { path: "quick-visit", element: <QuickVisit /> },
          { path: "patients", element: <Patients /> },
          { path: "patients/:petId", lazy: async () => ({ Component: (await import("@/pages/clinic/hub/PatientHub")).default }) },
          { path: "follow-ups", element: <FollowUps /> },
          { path: "new-clinic", element: <AddClinic /> },
        ],
      },
    ],
  },
  { path: "*", element: <Leave to="/" /> },
]);
