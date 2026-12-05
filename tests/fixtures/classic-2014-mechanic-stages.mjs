// SPDX-License-Identifier: GPL-3.0-only
// Prepared original numeric expectations from rendered pages before a new planner.
export const MECHANIC_STAGE_ORACLE=Object.freeze({
  id:"classic-2014.mechanic-stage-settlement.candidate.1",
  classification:"source-derived-candidate",
  source:Object.freeze({publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:Object.freeze([38,39,41,42]),printedPages:Object.freeze([38,39,41,42])}),
  contract:"docs/contracts/mechanic-stage-settlement.md",
  review:"prepared-for-independent-source-check",
  limits:"One completed full-time next-level stage only, not initial creation, repair rolls, partial work/payroll, continuing employment, authenticated accounting, runtime workflow or profile approval."
});
// From level, next level, ADDITIONAL years, annual net dollars, full-stage net
// dollars. -1 is the model's untrained sentinel, not a printed negative level.
// Multi-year totals are multiplication of printed annual rates, not lump-sum rows.
export const MECHANIC_STAGES=Object.freeze([
  [-1,0,1,6000,6000],
  [0,1,2,8000,16000],
  [1,2,3,10000,30000],
  [2,3,5,15000,75000]
].map(Object.freeze));
export const MECHANIC_STAGE_INVARIANTS=Object.freeze({generalPointsSpent:0,specificPointsSpent:0,ordinaryAcquisitionDollars:0,learningDice:0,maximumLevel:3,continuingEmploymentAtMaximumIsSeparate:true,netAmountsAlreadyCoverLivingExpenses:true});
