// SPDX-License-Identifier: GPL-3.0-only
// Proposed application accounting/admission, not additional source-rule outcomes.
// Dollar strings keep decimal expectations exact pending representation selection.
export const ACQUISITION_SETTLEMENT_POLICY=Object.freeze({
  id:"completed-training-and-unsettled-costs",
  input:Object.freeze({skill:"handgunner",level:-1,general:10,specific:4,generalSpent:6,specificSpent:4,fundsDollars:"1500.25",availableMonths:12,
    training:Object.freeze({id:"completed-training-a",skill:"handgunner",months:3,status:"completed",money:"outstanding",points:"outstanding"})}),
  expected:Object.freeze({level:0,general:4,specific:0,fundsDollars:"500.25",availableMonths:12,trainingId:"completed-training-a",trainingStatus:"consumed",acquisitionDollars:"1000",pointsSpent:10})
});

// Each row overrides the valid input above. Earlier fee/point settlement is a
// review boundary even if current funds are zero; never charge either twice.
export const ACQUISITION_POLICY_REFUSALS=Object.freeze([
  {id:"fee-already-paid",trainingPatch:{money:"already-paid"},fundsDollars:"0",reason:"acquisition-settlement-review"},
  {id:"points-already-paid",trainingPatch:{points:"already-paid"},fundsDollars:"0",reason:"acquisition-settlement-review"},
  {id:"both-already-paid",trainingPatch:{money:"already-paid",points:"already-paid"},fundsDollars:"0",reason:"acquisition-settlement-review"},
  {id:"partly-paid-fee",trainingPatch:{money:"partly-paid"},reason:"acquisition-settlement-review"},
  {id:"partly-paid-points",trainingPatch:{points:"partly-paid"},reason:"acquisition-settlement-review"},
  {id:"uncertain-fee",trainingPatch:{money:"uncertain"},reason:"acquisition-settlement-review"},
  {id:"uncertain-points",trainingPatch:{points:"uncertain"},reason:"acquisition-settlement-review"},
  {id:"missing-completion",training:null,reason:"training-review-required"},
  {id:"unrelated-skill",trainingPatch:{skill:"fastTalk"},reason:"training-review-required"},
  {id:"incomplete-training",trainingPatch:{status:"in-progress"},reason:"training-review-required"},
  {id:"insufficient-training",trainingPatch:{months:2},reason:"training-review-required"},
  {id:"completion-already-consumed",trainingPatch:{status:"consumed"},reason:"training-review-required"},
  {id:"missing-funds",fundsDollars:"999.99",reason:"insufficient-acquisition-funds"}
].map(row=>Object.freeze({...row,...(row.trainingPatch?{trainingPatch:Object.freeze(row.trainingPatch)}:{})})));
