import assert from "node:assert/strict";
import test from "node:test";
import {
  activityRows,
  apiPath,
  accessCookie,
  buildXlsx,
  exportScope,
  feedbackRow,
  istDate,
  monthBounds,
  periodRange,
  readCookie,
  reviewRow,
  hashResetCode,
  resetExpiry,
  resetStillValid,
  signJwt,
  overdueTimesheets,
  summaryRow,
  timesheetDetailRow,
  validateTimesheet,
  verifyJwt,
  weeklyLabel,
} from "./pure.js";

test("api path strips the Supabase function prefix", () => {
  assert.equal(apiPath("/functions/v1/api/auth/login"), "/auth/login");
  assert.equal(apiPath("/api/timesheets/my"), "/timesheets/my");
  assert.equal(apiPath("/functions/v1/api"), "/");
  assert.equal(apiPath("/functions/v1/api/"), "/");
});

test("cookie round trip header", () => {
  const header = accessCookie("abc.def", 60);
  assert.equal(readCookie(header, "access_token"), "abc.def");
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=None/);
});

test("IST date and ISO week match the previous Python rules", () => {
  const utc = new Date("2026-10-31T18:30:00.000Z");
  assert.equal(istDate(utc), "2026-11-01");
  assert.equal(weeklyLabel("2026-10-31"), "2026-W44");
  assert.deepEqual(periodRange("week", "2026-10-31"), { s: "2026-10-26", e: "2026-10-31" });
  assert.deepEqual(periodRange("month", "2026-10-31"), { s: "2026-10-01", e: "2026-10-31" });
  assert.deepEqual(monthBounds("2026-02"), { start: "2026-02-01", end: "2026-02-28" });
  assert.equal(periodRange("custom", "2026-10-31", "2026-10-10", "2026-10-01"), null);
});

test("timesheet validation keeps the FastAPI messages", () => {
  assert.equal(
    validateTimesheet({ date: "2026-11-02", status: "present", tasks: [], idle_hours: 0, idle_reason: "", today: "2026-11-01" }),
    "Cannot fill timesheet for a future date",
  );
  assert.equal(
    validateTimesheet({
      date: "2026-11-01",
      status: "present",
      tasks: [{ category: "Core Activity", hours: 20, note: "" }],
      idle_hours: 5,
      idle_reason: "travel",
      today: "2026-11-01",
    }),
    "Total hours (incl. idle) cannot exceed 24 in a day",
  );
  const ok = validateTimesheet({
    date: "2026-11-01",
    status: "present",
    tasks: [
      { category: "Core Activity", hours: 6, note: "" },
      { category: "Other Activities", hours: 0, note: "   " },
    ],
    idle_hours: 1,
    idle_reason: "sick",
    today: "2026-11-01",
  });
  assert.equal(ok.total, 6);
  assert.equal(ok.kept.length, 1);
  const split = validateTimesheet({
    date: "2026-11-01",
    status: "half_day",
    tasks: [
      { category: "Core Activity", hours: 2, note: "standup" },
      { category: "Core Activity", hours: 2, note: "spec" },
    ],
    idle_hours: 0,
    idle_reason: "",
    today: "2026-11-01",
  });
  assert.equal(split.total, 4);
  assert.equal(split.kept.length, 2);
  assert.equal(split.kept[0].note, "standup");
  assert.equal(split.kept[1].note, "spec");
});

test("admin export includes every other active person", () => {
  const users = [
    { id: "a", name: "Admin", reports_to: null },
    { id: "b", name: "Lead", reports_to: "a" },
    { id: "c", name: "IC", reports_to: "b" },
    { id: "d", name: "Peer", reports_to: "a" },
  ];
  assert.deepEqual(exportScope(users, "b", "employee").map((u) => u.id), ["c"]);
  assert.deepEqual(exportScope(users, "a", "admin").map((u) => u.id).sort(), ["b", "c", "d"]);
  const dotted = [
    { id: "mgr", reports_to: null },
    { id: "direct", reports_to: "mgr" },
    { id: "dotted", reports_to: "other", also_reports_to: ["mgr"] },
  ];
  assert.deepEqual(exportScope(dotted, "mgr", "employee").map((u) => u.id).sort(), ["direct", "dotted"]);
});

