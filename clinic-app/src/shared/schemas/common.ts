import { z } from "zod";

export const Id = z.string().min(1);
export const IsoDate = z.iso.date();
export const IsoDateTime = z.iso.datetime({ offset: true });

/** Who vouches for a record. Owner entries stay "owner_added"; only a vet can mark clinic_verified. */
export const Provenance = z.enum(["clinic_verified", "clinic_draft", "from_document", "owner_added"]);
export type Provenance = z.infer<typeof Provenance>;

export const Species = z.enum(["dog", "cat", "bird", "rabbit", "other"]);
export type Species = z.infer<typeof Species>;
