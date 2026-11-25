const raw = import.meta.env;

export const env = {
  dataMode: (raw.VITE_DATA_MODE === "supabase" ? "supabase" : "mock") as "mock" | "supabase",
  supabaseUrl: (raw.VITE_SUPABASE_URL as string | undefined) ?? "",
  supabaseAnonKey: (raw.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "",
  clinicPhone: (raw.VITE_DEFAULT_CLINIC_PHONE as string | undefined) ?? "",
  clinicWhatsapp: (raw.VITE_DEFAULT_CLINIC_WHATSAPP as string | undefined) ?? "",
  defaultClinicId: (raw.VITE_DEFAULT_CLINIC_ID as string | undefined) ?? "",
  tzOffset: (raw.VITE_TZ_OFFSET as string | undefined) ?? "+05:00",
};
