import React from "react";
import FsaSpendDownPlanner from "./components/FsaSpendDownPlanner";

export default function App(): JSX.Element {
  return (
    <main>
      <h1>FSA Spend-Down Planner</h1>
      <p>
        Sample-data project by Venkata Lakshmi Kothapalli, Full Stack
        Developer (United States). Plan rules are illustrative inputs, not
        IRS figures and not benefits advice.
      </p>
      <FsaSpendDownPlanner />
    </main>
  );
}
