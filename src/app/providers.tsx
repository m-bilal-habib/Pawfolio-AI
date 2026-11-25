import { createContext, useContext, useMemo, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMockClient } from "@/data/mock";
import { createSupabaseClient } from "@/data/supabase";
import { env } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";
import { AuthProvider } from "./auth";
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
  const client = useMemo(() => {
    const sb = env.dataMode === "supabase" ? getSupabase() : null;
    return sb ? createSupabaseClient(sb) : createMockClient();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <DataContext.Provider value={client}>{children}</DataContext.Provider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
