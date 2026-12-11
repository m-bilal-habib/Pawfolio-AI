// Unit tests for the owner app's account scoping (mobile/src/ownerScope.ts). Run: npm run test:unit
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CLINIC_NOTIFICATION_KINDS, inList, isOwnerNotification, NO_ID, ownerNotificationFilter, ownPetIds } from "../../mobile/src/ownerScope.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("ownPetIds", () => {
  it("returns the pet ids from pet_members rows, without duplicates", () => {
    assert.deepEqual(ownPetIds([{ pet_id: A }, { pet_id: B }, { pet_id: A }]), [A, B]);
  });
  it("is empty for an account with no pets", () => {
    assert.deepEqual(ownPetIds([]), []);
  });
  it("drops anything that is not a uuid (never builds a filter from bad input)", () => {
    assert.deepEqual(ownPetIds([{ pet_id: null }, { pet_id: "x),or(id.neq.0" }, { pet_id: 42 }, {}, { pet_id: A }]), [A]);
  });
});

describe("inList", () => {
  it("builds a PostgREST in() filter", () => {
    assert.equal(inList([A, B]), `in.(${A},${B})`);
  });
  it("matches nothing (not everything) when the list is empty", () => {
    assert.equal(inList([]), `in.(${NO_ID})`);
  });
});

describe("owner notifications", () => {
  it("leaves out the clinic's notices for an account that is also a vet", () => {
    assert.equal(isOwnerNotification("visit_request_in"), false);
    assert.equal(isOwnerNotification("visit_cancelled_by_owner"), false);
  });
  it("keeps the owner's own notices", () => {
    for (const k of ["visit_requested", "visit_confirmed", "visit_suggested", "visit_declined"]) assert.equal(isOwnerNotification(k), true);
  });
  it("filters the same kinds on the server", () => {
    assert.equal(ownerNotificationFilter, `kind=not.in.(${CLINIC_NOTIFICATION_KINDS.join(",")})`);
  });
});
