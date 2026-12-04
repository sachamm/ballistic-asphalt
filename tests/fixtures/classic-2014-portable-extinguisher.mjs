// SPDX-License-Identifier: GPL-3.0-only
// Original selected numeric expectations, independent of the implementation.
export const PORTABLE_EXTINGUISHER_ORACLE={
  id:"classic-2014.portable-extinguisher-fire-source.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,
  procedures:["equipment.fire-extinguishers"],
  source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[46],printedPages:[46]},
  initial:{dieSides:6,uses:20,targetBurning:true},
  review:{author:"Codex original-page pass, 2026-12-04",independentChecker:"Independent source-review agent /root/review_motion_oracle, 2026-12-04",status:"bounded-twelve-fire-source-outcomes-approved"},
  limits:"Selected die/category outcomes only. The special category is a gas-burner fire, not gasoline propulsion generally. Explicit category admission and rejecting legacy fuel labels are implementation policy. Range, action timing, interruptions, fuel/source identification, durable writes, historical outcomes and the complete equipment procedure remain separate."
};
export const PORTABLE_EXTINGUISHER_CASES=[
  {fireType:"standard",die:1,success:true},
  {fireType:"standard",die:2,success:true},
  {fireType:"standard",die:3,success:false},
  {fireType:"standard",die:4,success:false},
  {fireType:"standard",die:5,success:false},
  {fireType:"standard",die:6,success:false},
  {fireType:"gas-burner",die:1,success:true},
  {fireType:"gas-burner",die:2,success:false},
  {fireType:"gas-burner",die:3,success:false},
  {fireType:"gas-burner",die:4,success:false},
  {fireType:"gas-burner",die:5,success:false},
  {fireType:"gas-burner",die:6,success:false}
];
