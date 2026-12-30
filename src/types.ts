export type PlanType = "carryover" | "grace" | "neither";

export interface FsaPlan {
  annualElection: number;
  contributedYtd: number;
  claimsReimbursedYtd: number;
  pendingClaims: number;
  monthsRemaining: number;
  expectedMonthlySpend: number;
  plannedOneTimeSpend: number;
  planType: PlanType;
  carryoverLimit: number;
  graceMonths: number;
  marginalTaxRatePct: number;
}

export interface SpendDownRow {
  key: string;
  label: string;
  amount: number;
}

export interface FsaAnalysis {
  plan: FsaPlan;
  availableBalance: number;
  contributionsRemaining: number;
  projectedSpend: number;
  leftoverAtYearEnd: number;
  carryover: number;
  gracePeriodSpend: number;
  forfeited: number;
  shortfall: number;
  monthlySpendNeeded: number | null;
  taxSavings: number;
  netBenefit: number;
  breakEvenForfeiture: number;
  forfeiturePctOfElection: number;
  status: string;
  score: number;
  actions: string[];
  spendDownPlan: SpendDownRow[];
}
