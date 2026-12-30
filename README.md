# FSA Spend-Down Planner

A full-stack sample project by **Venkata Lakshmi Kothapalli** (Full Stack Developer, United States · vlakshmik1106@gmail.com).

It answers the year-end Flexible Spending Account question — *"how much of my FSA will I lose, and what should I do about it?"* — under all three plan rules: capped **carryover**, **grace period**, or **neither** (strict use-it-or-lose-it). It projects the leftover at year end, splits it into carryover / grace-period spend / forfeited, compares the forfeiture against the pre-tax savings, and turns the at-risk amount into a concrete category spend-down plan.

> Sample data only. Carryover limits and grace periods here are illustrative inputs, not IRS figures, and this is not benefits or tax advice. No employer or customer data.

## Default example

$3,000 election, $1,400 reimbursed, $200 pending, 3 months left, $120/month expected eligible spend, carryover plan with a sample $600 cap → **$1,400 available balance**, $360 projected spend, **$1,040 leftover**, $600 carries over, **$440 forfeited** (status: at-risk). Spending about **$466.67/month** instead of $120 would reach exactly $0. Tax savings at 22% are $660, so the net benefit is still +$220 — forfeiture would have to pass $660 before the election stopped paying off.

## Features

- Uniform-coverage balance: the full election is claimable from day one, so balance = election − reimbursed − pending (contributions tracked separately)
- Three year-end plan rules side by side: carryover (capped), grace period (spend rate × grace months), neither (all leftover forfeited)
- Monthly spend needed to land on exactly $0, with a null guard at zero months remaining
- Tax savings vs forfeiture: net benefit and the break-even forfeiture amount
- Spend-down plan: the at-risk amount allocated across dental / vision / pharmacy / medical / therapy with largest-remainder rounding so rows sum exactly
- Overspend detection: planned spend above the balance is capped and the out-of-pocket shortfall reported
- Status bands + score (on-track, small-risk, at-risk, high-forfeiture-risk, overspending-plan) and plain-language actions, including a suggested next-year election
- Sensitivity: spend +$100/month, a $500 one-time purchase, switching plan rule, cutting next year's election
- Integer-cents money math, server-side validation with field errors, saved scenarios API
- Accessible form (labels, live region, focus styles, table captions)

## Tech stack

React.js, TypeScript, JavaScript (ES6+), HTML5, CSS3, Node.js REST API, Jest-style tests (run with Node's test runner), Git/GitHub, WCAG accessibility. MySQL/SQL Server would hold saved scenarios in production; this sample keeps them in memory.

## Architecture / flowchart

![Architecture diagram](docs/architecture.svg)

```mermaid
flowchart TD
  A[Accessible form: election, claims, months left, spend rate, plan rule] --> B[POST /api/analyze]
  B --> C[Validate inputs]
  C --> D[Available balance = election - reimbursed - pending]
  D --> E[Projected spend = monthly x months left + one-time, capped at balance]
  E --> F[Leftover = balance - projected spend]
  F --> G{Plan rule}
  G -->|Carryover| H[Carry min leftover, cap; forfeit the rest]
  G -->|Grace| I[Grace spend = rate x grace months; forfeit the rest]
  G -->|Neither| J[Forfeit all leftover]
  H --> K[Tax savings vs forfeiture + net benefit]
  I --> K
  J --> K
  K --> L[Spend-down plan + actions + sensitivity]
```

## How to run

No install step is needed for the demo interface or tests (Node.js only).

```bash
npm test    # run the test suite (16 tests)
npm start   # serve the demo interface
```

Then open **http://localhost:3038** on the same computer where you ran the command (localhost means that computer). `npm start` serves the clickable demo page (`public/index.html`); the React/TypeScript UI in `src/` mirrors it as source only and is not wired to a build tool. Try switching the plan rule to "Neither" — forfeiture jumps from $440 to $1,040. Press Ctrl+C to stop.

## API

- `GET /api/defaults` — default plan inputs
- `POST /api/analyze` — analysis + sensitivity for a plan (400 with field errors on invalid input)
- `GET /api/scenarios` · `POST /api/scenarios` · `DELETE /api/scenarios/:id` — saved scenarios (in memory)

## Honest limits

Sample plan rules (real carryover caps and grace periods vary by employer and year), no dependent-care FSA rules, no run-out period for submitting claims, no substantiation workflow, in-memory scenarios, sample data only.
