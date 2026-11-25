import { createContext, useContext, useMemo, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMockClient } from "@/data/mock";
import type { DataClient } from "@/data/client";

const DataContext = createContext<DataClient | null>(null);

export function useData(): DataClient {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside <Providers>");
  return ctx;
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

export function Providers({ children }: { children: ReactNode }) {
  // Stage 5: pick the Supabase client when env.dataMode === "supabase".
  const client = useMemo(() => createMockClient(), []);
  return (
    <QueryClientProvider client={queryClient}>
      <DataContext.Provider value={client}>{children}</DataContext.Provider>
    </QueryClientProvider>
  );
}
