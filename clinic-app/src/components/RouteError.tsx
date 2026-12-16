import { useEffect } from "react";
import { isRouteErrorResponse, useRouteError } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { clearReloadGuard, isChunkLoadError, reloadOnce } from "@/lib/lazy-retry";

/** What went wrong, in plain words. Exported for tests. */
export function describeRouteError(error: unknown): { title: string; body: string; stale: boolean } {
  if (isChunkLoadError(error)) {
    return { title: "Pawfolio was updated", body: "A newer version of the workspace is available. Reload to continue where you were.", stale: true };
  }
  if (isRouteErrorResponse(error) && error.status === 404) {
    return { title: "Page not found", body: "This page does not exist. Go back to the queue to continue.", stale: false };
  }
  return { title: "Something went wrong", body: "This screen could not be shown. Your saved records are safe. Reload the workspace to try again.", stale: false };
}

/** The route error screen: replaces React Router's developer page with a calm, branded one. */
export function RouteError() {
  const error = useRouteError();
  const info = describeRouteError(error);

  // A stale file after a deploy: one automatic reload (guarded) usually fixes it before anyone reads this.
  useEffect(() => {
    if (info.stale) reloadOnce();
  }, [info.stale]);

  const reload = () => {
    clearReloadGuard();
    window.location.reload();
  };

  return (
    <div data-mode="clinic" className="flex min-h-full items-center justify-center bg-background p-6">
      <div role="alert" className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-6 text-center shadow-sm">
        <div className="text-2xl" aria-hidden>🐾</div>
        <div className="text-sm font-semibold text-muted-foreground">Pawfolio Clinic</div>
        <h1 className="text-xl font-semibold">{info.title}</h1>
        <p className="text-sm text-muted-foreground">{info.body}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={reload}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:brightness-110"
          >
            <RefreshCw className="size-4" aria-hidden /> Reload Workspace
          </button>
          <a href="/clinic/dashboard" className="inline-flex min-h-10 items-center rounded-lg border bg-secondary px-4 text-sm font-medium transition hover:brightness-95">
            Go to dashboard
          </a>
        </div>
      </div>
    </div>
  );
}
