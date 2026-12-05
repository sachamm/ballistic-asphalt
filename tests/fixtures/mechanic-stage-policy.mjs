// SPDX-License-Identifier: GPL-3.0-only
// Proposed completion accounting, not extra source rules or a payroll scheduler.
// The site identifier "arena" means a duel arena, matching the reviewed locator.
export const MECHANIC_SETTLEMENT_POLICY=Object.freeze({
  input:Object.freeze({actorUuid:"Actor.ABCDEFGHIJKLMN12",level:-1,fundsDollars:"0.25",general:10,specific:7,availableMonths:120,prestige:5,
    clock:Object.freeze({turn:2,phase:3}),
    period:Object.freeze({id:"mechanic-period-a",actorUuid:"Actor.ABCDEFGHIJKLMN12",fromLevel:-1,years:1,site:"arena",work:"full-time",status:"completed",income:"outstanding",levelAward:"outstanding",expenses:"net-unsettled"})}),
  expected:Object.freeze({level:0,fundsDollars:"6000.25",general:10,specific:7,availableMonths:120,prestige:5,
    clock:Object.freeze({turn:2,phase:3}),periodId:"mechanic-period-a",periodStatus:"consumed",income:"settled",levelAward:"settled",expenses:"net-settled",netDollars:"6000"})
});
export const MECHANIC_CASH_CASES=Object.freeze([
  {level:-1,years:1,site:"arena",before:"0.25",after:"6000.25",net:"6000"},
  {level:0,years:2,site:"truck-stop",before:"4.5",after:"16004.5",net:"16000"},
  {level:1,years:3,site:"garage",before:"12345.67",after:"42345.67",net:"30000"},
  {level:2,years:5,site:"garage",before:"0",after:"75000",net:"75000"}
].map(Object.freeze));

// Review means no new intended settlement effect; it does not assert that work
// outside this whole-stage operation earned no wages or has no valid history.
export const MECHANIC_POLICY_REFUSALS=Object.freeze([
  {id:"income-already-paid",periodPatch:{income:"already-paid"},reason:"mechanic-accounting-review"},
  {id:"annual-income-partly-paid",periodPatch:{income:"partly-paid"},reason:"mechanic-accounting-review"},
  {id:"income-uncertain",periodPatch:{income:"uncertain"},reason:"mechanic-accounting-review"},
  {id:"level-already-awarded",periodPatch:{levelAward:"already-awarded"},reason:"mechanic-accounting-review"},
  {id:"level-award-uncertain",periodPatch:{levelAward:"uncertain"},reason:"mechanic-accounting-review"},
  {id:"separate-upkeep-charges",periodPatch:{expenses:"separately-charged"},reason:"mechanic-accounting-review"},
  {id:"gross-income-accounting",periodPatch:{expenses:"gross-accounting"},reason:"mechanic-accounting-review"},
  {id:"wrong-character",periodPatch:{actorUuid:"Actor.QRSTUVWXYZabcd34"},reason:"mechanic-period-review"},
  {id:"wrong-from-level",periodPatch:{fromLevel:0},reason:"mechanic-period-review"},
  {id:"wrong-site",periodPatch:{site:"unreviewed-site"},reason:"mechanic-period-review"},
  {id:"incomplete-period",periodPatch:{status:"in-progress"},reason:"mechanic-period-review"},
  {id:"short-period",periodPatch:{years:0},reason:"mechanic-period-review"},
  {id:"overlong-period",periodPatch:{years:2},reason:"mechanic-period-review"},
  {id:"part-time-period",periodPatch:{work:"part-time"},reason:"mechanic-period-review"},
  {id:"interrupted-period",periodPatch:{work:"interrupted"},reason:"mechanic-period-review"},
  {id:"consumed-period",periodPatch:{status:"consumed"},reason:"mechanic-period-review"},
  {id:"no-period-month-bank-is-not-work",period:null,reason:"mechanic-period-review"},
  {id:"maximum-level-needs-separate-employment",level:3,reason:"mechanic-maximum-level"}
].map(row=>Object.freeze({...row,...(row.periodPatch?{periodPatch:Object.freeze(row.periodPatch)}:{})})));
