import { Navigate, createBrowserRouter } from "react-router-dom";
import { OwnerLayout } from "@/layouts/OwnerLayout";
import { ClinicLayout } from "@/layouts/ClinicLayout";
import Today from "@/pages/owner/Today";
import Visits from "@/pages/owner/Visits";
import VisitSummary from "@/pages/owner/VisitSummary";
import Share from "@/pages/owner/Share";
import * as Clinic from "@/pages/clinic/screens";

export const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/app/today" replace /> },
  {
    path: "/app",
    element: <OwnerLayout />,
    children: [
      { index: true, element: <Navigate to="today" replace /> },
      { path: "today", element: <Today /> },
      { path: "timeline", lazy: async () => ({ Component: (await import("@/pages/owner/Timeline")).default }) },
      { path: "visits", element: <Visits /> },
      { path: "visits/:visitId", element: <VisitSummary /> },
      { path: "share", element: <Share /> },
    ],
  },
  {
    path: "/clinic",
    element: <ClinicLayout />,
    children: [
      { index: true, element: <Navigate to="queue" replace /> },
      { path: "queue", element: <Clinic.Queue /> },
      { path: "quick-visit", element: <Clinic.QuickVisit /> },
      { path: "patients", element: <Clinic.Patients /> },
      { path: "patients/:petId", element: <Clinic.PatientSnapshot /> },
      { path: "follow-ups", element: <Clinic.FollowUps /> },
    ],
  },
  { path: "*", element: <Navigate to="/app/today" replace /> },
]);