test("excel rows and workbook contain both sheets", () => {
  const row = timesheetDetailRow({
    user_name: "Sanjay",
    date: "2026-10-31",
    status: "present",
    tasks: [{ category: "Core Activity", hours: 4 }, { category: "Ad-hoc Activity assigned by team", hours: 1.5 }],
    idle_hours: 0.5,
    idle_reason: "",
    total_hours: 5.5,
    achievements: "Shipped",
    approval_status: "pending",
    comments: "",
  });
  assert.equal(row[3], 4);
  assert.equal(row[4], 1.5);
  assert.equal(row[2], "Present");
  assert.match(row[6], /Core Activity: 4h/);
  assert.match(row[6], /Ad-hoc Activity assigned by team: 1.5h/);
  const activities = activityRows([{
    user_name: "Sanjay",
    date: "2026-10-31",
    status: "present",
    approval_status: "pending",
    tasks: [
      { category: "Core Activity", hours: 2, note: "standup" },
      { category: "Core Activity", hours: 2, note: "spec" },
    ],
  }]);
  assert.equal(activities.length, 2);
  assert.equal(activities[0][4], 2);
  assert.equal(activities[1][5], "spec");
  const review = reviewRow({
    user_name: "Sanjay",
    period_type: "weekly",
    period_label: "2026-W44",
    content: "Shipped",
    status: "approved",
    chain: [{ name: "Abhimanyu", action: "approved", comment: "ok" }],
    created_at: "2026-10-31T10:00:00+05:30",
  });
  assert.equal(review[1], "Weekly");
  assert.match(review[5], /Approved by Abhimanyu: ok/);
  const feedback = feedbackRow({
    user_name: "Sanjay",
    subject: "Tools",
    message: "Need access",
    status: "open",
    history: [],
    created_at: "2026-10-31T10:00:00+05:30",
  });
  assert.equal(feedback[1], "Tools");
  assert.equal(feedback[5], "2026-10-31");
  const summary = summaryRow({ id: "u1", name: "Sanjay" }, [
    { user_id: "u1", status: "present", total_hours: 5.5, idle_hours: 0.5 },
    { user_id: "u1", status: "half_day", total_hours: 4, idle_hours: 0 },
    { user_id: "u1", status: "leave", total_hours: 0, idle_hours: 0 },
  ]);
  assert.deepEqual(summary, ["Sanjay", 1, 1, 0, 1, 9.5, 0.5]);
  const bytes = buildXlsx([
    { name: "Timesheets", headers: ["Employee"], rows: [row], widths: [18] },
    { name: "Summary", headers: ["Employee"], rows: [summary], widths: [18] },
  ]);
  const text = new TextDecoder().decode(bytes);
  assert.match(text, /Timesheets/);
  assert.match(text, /Summary/);
  assert.match(text, /FF0F172A/);
  assert.match(text, /Sanjay/);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
});

