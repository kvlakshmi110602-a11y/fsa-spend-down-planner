"use strict";
// FSA Spend-Down Planner core — pure functions, integer cents.
// Sample data only. Plan rules (carryover limit, grace period) are
// illustrative inputs, not IRS figures and not benefits advice.

const PLAN_TYPES = ["carryover", "grace", "neither"];

const DEFAULT_PLAN = {
  annualElection: 3000,        // $ elected for the plan year
  contributedYtd: 2250,        // $ already deducted from paychecks
  claimsReimbursedYtd: 1400,   // $ already paid back
  pendingClaims: 200,          // $ submitted, not yet reimbursed
  monthsRemaining: 3,          // months left in the plan year
  expectedMonthlySpend: 120,   // $/month of eligible spend expected
  plannedOneTimeSpend: 0,      // $ one-off eligible purchase planned
  planType: "carryover",       // carryover | grace | neither
  carryoverLimit: 600,         // sample carryover cap ($)
  graceMonths: 2,              // sample grace-period length (months)
  marginalTaxRatePct: 22,      // for tax-savings estimate
};

// Eligible-spend categories used to allocate an at-risk amount into a
// concrete spend-down plan. Shares sum to 1.
const SPEND_CATEGORIES = [
  { key: "dental", label: "Dental care & orthodontics", share: 0.30 },
  { key: "vision", label: "Vision: glasses, contacts, exams", share: 0.25 },
  { key: "pharmacy", label: "Pharmacy & OTC essentials", share: 0.20 },
  { key: "medical", label: "Medical visits & copays", share: 0.15 },
  { key: "therapy", label: "Therapy & mental-health visits", share: 0.10 },
];

const cents = (dollars) => Math.round(Number(dollars) * 100);
const dollars = (c) => Math.round(c) / 100;

function validate(input = {}) {
  const plan = { ...DEFAULT_PLAN, ...input };
  const errors = {};
  const money = ["annualElection", "contributedYtd", "claimsReimbursedYtd",
    "pendingClaims", "expectedMonthlySpend", "plannedOneTimeSpend", "carryoverLimit"];
  for (const f of money) {
    if (!Number.isFinite(Number(plan[f])) || Number(plan[f]) < 0)
      errors[f] = "Must be a number of $0 or more";
  }
  if (!errors.annualElection && Number(plan.annualElection) <= 0)
    errors.annualElection = "Election must be more than $0";
  if (!errors.contributedYtd && !errors.annualElection &&
      cents(plan.contributedYtd) > cents(plan.annualElection))
    errors.contributedYtd = "Contributions cannot exceed the annual election";
  if (!errors.claimsReimbursedYtd && !errors.annualElection &&
      cents(plan.claimsReimbursedYtd) + cents(plan.pendingClaims || 0) > cents(plan.annualElection))
    errors.claimsReimbursedYtd = "Reimbursed + pending claims cannot exceed the election (uniform coverage caps claims at the election)";
  if (!Number.isInteger(Number(plan.monthsRemaining)) ||
      Number(plan.monthsRemaining) < 0 || Number(plan.monthsRemaining) > 12)
    errors.monthsRemaining = "Must be a whole number of months, 0–12";
  if (!PLAN_TYPES.includes(plan.planType))
    errors.planType = "Must be carryover, grace, or neither";
  if (!Number.isFinite(Number(plan.graceMonths)) ||
      Number(plan.graceMonths) < 0 || Number(plan.graceMonths) > 6)
    errors.graceMonths = "Must be 0–6 months";
  if (!Number.isFinite(Number(plan.marginalTaxRatePct)) ||
      Number(plan.marginalTaxRatePct) < 0 || Number(plan.marginalTaxRatePct) > 60)
    errors.marginalTaxRatePct = "Must be 0–60%";
  if (Object.keys(errors).length) {
    const err = new Error("Validation failed");
    err.errors = errors;
    throw err;
  }
  // Normalize numerics
  for (const f of [...money, "monthsRemaining", "graceMonths", "marginalTaxRatePct"])
    plan[f] = Number(plan[f]);
  return plan;
}

