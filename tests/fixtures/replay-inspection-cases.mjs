// SPDX-License-Identifier: GPL-3.0-only
// Literal transport-state expectations, specified before the inspector.
// These are synthetic persistence cases, not source-derived game outcomes.
export const inspectionJournal={status:"recovery-required",plan:{
  version:1,id:"inspection-probe",profile:"legacy-alpha-unverified",
  initial:{actor:{spent:0},token:{x:100},unused:{untouched:true}},
  effects:[
    {id:"inspection-probe:0",target:"actor",before:{spent:0},after:{spent:1}},
    {id:"inspection-probe:1",target:"token",before:{x:100},after:{x:200}},
    {id:"inspection-probe:2",target:"actor",before:{spent:1},after:{spent:2}}
  ],random:[],result:"Synthetic absolute effects only"
}};
export const inspectionPrefixes=[
  {records:{actor:{value:{spent:0},receipts:[]},token:{value:{x:100},receipts:[]}},expected:{status:"ready",acknowledged:0,total:3,reason:null}},
  {records:{actor:{value:{spent:1},receipts:["inspection-probe:0"]},token:{value:{x:100},receipts:[]}},expected:{status:"partial",acknowledged:1,total:3,reason:null}},
  {records:{actor:{value:{spent:1},receipts:["inspection-probe:0"]},token:{value:{x:200},receipts:["inspection-probe:1"]}},expected:{status:"partial",acknowledged:2,total:3,reason:null}},
  {records:{actor:{value:{spent:2},receipts:["inspection-probe:0","inspection-probe:2"]},token:{value:{x:200},receipts:["inspection-probe:1"]}},expected:{status:"applied",acknowledged:3,total:3,reason:null}}
];
