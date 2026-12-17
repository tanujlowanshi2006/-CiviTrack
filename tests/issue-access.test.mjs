import test from "node:test";
import assert from "node:assert/strict";
import {
  canAccessComplaint,
  evaluateComplaintAccess,
  isProtectedIssueDetailPath,
} from "../lib/issue-access.ts";

const CITIZEN_A_ID = "11111111-1111-4111-8111-111111111111";
const CITIZEN_B_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_ID = "33333333-3333-4333-8333-333333333333";
const OFFICER_ASSIGNED_ID = "44444444-4444-4444-8444-444444444444";
const OFFICER_OTHER_ID = "55555555-5555-4555-8555-555555555555";

const COMPLAINT_OWNED_BY_CITIZEN_A = {
  reporter_id: CITIZEN_A_ID,
  assigned_officer_id: OFFICER_ASSIGNED_ID,
};

test("1. Citizen A accessing their own complaint is ALLOWED", () => {
  const decision = evaluateComplaintAccess(
    { id: CITIZEN_A_ID, role: "citizen" },
    COMPLAINT_OWNED_BY_CITIZEN_A,
  );
  assert.equal(decision.allowed, true);
  assert.equal(decision.reason, "allowed_owner");
  assert.equal(
    canAccessComplaint({ id: CITIZEN_A_ID, role: "citizen" }, COMPLAINT_OWNED_BY_CITIZEN_A),
    true,
  );
});

test("2. Citizen B accessing Citizen A's complaint is DENIED (IDOR blocked)", () => {
  const decision = evaluateComplaintAccess(
    { id: CITIZEN_B_ID, role: "citizen" },
    COMPLAINT_OWNED_BY_CITIZEN_A,
  );
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, "forbidden");
  assert.equal(
    canAccessComplaint({ id: CITIZEN_B_ID, role: "citizen" }, COMPLAINT_OWNED_BY_CITIZEN_A),
    false,
  );
});

test("3. Unauthenticated user accessing a private complaint is DENIED", () => {
  const decision = evaluateComplaintAccess(null, COMPLAINT_OWNED_BY_CITIZEN_A);
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, "unauthenticated");
  assert.equal(canAccessComplaint(null, COMPLAINT_OWNED_BY_CITIZEN_A), false);
});

test("4. Admin accessing any complaint is ALLOWED", () => {
  const decision = evaluateComplaintAccess(
    { id: ADMIN_ID, role: "admin" },
    COMPLAINT_OWNED_BY_CITIZEN_A,
  );
  assert.equal(decision.allowed, true);
  assert.equal(decision.reason, "allowed_admin");
  assert.equal(
    canAccessComplaint({ id: ADMIN_ID, role: "admin" }, COMPLAINT_OWNED_BY_CITIZEN_A),
    true,
  );
});

test("5. Assigned active officer accessing their assigned complaint is ALLOWED", () => {
  const decision = evaluateComplaintAccess(
    { id: OFFICER_ASSIGNED_ID, role: "officer", isActiveOfficer: true },
    COMPLAINT_OWNED_BY_CITIZEN_A,
  );
  assert.equal(decision.allowed, true);
  assert.equal(decision.reason, "allowed_assigned_officer");
  assert.equal(
    canAccessComplaint(
      { id: OFFICER_ASSIGNED_ID, role: "officer", isActiveOfficer: true },
      COMPLAINT_OWNED_BY_CITIZEN_A,
    ),
    true,
  );
});

test("6. Unassigned officer accessing another officer's complaint is DENIED", () => {
  const decision = evaluateComplaintAccess(
    { id: OFFICER_OTHER_ID, role: "officer", isActiveOfficer: true },
    COMPLAINT_OWNED_BY_CITIZEN_A,
  );
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, "forbidden");
  assert.equal(
    canAccessComplaint(
      { id: OFFICER_OTHER_ID, role: "officer", isActiveOfficer: true },
      COMPLAINT_OWNED_BY_CITIZEN_A,
    ),
    false,
  );
});

test("Edge case: Deactivated officer assigned to a complaint is DENIED", () => {
  const decision = evaluateComplaintAccess(
    { id: OFFICER_ASSIGNED_ID, role: "officer", isActiveOfficer: false },
    COMPLAINT_OWNED_BY_CITIZEN_A,
  );
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, "forbidden");
});

test("Edge case: Protected /issues/[id] route matcher protects detail pages without blocking /issues", () => {
  assert.equal(isProtectedIssueDetailPath("/issues/2bebcc36-3a8a-441e-b8ca-34361f08957e"), true);
  assert.equal(isProtectedIssueDetailPath("/issues/new"), true);
  assert.equal(isProtectedIssueDetailPath("/issues"), false);
  assert.equal(isProtectedIssueDetailPath("/issues/"), false);
  assert.equal(isProtectedIssueDetailPath("/me"), false);
});
