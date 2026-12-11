import { describe, expect, it } from "vitest";
import type { Pet } from "../schemas";
import { candidateLabel, classifyMatch } from "./duplicates";
import { identityAdds } from "./identity";

const pet = (over: Partial<Pet>): Pet => ({ id: crypto.randomUUID(), name: "Bruno", species: "dog", allergies: [], ownerLinked: false, ...over });

const SALEEM = "0300 1234567";
const ALISHA = "0321 7654321";

describe("classifyMatch: same owner (phone matches)", () => {
  it("links on its own only when the phone and the name both agree", () => {
    const bruno = pet({ ownerPhone: SALEEM, ownerName: "Saleem" });
    const r = classifyMatch({ name: "Bruno", species: "dog", phone: "+92 300 1234567" }, [bruno]);
    expect(r).toMatchObject({ kind: "same_pet", pet: { id: bruno.id } });
  });

  it("tolerates a spelling slip in the name", () => {
    const bruno = pet({ ownerPhone: SALEEM });
    expect(classifyMatch({ name: "Brunno", phone: SALEEM }, [bruno]).kind).toBe("same_pet");
  });

  it("asks when the owner has a different pet (never saves onto the wrong one)", () => {
    const luna = pet({ name: "Luna", species: "cat", ownerPhone: SALEEM });
    expect(classifyMatch({ name: "Bruno", species: "dog", phone: SALEEM }, [luna])).toMatchObject({ kind: "ask", reason: "same_owner_other_pet" });
  });

  it("asks when no pet name was heard", () => {
    expect(classifyMatch({ phone: SALEEM }, [pet({ ownerPhone: SALEEM })])).toMatchObject({ kind: "ask", reason: "no_name" });
  });

  it("asks when two of the owner's pets have near-identical names", () => {
    const pool = [pet({ name: "Bruno", ownerPhone: SALEEM }), pet({ name: "Bruna", ownerPhone: SALEEM })];
    expect(classifyMatch({ name: "Bruno", phone: SALEEM }, pool)).toMatchObject({ kind: "ask", reason: "similar_name" });
  });

  it("does not link across species", () => {
    const cat = pet({ name: "Bruno", species: "cat", ownerPhone: SALEEM });
    expect(classifyMatch({ name: "Bruno", species: "dog", phone: SALEEM }, [cat]).kind).toBe("ask");
  });
});

describe("classifyMatch: different owners with the same pet name", () => {
  it("never offers a pet whose recorded phone belongs to someone else", () => {
    const alishasBruno = pet({ ownerPhone: ALISHA, ownerName: "Alisha" });
    expect(classifyMatch({ name: "Bruno", species: "dog", phone: SALEEM }, [alishasBruno]).kind).toBe("new");
  });

  it("still asks about a same-name pet with no phone on record (the vet decides)", () => {
    const appBruno = pet({ ownerLinked: true });
    expect(classifyMatch({ name: "Bruno", species: "dog", phone: SALEEM }, [appBruno])).toMatchObject({ kind: "ask", reason: "similar_name" });
  });

  it("with no phone heard, asks between every same-name pet instead of picking one", () => {
    const pool = [pet({ ownerPhone: SALEEM, ownerName: "Saleem" }), pet({ ownerLinked: true })];
    const r = classifyMatch({ name: "Bruno", species: "dog" }, pool);
    expect(r).toMatchObject({ kind: "ask", reason: "similar_name" });
    expect(r.kind === "ask" && r.candidates).toHaveLength(2);
  });

  it("treats a different name as a new pet", () => {
    expect(classifyMatch({ name: "Milo", species: "dog" }, [pet({ ownerPhone: ALISHA })]).kind).toBe("new");
  });

  it("handles an empty patient list and a too-short phone", () => {
    expect(classifyMatch({ name: "Bruno" }, []).kind).toBe("new");
    expect(classifyMatch({ name: "Bruno", phone: "123" }, [pet({ ownerPhone: "123" })]).kind).toBe("ask");
  });
});

describe("candidateLabel", () => {
  it("makes two pets with the same name distinguishable by owner", () => {
    const a = candidateLabel(pet({ ownerName: "Saleem", ownerPhone: SALEEM }));
    const b = candidateLabel(pet({ ownerName: "Alisha", ownerPhone: ALISHA }));
    expect(a).not.toBe(b);
    expect(a).toBe("Bruno (dog) · Saleem, phone …4567");
  });

  it("shows only the last 4 digits of the phone", () => {
    expect(candidateLabel(pet({ ownerPhone: SALEEM }))).not.toContain("1234567");
  });

  it("names owner-account pets and pets with no owner recorded", () => {
    expect(candidateLabel(pet({ ownerLinked: true }))).toBe("Bruno (dog) · owner on Pawfolio");
    expect(candidateLabel(pet({}))).toBe("Bruno (dog) · owner not recorded");
  });
});

describe("identityAdds", () => {
  const heard = { owner_name: "Saleem", owner_phone: SALEEM, owner_whatsapp: SALEEM, breed: "Labrador", source: "scribe" as const };

  it("never writes a consultation's owner details onto a pet linked to an owner account", () => {
    const adds = identityAdds(pet({ ownerLinked: true }), heard);
    expect(adds).not.toHaveProperty("owner_name");
    expect(adds).not.toHaveProperty("owner_phone");
    expect(adds).not.toHaveProperty("owner_whatsapp");
    expect(adds.breed).toBe("Labrador"); // facts about the pet itself still fill in
  });

  it("fills a clinic-held pet's blank owner details", () => {
    expect(identityAdds(pet({}), heard)).toMatchObject({ owner_name: "Saleem", owner_phone: SALEEM });
  });

  it("never overwrites what the profile already has", () => {
    const adds = identityAdds(pet({ ownerName: "Alisha", ownerPhone: ALISHA, breed: "Beagle" }), heard);
    expect(adds).not.toHaveProperty("owner_name");
    expect(adds).not.toHaveProperty("owner_phone");
    expect(adds).not.toHaveProperty("breed");
  });

  it("returns everything heard when there is no pet yet", () => {
    expect(identityAdds(null, heard)).toEqual(heard);
  });
});
