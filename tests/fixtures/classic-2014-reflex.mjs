// SPDX-License-Identifier: GPL-3.0-only
// Original numeric cases prepared from the selected source before trace changes.
export const REFLEX_ORACLE={id:"classic-2014.reflex.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[8,9],printedPages:[8,9]},review:{author:"Codex rendered-page pass, 2026-12-03",independentChecker:"Independent source-review agent, 2026-12-03",status:"bounded-source-approved"},limits:"Selected positive skill-modified die totals and handling-class bonuses only. Timing choice belongs to the entitled driver; default ordering, optional alternating increments, raw-versus-adjusted comparison, exact ties, driver replacement, family/personal penalties and full movement workflow require separate contracts."};
// Die, skill modifier, adjusted total, handling-class bonus.
export const REFLEX_CONTRACT={procedure:"handling.reflex-result",units:{die:"d6 pips",modifier:"additive skill steps",handlingBonus:"handling-class points"},randomness:{name:"encounter.reflex",formula:"1d6",domain:[1,2,3,4,5,6]},choices:[],timing:"Existing available-driver reflex check at encounter start, before applying its handling bonus",authority:"The active GM resolves the current alpha command; equal-speed timing rights are outside this numeric fixture",hiddenInputs:[],geometry:"not applicable"};
export const REFLEX_CASES=[
  [1,0,1,0],[2,0,2,0],[3,0,3,0],[4,0,4,0],[5,0,5,1],[6,0,6,2],
  [1,1,2,0],[2,1,3,0],[3,1,4,0],[4,1,5,1],[5,1,6,2],[6,1,7,2],
  [1,2,3,0],[2,2,4,0],[3,2,5,1],[4,2,6,2],[5,2,7,2],[6,2,8,2]
];
