// Single source of truth lives next to the Edge Function so both sides import the same zod schema.
export * from "../../supabase/functions/_shared/scribe-schema";

import type { ScribeSoapDraft, ScribeStatus } from "../../supabase/functions/_shared/scribe-schema";

export interface ScribeSession {
  id: string;
  status: ScribeStatus;
  petId?: string;
  visitId?: string;
  visitDate: string;
  /** Private Storage path of the recording (documents bucket). */
  audioPath?: string;
  durationSec?: number;
  /** What the AI returned. Never edited. */
  draft?: ScribeSoapDraft;
  /** The vet's working copy. Stage B saves this, not the raw draft. */
  draftEdited?: ScribeSoapDraft;
  error?: string;
  createdAt: string;
  /** Last change. A "processing" session that stops changing was cut off by the server. */
  updatedAt?: string;
}
