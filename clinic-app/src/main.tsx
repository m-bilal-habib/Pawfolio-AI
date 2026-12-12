import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { Providers } from "@/app/providers";
import { router } from "@/app/router";
import { installPreloadRecovery } from "@/lib/lazy-retry";
import "@/styles/index.css";

// A tab left open across a deploy asks for old files: reload once instead of crashing.
installPreloadRecovery();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
);
