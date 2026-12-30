"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_PLAN, analyze, sensitivity, validate, allocate,
        SPEND_CATEGORIES, createStore } = require("../lib/fsa");

test("default example: balance, leftover, carryover, forfeiture", () => {
  const r = analyze(DEFAULT_PLAN);
  assert.equal(r.availableBalance, 1400);       // 3000 - 1400 - 200
  assert.equal(r.contributionsRemaining, 750);  // 3000 - 2250
  assert.equal(r.projectedSpend, 360);          // 120 x 3
  assert.equal(r.leftoverAtYearEnd, 1040);
  assert.equal(r.carryover, 600);               // sample cap
  assert.equal(r.forfeited, 440);
  assert.equal(r.status, "at-risk");
});

test("monthly spend needed zeroes the balance", () => {
  const r = analyze(DEFAULT_PLAN);
  assert.equal(r.monthlySpendNeeded, 466.67);
  const zeroed = analyze({ ...DEFAULT_PLAN, expectedMonthlySpend: 466.67 });
  assert.equal(zeroed.forfeited, 0);
});

test("tax savings vs forfeiture net benefit", () => {
  const r = analyze(DEFAULT_PLAN);
  assert.equal(r.taxSavings, 660);   // 22% of 3000
  assert.equal(r.netBenefit, 220);   // 660 - 440
  assert.equal(r.breakEvenForfeiture, 660);
});

test("grace period absorbs spend at current rate", () => {
  const r = analyze({ ...DEFAULT_PLAN, planType: "grace" });
  assert.equal(r.gracePeriodSpend, 240); // 120 x 2 months
  assert.equal(r.forfeited, 800);
  assert.equal(r.carryover, 0);
});

test("neither rule forfeits the whole leftover", () => {
  const r = analyze({ ...DEFAULT_PLAN, planType: "neither" });
  assert.equal(r.forfeited, 1040);
  assert.equal(r.status, "high-forfeiture-risk");
  assert.ok(r.netBenefit < 0);
});

test("carryover cap above leftover forfeits nothing", () => {
  const r = analyze({ ...DEFAULT_PLAN, carryoverLimit: 2000 });
  assert.equal(r.carryover, 1040);
  assert.equal(r.forfeited, 0);
  assert.equal(r.status, "on-track");
  assert.equal(r.score, 100);
});

test("overspending plan caps at balance and reports shortfall", () => {
  const r = analyze({ ...DEFAULT_PLAN, expectedMonthlySpend: 600 });
  assert.equal(r.projectedSpend, 1400);
  assert.equal(r.shortfall, 400); // 1800 wanted - 1400 available
  assert.equal(r.forfeited, 0);
  assert.equal(r.status, "overspending-plan");
});

test("uniform coverage: full election claimable before fully contributed", () => {
  const r = analyze({ ...DEFAULT_PLAN, contributedYtd: 250,
                      claimsReimbursedYtd: 2500, pendingClaims: 0 });
  assert.equal(r.availableBalance, 500);
  assert.equal(r.contributionsRemaining, 2750);
});

test("spend-down plan rows sum exactly to forfeited amount", () => {
  const r = analyze(DEFAULT_PLAN);
  const sum = r.spendDownPlan.reduce((a, x) => a + Math.round(x.amount * 100), 0);
  assert.equal(sum, 44000);
  assert.equal(r.spendDownPlan.length, SPEND_CATEGORIES.length);
});

test("allocate handles zero and odd cents exactly", () => {
  assert.ok(allocate(0, SPEND_CATEGORIES).every(x => x.amount === 0));
  const rows = allocate(101, SPEND_CATEGORIES);
  assert.equal(rows.reduce((a, x) => a + Math.round(x.amount * 100), 0), 101);
});

test("zero months remaining: monthly needed is null, no divide by zero", () => {
  const r = analyze({ ...DEFAULT_PLAN, monthsRemaining: 0 });
  assert.equal(r.monthlySpendNeeded, null);
  assert.equal(r.projectedSpend, 0);
  assert.equal(r.forfeited, 800); // 1400 leftover - 600 carryover
});

test("validation rejects claims above election and bad plan type", () => {
  assert.throws(() => validate({ claimsReimbursedYtd: 2900, pendingClaims: 200 }),
    (e) => Boolean(e.errors && e.errors.claimsReimbursedYtd));
  assert.throws(() => validate({ planType: "rollover" }),
    (e) => Boolean(e.errors && e.errors.planType));
  assert.throws(() => validate({ contributedYtd: 4000 }),
    (e) => Boolean(e.errors && e.errors.contributedYtd));
  assert.throws(() => validate({ monthsRemaining: 13 }),
    (e) => Boolean(e.errors && e.errors.monthsRemaining));
});

test("sensitivity: spending more never increases forfeiture", () => {
  const rows = sensitivity(DEFAULT_PLAN);
  assert.equal(rows.length, 5);
  assert.ok(rows[0].forfeited < 440);
  assert.ok(rows[1].forfeited < 440);
  assert.equal(rows[3].forfeited, 1040); // neither
});

test("scenario store CRUD", () => {
  const store = createStore();
  const item = store.add("Default", DEFAULT_PLAN);
  assert.equal(store.list().length, 1);
  assert.equal(item.analysis.forfeited, 440);
  assert.equal(store.remove(item.id), true);
  assert.equal(store.remove(item.id), false);
  assert.equal(store.list().length, 0);
});

test("actions mention the at-risk amount and next-year election", () => {
  const r = analyze(DEFAULT_PLAN);
  assert.ok(r.actions.some(a => a.includes("$440")));
  assert.ok(r.actions.some(a => a.includes("$2,560")));
});

test("pending claims reserve balance", () => {
  const withPending = analyze(DEFAULT_PLAN);
  const without = analyze({ ...DEFAULT_PLAN, pendingClaims: 0 });
  assert.equal(without.availableBalance - withPending.availableBalance, 200);
});