function analyze(input = {}) {
  const p = validate(input);
  const election = cents(p.annualElection);
  const contributed = cents(p.contributedYtd);
  const reimbursed = cents(p.claimsReimbursedYtd);
  const pending = cents(p.pendingClaims);

  // Health FSA "uniform coverage": the full election is available for
  // claims from day one, even before it is fully contributed.
  const availableBalance = election - reimbursed - pending;
  const contributionsRemaining = election - contributed;

  const projectedSpend = Math.min(
    availableBalance,
    cents(p.expectedMonthlySpend) * p.monthsRemaining + cents(p.plannedOneTimeSpend)
  );
  const wantedSpend = cents(p.expectedMonthlySpend) * p.monthsRemaining +
    cents(p.plannedOneTimeSpend);
  const shortfall = Math.max(0, wantedSpend - availableBalance);
  const leftover = availableBalance - projectedSpend;

  // Year-end fate of the leftover depends on the plan rule.
  let carryover = 0, graceSpend = 0, forfeited = 0;
  if (p.planType === "carryover") {
    carryover = Math.min(leftover, cents(p.carryoverLimit));
    forfeited = leftover - carryover;
  } else if (p.planType === "grace") {
    graceSpend = Math.min(leftover, cents(p.expectedMonthlySpend) * p.graceMonths);
    forfeited = leftover - graceSpend;
  } else {
    forfeited = leftover;
  }

  // Spend rate needed to reach exactly $0 by year end.
  const monthlySpendNeeded = p.monthsRemaining > 0
    ? Math.ceil(availableBalance / p.monthsRemaining) : null;

  // Pre-tax savings vs forfeiture: the election only pays off while
  // forfeiture stays below the tax saved.
  const taxSavings = Math.round(election * p.marginalTaxRatePct / 100);
  const netBenefit = taxSavings - forfeited;
  const breakEvenForfeiture = taxSavings;

  // Allocate the at-risk (forfeited) amount across eligible categories
  // with largest-remainder rounding so rows sum exactly.
  const spendDownPlan = allocate(forfeited, SPEND_CATEGORIES);

  const forfeitureRatio = election > 0 ? forfeited / election : 0;
  let status, score;
  if (shortfall > 0) { status = "overspending-plan"; score = 85; }
  else if (forfeited === 0) { status = "on-track"; score = 100; }
  else if (forfeitureRatio <= 0.05) { status = "small-risk"; score = 85; }
  else if (forfeitureRatio <= 0.15) { status = "at-risk"; score = 62; }
  else { status = "high-forfeiture-risk"; score = 40; }
  if (netBenefit < 0) score = Math.min(score, 30);

  const actions = [];
  if (forfeited > 0) {
    actions.push(`Spend or claim $${dollars(forfeited).toLocaleString()} more in eligible expenses before year end to avoid forfeiture.`);
    if (monthlySpendNeeded !== null)
      actions.push(`That means about $${dollars(monthlySpendNeeded).toLocaleString()}/month of eligible spend for the remaining ${p.monthsRemaining} month(s), vs $${p.expectedMonthlySpend.toLocaleString()}/month expected.`);
    actions.push(`Next year, consider electing about $${dollars(Math.max(0, election - forfeited)).toLocaleString()} instead of $${p.annualElection.toLocaleString()} if your spending pattern repeats.`);
  }
  if (p.planType === "carryover" && carryover > 0)
    actions.push(`$${dollars(carryover).toLocaleString()} can carry into next year under the sample $${p.carryoverLimit.toLocaleString()} cap — it is not lost.`);
  if (p.planType === "grace" && graceSpend > 0)
    actions.push(`The sample ${p.graceMonths}-month grace period absorbs $${dollars(graceSpend).toLocaleString()} at your current spend rate.`);
  if (shortfall > 0)
    actions.push(`Planned spend exceeds the remaining balance by $${dollars(shortfall).toLocaleString()}; claims are capped at the election, so $${dollars(shortfall).toLocaleString()} would be out of pocket.`);
  if (pending > 0)
    actions.push(`$${p.pendingClaims.toLocaleString()} of pending claims is already reserved against the balance — keep the receipts/documentation handy.`);
  if (!actions.length)
    actions.push("On track: projected spend uses the full election with nothing forfeited.");

  return {
    plan: p,
    availableBalance: dollars(availableBalance),
    contributionsRemaining: dollars(contributionsRemaining),
    projectedSpend: dollars(projectedSpend),
    leftoverAtYearEnd: dollars(leftover),
    carryover: dollars(carryover),
    gracePeriodSpend: dollars(graceSpend),
    forfeited: dollars(forfeited),
    shortfall: dollars(shortfall),
    monthlySpendNeeded: monthlySpendNeeded === null ? null : dollars(monthlySpendNeeded),
    taxSavings: dollars(taxSavings),
    netBenefit: dollars(netBenefit),
    breakEvenForfeiture: dollars(breakEvenForfeiture),
    forfeiturePctOfElection: Math.round(forfeitureRatio * 1000) / 10,
    status, score, actions, spendDownPlan,
  };
}

