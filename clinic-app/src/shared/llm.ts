import type { CitedAnswer, HealthEntry, HealthEntryDraft } from "./schemas";

/**
 * Swappable AI boundary. Implementations live server-side (Supabase Edge Functions:
 * Gemini now, VoxSOAP local ML later). The AI only drafts, summarizes and cites.
 * Humans confirm and save; schedules come from care-engine; diagnosis/dosing is refused.
 */
export interface LLMProvider {
  /** Photo, PDF or voice note to validated drafts. */
  draftEntries(input: { fileUrl: string; mime: string; petId: string }): Promise<HealthEntryDraft[]>;
  /** Q&A over the pet's own records with citations. */
  answer(input: { question: string; records: HealthEntry[] }): Promise<CitedAnswer>;
}
