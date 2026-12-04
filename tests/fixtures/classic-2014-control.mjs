// SPDX-License-Identifier: GPL-3.0-only
// Author-entered necessary numeric outcomes from rendered Classic p. 10.
// Columns run handling +7 through -6; 0 = safe, 7 = unavoidable loss.
export const CONTROL_ORACLE={id:"classic-2014.control.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,procedures:["handling.control-threshold","handling.crash-speed-modifier"],source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[10],printedPages:[10]},review:{author:"Codex rendered-page pass, 2026-12-03",independentChecker:"Independent Codex review agent /root/review_motion_oracle, 2026-12-03",status:"printed-cells-approved"},limits:"Printed speed bands and handling columns only; gaps between printed bands, zero/below-five speed and extra handling values are separate interpretation domains."};
// Lower mph, upper mph, crash additive modifier, complete target row.
export const CONTROL_ROWS=[
  [5,10,-3,[0,0,0,0,0,0,0,0,0,0,0,0,0,2]],
  [15,20,-2,[0,0,0,0,0,0,0,0,0,0,0,0,2,3]],
  [25,30,-1,[0,0,0,0,0,0,0,0,0,0,0,0,2,4]],
  [35,40,0,[0,0,0,0,0,0,0,0,0,0,0,2,3,4]],
  [45,50,1,[0,0,0,0,0,0,0,0,0,0,2,3,4,5]],
  [55,60,1,[0,0,0,0,0,0,0,0,0,2,3,4,4,5]],
  [65,70,2,[0,0,0,0,0,0,0,0,0,2,3,4,5,6]],
  [75,80,2,[0,0,0,0,0,0,0,0,0,3,4,5,5,6]],
  [85,90,2,[0,0,0,0,0,0,0,0,2,3,5,5,6,7]],
  [95,100,3,[0,0,0,0,0,0,0,0,2,4,5,6,6,7]],
  [105,110,3,[0,0,0,0,0,0,0,0,3,4,6,6,7,7]],
  [115,120,3,[0,0,0,0,0,0,0,2,3,5,6,7,7,7]],
  [125,130,4,[0,0,0,0,0,0,0,2,4,5,6,7,7,7]],
  [135,140,4,[0,0,0,0,0,0,0,3,4,6,7,7,7,7]],
  [145,150,4,[0,0,0,0,0,0,2,3,5,6,7,7,7,7]],
  [155,160,5,[0,0,0,0,0,0,2,4,5,6,7,7,7,7]],
  [165,170,5,[0,0,0,0,0,0,3,4,6,7,7,7,7,7]],
  [175,180,5,[0,0,0,0,0,2,3,5,6,7,7,7,7,7]],
  [185,190,6,[0,0,0,0,0,2,4,5,6,7,7,7,7,7]],
  [195,200,6,[0,0,0,0,0,3,4,6,7,7,7,7,7,7]],
  [205,210,6,[0,0,0,0,2,3,5,6,7,7,7,7,7,7]],
  [215,220,7,[0,0,0,0,2,4,5,6,7,7,7,7,7,7]],
  [225,230,7,[0,0,0,0,3,4,6,7,7,7,7,7,7,7]],
  [235,240,7,[0,0,0,2,3,5,6,7,7,7,7,7,7,7]],
  [245,250,8,[0,0,0,2,4,5,6,7,7,7,7,7,7,7]],
  [255,260,8,[0,0,2,3,4,6,7,7,7,7,7,7,7,7]],
  [265,270,8,[0,0,2,3,5,6,7,7,7,7,7,7,7,7]],
  [275,280,9,[0,2,3,4,5,6,7,7,7,7,7,7,7,7]],
  [285,290,9,[0,2,3,4,6,7,7,7,7,7,7,7,7,7]],
  [295,300,9,[0,3,4,5,6,7,7,7,7,7,7,7,7,7]]
];