test("overdue timesheets list only people missing more than 3 working days", () => {
  const today = "2026-11-12";
  const people = [
    { id: "asha", name: "Asha", created_at: "2026-01-01T00:00:00+05:30" },
    { id: "dev", name: "Dev", created_at: "2026-01-01T00:00:00+05:30" },
    { id: "new", name: "New Hire", created_at: "2026-11-11T02:00:00.000Z" },
    { id: "blank", name: "Blank", created_at: "2026-11-06T00:00:00+05:30" },
  ];
  const filled = [
    { user_id: "asha", date: "2026-11-07" },
    { user_id: "dev", date: "2026-11-09" },
    { user_id: "new", date: "2026-11-06" },
  ];
  const alerts = overdueTimesheets(people, filled, today);
  assert.deepEqual(
    alerts.map((alert) => [alert.name, alert.days]),
    [
      ["Blank", ["2026-11-06", "2026-11-07", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"]],
      ["Asha", ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"]],
    ],
  );
});

test("reset codes expire and hash the same code to the same value", async () => {
  const now = Date.parse("2026-12-10T00:00:00.000Z");
  assert.equal(resetExpiry(now, 15), "2026-12-10T00:15:00.000Z");
  assert.equal(resetStillValid("2026-12-10T00:15:00.000Z", null, now), true);
  assert.equal(resetStillValid("2026-12-10T00:15:00.000Z", "2026-12-10T00:01:00.000Z", now), false);
  assert.equal(resetStillValid("2026-12-09T23:59:00.000Z", null, now), false);
  const first = await hashResetCode("123456", "secret");
  const second = await hashResetCode("123456", "secret");
  assert.equal(first, second);
  assert.notEqual(first, await hashResetCode("654321", "secret"));
  assert.equal(first.length, 64);
});

test("jwt expires and rejects a bad signature", async () => {
  const token = await signJwt({ sub: "user-1", exp: Math.floor(Date.now() / 1000) + 60, type: "access" }, "secret");
  const payload = await verifyJwt(token, "secret");
  assert.equal(payload.sub, "user-1");
  await assert.rejects(() => verifyJwt(token, "other"), /invalid/);
  const expired = await signJwt({ sub: "user-1", exp: Math.floor(Date.now() / 1000) - 10, type: "access" }, "secret");
  await assert.rejects(() => verifyJwt(expired, "secret"), /expired/);
});

import { managersAbove, slaAccess, validateSla } from "./pure.js";

const slaPeople = [
  { id: "ceo", reports_to: null, also_reports_to: [] },
  { id: "head", reports_to: "ceo", also_reports_to: [] },
  { id: "lead", reports_to: "head", also_reports_to: [] },
  { id: "dotted", reports_to: "ceo", also_reports_to: [] },
  { id: "emp", reports_to: "lead", also_reports_to: ["dotted"] },
  { id: "peer", reports_to: "lead", also_reports_to: [] },
];

test("managersAbove walks reports_to and also_reports_to", () => {
  assert.deepEqual(managersAbove(slaPeople, "emp").map((u) => u.id).sort(), ["ceo", "dotted", "head", "lead"]);
  assert.deepEqual(managersAbove(slaPeople, "ceo"), []);
});

test("slaAccess lets managers and skip managers edit, the chain view", () => {
  assert.deepEqual(slaAccess(slaPeople, "lead", "employee", "emp"), { view: true, edit: true });
  assert.deepEqual(slaAccess(slaPeople, "dotted", "employee", "emp"), { view: true, edit: true });
  assert.deepEqual(slaAccess(slaPeople, "head", "employee", "emp"), { view: true, edit: true });
  assert.deepEqual(slaAccess(slaPeople, "ceo", "employee", "emp"), { view: true, edit: true });
  assert.deepEqual(slaAccess(slaPeople, "emp", "employee", "emp"), { view: true, edit: false });
  assert.deepEqual(slaAccess(slaPeople, "peer", "employee", "emp"), { view: false, edit: false });
  assert.deepEqual(slaAccess(slaPeople, "ceo", "employee", "lead"), { view: true, edit: true });
  assert.deepEqual(slaAccess(slaPeople, "ceo", "employee", "peer"), { view: true, edit: false });
  assert.deepEqual(slaAccess(slaPeople, "peer", "admin", "emp"), { view: true, edit: true });
});

test("validateSla checks fields", () => {
  assert.equal(validateSla({ title: "x" }), "Give the SLA a title");
  assert.equal(validateSla({ title: "Reply to parents", review_period: "never" }), "Choose a review period");
  assert.deepEqual(validateSla({ title: " Reply to parents ", target: "2 hours" }), {
    title: "Reply to parents",
    description: "",
    target: "2 hours",
    review_period: "monthly",
  });
});

import { leaveBalances, leaveDayCount, leaveWorkingDates, splitLeaveDays, validateLeaveRequest } from "./pure.js";

test("leave working days skip Sundays and holidays, keep Saturdays", () => {
  // 2027-01-24 Sun, 25 Mon, 26 Tue (Republic Day), 27 Wed, 30 Sat
  assert.deepEqual(leaveWorkingDates("2027-01-24", "2027-01-27", ["2027-01-26"]), ["2027-01-25", "2027-01-27"]);
  assert.equal(leaveDayCount({ leave_type: "earned", start_date: "2027-01-30", end_date: "2027-01-31" }, []), 1);
  assert.equal(leaveDayCount({ leave_type: "sick", start_date: "2027-01-25", end_date: "2027-01-25", half_day: true }, []), 0.5);
  assert.equal(leaveDayCount({ leave_type: "maternity", start_date: "2027-01-24", end_date: "2027-01-30" }, []), 7);
});

test("earned leave accrues 1.5 a month and carries at most 10 into the next year", () => {
  const jan = leaveBalances({ opening: { as_of: "2027-01-01", earned: 2, sick: null }, requests: [], asOf: "2027-01-15" });
  assert.deepEqual(jan.earned, { carried_in: 2, accrued: 1.5, taken: 0, booked: 0, available: 3.5 });
  const dec = leaveBalances({ opening: null, requests: [{ leave_type: "earned", start_date: "2027-03-02", status: "approved", paid_days: 3 }], asOf: "2027-12-01" });
  assert.equal(dec.earned.available, 15);
  const next = leaveBalances({ opening: null, requests: [], asOf: "2028-02-10" });
  assert.deepEqual(next.earned, { carried_in: 10, accrued: 3, taken: 0, booked: 0, available: 13 });
  const before = leaveBalances({ opening: null, requests: [], asOf: "2026-12-21" });
  assert.equal(before.earned.available, 0);
});

test("sick leave is 4 a year and pending requests are booked", () => {
  const b = leaveBalances({
    opening: null,
    requests: [
      { leave_type: "sick", start_date: "2027-02-01", status: "approved", paid_days: 1 },
      { leave_type: "sick", start_date: "2027-02-05", status: "pending", paid_days: 0.5 },
      { leave_type: "sick", start_date: "2026-12-01", status: "approved", paid_days: 2 },
      { leave_type: "sick", start_date: "2027-03-01", status: "rejected", paid_days: 2 },
    ],
    asOf: "2027-06-01",
  });
  assert.deepEqual(b.sick, { allowance: 4, taken: 1, booked: 0.5, available: 2.5, expires_on: "2027-12-31" });
  const nextYear = leaveBalances({ opening: null, requests: [{ leave_type: "sick", start_date: "2027-02-01", status: "approved", paid_days: 4 }], asOf: "2028-01-02" });
  assert.equal(nextYear.sick.available, 4);
});

test("days beyond the balance are unpaid", () => {
  const b = leaveBalances({ opening: null, requests: [], asOf: "2027-02-10" });
  assert.deepEqual(splitLeaveDays("earned", 5, b), { paid_days: 3, unpaid_days: 2 });
  assert.deepEqual(splitLeaveDays("sick", 2, b), { paid_days: 2, unpaid_days: 0 });
  assert.deepEqual(splitLeaveDays("maternity", 180, b), { paid_days: 180, unpaid_days: 0 });
});

test("validateLeaveRequest", () => {
  assert.equal(validateLeaveRequest({ leave_type: "x" }, "2027-01-10"), "Choose a leave type");
  assert.equal(validateLeaveRequest({ leave_type: "earned", start_date: "2027-01-05" }, "2027-01-10"), "Earned and maternity leave must be applied for today or a future date");
  assert.equal(validateLeaveRequest({ leave_type: "earned", start_date: "2027-01-12", end_date: "2027-01-13", half_day: true }, "2027-01-10"), "A half day is for one day of earned or sick leave");
  assert.deepEqual(validateLeaveRequest({ leave_type: "sick", start_date: "2027-01-05" }, "2027-01-10"), {
    leave_type: "sick", start_date: "2027-01-05", end_date: "2027-01-05", half_day: false, reason: "",
  });
});
