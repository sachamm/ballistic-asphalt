// SPDX-License-Identifier: GPL-3.0-only
// Written before the candidate. Scheduling expectations, not a persistence oracle.
export const LOCAL_DRAIN_CASES=Object.freeze([
  {id:"empty",pending:[],acknowledged:[],uncertain:[]},
  {id:"one-success",pending:["a"],acknowledged:["a"],uncertain:[]},
  {id:"one-rejection",pending:["a"],acknowledged:[],uncertain:["a"]},
  {id:"mixed",pending:["a","b","c"],acknowledged:["a","c"],uncertain:["b"]},
  {id:"all-rejected",pending:["a","b"],acknowledged:[],uncertain:["a","b"]}
].map(row=>Object.freeze({id:row.id,pending:Object.freeze(row.pending),acknowledged:Object.freeze(row.acknowledged),uncertain:Object.freeze(row.uncertain)})));
