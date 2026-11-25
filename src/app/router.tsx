import { Navigate, createBrowserRouter } from "react-router-dom";
import { OwnerLayout } from "@/layouts/OwnerLayout";
import { ClinicLayout } from "@/layouts/ClinicLayout";
import * as Owner from "@/pages/owner/screens";
import * as Clinic from "@/pages/clinic/screens";

export const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/app/today" replace /> },
  {
    path: "/app",
    element: <OwnerLayout />,
    children: [
      { index: true, element: <Navigate to="today" replace /> },
      { path: "today", element: <Owner.Today /> },
      { path: "timeline", element: <Owner.Timeline /> },
      { path: "visits", element: <Owner.Visits /> },
      { path: "visits/:visitId", element: <Owner.VisitSummary /> },
      { path: "share", element: <Owner.Share /> },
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
