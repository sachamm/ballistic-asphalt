// SPDX-License-Identifier: GPL-3.0-only
// One necessary numeric relationship, not a complete collision contract.
export const EXACT_QUANTITY_EXAMPLE=Object.freeze({
  id:"classic-2014.exact-quantity-example.1",profile:"classic-2014",harnessVersion:1,
  source:Object.freeze({publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPage:19,printedPage:19}),
  review:Object.freeze({author:"Codex original rendered-page pass, 2026-12-04",independentChecker:"Independent source-review agent /root/review_motion_oracle, 2026-12-04",status:"selected-numeric-relationship-approved"}),
  input:Object.freeze({base:"14",factorNumerator:"2",factorDenominator:"3"}),
  expected:Object.freeze({numerator:"28",denominator:"3",floor:"9"}),
  limits:"Positive scalar arithmetic demonstration only. No global rounding, negative-damage rule, damage-unit selection, weight precision, lifecycle or complete procedure/profile claim."
});
