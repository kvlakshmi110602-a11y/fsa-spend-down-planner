import React, { useState } from "react";
import type { FsaAnalysis, FsaPlan } from "../types";

// React/TypeScript source mirroring the demo page in public/index.html.
// It is not wired to a build tool; `npm start` serves the demo page,
// which calls the same Node.js REST API this component would call.
const DEFAULTS: FsaPlan = {
  annualElection: 3000,
  contributedYtd: 2250,
  claimsReimbursedYtd: 1400,
  pendingClaims: 200,
  monthsRemaining: 3,
  expectedMonthlySpend: 120,
  plannedOneTimeSpend: 0,
  planType: "carryover",
  carryoverLimit: 600,
  graceMonths: 2,
  marginalTaxRatePct: 22,
};

const money = (n: number): string =>
  "$" + n.toLocaleString(undefined, { minimumFractionDigits: 2 });

export default function FsaSpendDownPlanner(): JSX.Element {
  const [plan, setPlan] = useState<FsaPlan>(DEFAULTS);
  const [result, setResult] = useState<FsaAnalysis | null>(null);
  const [error, setError] = useState<string>("");

  const set = (field: keyof FsaPlan) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setPlan({ ...plan, [field]: field === "planType" ? e.target.value : Number(e.target.value) });

  async function analyze(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(plan),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(Object.entries(data.fields ?? {}).map(([k, v]) => `${k}: ${v}`).join("; "));
      return;
    }
    setResult(data.analysis as FsaAnalysis);
  }

  return (
    <section>
      <form onSubmit={analyze}>
        <label>Annual election ($)
          <input type="number" value={plan.annualElection} onChange={set("annualElection")} /></label>
        <label>Contributed year-to-date ($)
          <input type="number" value={plan.contributedYtd} onChange={set("contributedYtd")} /></label>
        <label>Claims reimbursed year-to-date ($)
          <input type="number" value={plan.claimsReimbursedYtd} onChange={set("claimsReimbursedYtd")} /></label>
        <label>Pending claims ($)
          <input type="number" value={plan.pendingClaims} onChange={set("pendingClaims")} /></label>
        <label>Months remaining
          <input type="number" min={0} max={12} value={plan.monthsRemaining} onChange={set("monthsRemaining")} /></label>
        <label>Expected eligible spend per month ($)
          <input type="number" value={plan.expectedMonthlySpend} onChange={set("expectedMonthlySpend")} /></label>
        <label>Planned one-time eligible purchase ($)
          <input type="number" value={plan.plannedOneTimeSpend} onChange={set("plannedOneTimeSpend")} /></label>
        <label>Plan year-end rule
          <select value={plan.planType} onChange={set("planType")}>
            <option value="carryover">Carryover (capped)</option>
            <option value="grace">Grace period</option>
            <option value="neither">Neither — strict use-it-or-lose-it</option>
          </select></label>
        <label>Sample carryover limit ($)
          <input type="number" value={plan.carryoverLimit} onChange={set("carryoverLimit")} /></label>
        <label>Sample grace period (months)
          <input type="number" value={plan.graceMonths} onChange={set("graceMonths")} /></label>
        <label>Marginal tax rate (%)
          <input type="number" value={plan.marginalTaxRatePct} onChange={set("marginalTaxRatePct")} /></label>
        <button type="submit">Analyze spend-down</button>
      </form>
      <div aria-live="polite">
        {error && <p><strong>Please fix:</strong> {error}</p>}
        {result && (
          <div>
            <h2>Result: {result.status} (score {result.score}/100)</h2>
            <table>
              <caption>FSA spend-down summary (sample data)</caption>
              <tbody>
                <tr><th>Available balance</th><td>{money(result.availableBalance)}</td></tr>
                <tr><th>Projected spend to year end</th><td>{money(result.projectedSpend)}</td></tr>
                <tr><th>Leftover at year end</th><td>{money(result.leftoverAtYearEnd)}</td></tr>
                <tr><th>Carryover</th><td>{money(result.carryover)}</td></tr>
                <tr><th>Forfeited</th><td>{money(result.forfeited)}</td></tr>
                <tr><th>Monthly spend needed to reach $0</th>
                  <td>{result.monthlySpendNeeded === null ? "—" : money(result.monthlySpendNeeded)}</td></tr>
                <tr><th>Tax savings (net of forfeiture)</th>
                  <td>{money(result.taxSavings)} ({money(result.netBenefit)})</td></tr>
              </tbody>
            </table>
            <h3>Spend-down plan for the at-risk amount</h3>
            <ul>
              {result.spendDownPlan.map((r) => (
                <li key={r.key}>{r.label}: {money(r.amount)}</li>
              ))}
            </ul>
            <h3>Actions</h3>
            <ul>{result.actions.map((a) => <li key={a}>{a}</li>)}</ul>
          </div>
        )}
      </div>
    </section>
  );
}