// Largest-remainder allocation of integer cents across weighted shares.
function allocate(totalCents, categories) {
  if (totalCents <= 0)
    return categories.map(c => ({ key: c.key, label: c.label, amount: 0 }));
  const raw = categories.map(c => totalCents * c.share);
  const floors = raw.map(Math.floor);
  let remainder = totalCents - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - floors[i], i])
    .sort((a, b) => b[0] - a[0]).map(([, i]) => i);
  for (const i of order) { if (remainder <= 0) break; floors[i] += 1; remainder -= 1; }
  return categories.map((c, i) => ({ key: c.key, label: c.label, amount: dollars(floors[i]) }));
}

function sensitivity(input = {}) {
  const base = validate(input);
  const variants = [
    ["Spend +$100/month", { expectedMonthlySpend: base.expectedMonthlySpend + 100 }],
    ["One-time $500 eligible purchase", { plannedOneTimeSpend: base.plannedOneTimeSpend + 500 }],
    ["Plan rule: grace period instead", { planType: base.planType === "grace" ? "carryover" : "grace" }],
    ["Plan rule: neither (strict use-it-or-lose-it)", { planType: "neither" }],
    ["Next-year election cut by forfeited amount", null], // filled below
  ];
  const baseResult = analyze(base);
  variants[4][1] = {
    annualElection: Math.max(100, base.annualElection - baseResult.forfeited),
    contributedYtd: Math.min(base.contributedYtd,
      Math.max(100, base.annualElection - baseResult.forfeited)),
    claimsReimbursedYtd: Math.min(base.claimsReimbursedYtd,
      Math.max(0, Math.max(100, base.annualElection - baseResult.forfeited) - base.pendingClaims)),
  };
  return variants.map(([label, patch]) => {
    const r = analyze({ ...base, ...patch });
    return { label, forfeited: r.forfeited, netBenefit: r.netBenefit,
             status: r.status, score: r.score };
  });
}

function createStore() {
  let nextId = 1;
  const items = [];
  return {
    list: () => items.slice(),
    add(name, plan) {
      const item = { id: nextId++, name: String(name || `Scenario ${nextId}`),
                     analysis: analyze(plan || {}) };
      items.push(item);
      return item;
    },
    remove(id) {
      const i = items.findIndex(x => x.id === Number(id));
      if (i < 0) return false;
      items.splice(i, 1);
      return true;
    },
  };
}

module.exports = { DEFAULT_PLAN, PLAN_TYPES, SPEND_CATEGORIES,
                   validate, analyze, sensitivity, allocate, createStore };
