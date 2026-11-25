import { Navigate, createBrowserRouter } from "react-router-dom";
import Login from "@/pages/Login";
import { RequireAuth } from "@/app/auth";
import { OwnerLayout } from "@/layouts/OwnerLayout";
import { ClinicLayout } from "@/layouts/ClinicLayout";
import Today from "@/pages/owner/Today";
import Visits from "@/pages/owner/Visits";
import VisitSummary from "@/pages/owner/VisitSummary";
import Share from "@/pages/owner/Share";
import Queue from "@/pages/clinic/Queue";
import Patients from "@/pages/clinic/Patients";
import Scribe from "@/pages/clinic/Scribe";
import ScribeReview from "@/pages/clinic/ScribeReview";
import QuickVisit from "@/pages/clinic/QuickVisit";
import FollowUps from "@/pages/clinic/FollowUps";

export const router = createBrowserRouter([
  { path: "/", lazy: async () => ({ Component: (await import("@/pages/landing/Landing")).default }) },
  { path: "/clinic/login", element: <Login role="clinic" /> },
  { path: "/owner/login", element: <Login role="owner" /> },
  { path: "/share/:token", lazy: async () => ({ Component: (await import("@/pages/PublicView")).default }) },
  {
    element: <RequireAuth role="owner" />,
    children: [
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
    ],
  },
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
      { path: "patients/:petId", lazy: async () => ({ Component: (await import("@/pages/clinic/PatientSnapshot")).default }) },
      { path: "follow-ups", element: <FollowUps /> },
    ],
  },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
