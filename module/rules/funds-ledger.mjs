// SPDX-License-Identifier: GPL-3.0-only
// Keyed funds ledger (issue #141). A funds record (a vehicle's service record or
// a character's campaign record) holds an opening `fundsBase` and a `ledger`
// object keyed by transaction id. Each change adds one entry under its own key
// and never rewrites a shared total, so overlapping writers cannot overwrite each
// other and rewriting a known transaction id is a no-op. The balance is always
// derived here; nothing stores it.

export const FUNDS_LEDGER_VERSION=1;
// Ledger keys become Foundry update paths, so they must not contain dots.
const TX_ID=/^[A-Za-z0-9_-]{1,64}$/;
// Cancels binary floating error from summing cent amounts while keeping the
// sub-cent precision a legacy opening balance may carry.
const settle=value=>Math.round(value*1e6)/1e6||0;

export class FundsRefusal extends Error {
  constructor(message,code) {super(message);this.name="FundsRefusal";this.code=code;}
}

function finiteNumber(value,name) {
  if(typeof value!=="number"||!Number.isFinite(value))throw new FundsRefusal(`${name} must be a finite number.`,"funds-invalid");
  return value;
}

export function validTransactionId(txId) {
  if(typeof txId!=="string"||!TX_ID.test(txId)||["__proto__","constructor","prototype"].includes(txId))throw new FundsRefusal("A funds transaction id must be 1-64 letters, digits, hyphens or underscores.","funds-invalid-id");
  return txId;
}

// The opening base. Before migration (no ledgerVersion) the legacy `funds`
// total is the base, which is exactly what the migration writes, so an
// unmigrated record reads the same balance before and after migration.
export function fundsBase(record) {
  if(!record)return 0;
  const migrated=(record.ledgerVersion??0)>=FUNDS_LEDGER_VERSION;
  const base=migrated?record.fundsBase:(record.fundsBase??record.funds);
  return base===undefined||base===null?0:finiteNumber(base,"The opening funds balance");
}

export function ledgerEntries(record) {
  const ledger=record?.ledger;
  if(ledger===undefined)return [];
  if(ledger===null||typeof ledger!=="object"||Array.isArray(ledger))throw new FundsRefusal("The funds ledger is malformed; review it before changing funds.","funds-malformed");
  // Key order fixes the summation order, so every client derives the same value.
  return Object.keys(ledger).sort().map(txId=>{
    const entry=ledger[txId];
    if(!entry||typeof entry!=="object")throw new FundsRefusal(`Funds ledger entry ${txId} is malformed.`,"funds-malformed");
    finiteNumber(entry.delta,`Funds ledger entry ${txId}`);
    return [txId,entry];
  });
}

// The one derived balance every reader uses: base plus the sum of deltas.
export function fundsBalance(record) {
  return settle(ledgerEntries(record).reduce((sum,[,entry])=>sum+entry.delta,fundsBase(record)));
}

// Version-gated, idempotent source migration. Moves a legacy `funds` total into
// the opening base, leaving the balance unchanged. Entries already present are
// kept. A migrated record is returned untouched. Mutates and returns `record`,
// which suits a DataModel migrateData hook.
export function migrateFundsRecord(record) {
  if(!record||typeof record!=="object"||Array.isArray(record))return record;
  if((record.ledgerVersion??0)>=FUNDS_LEDGER_VERSION)return record;
  const base=record.fundsBase??record.funds;
  record.fundsBase=typeof base==="number"&&Number.isFinite(base)?base:0;
  // Only an absent ledger is created; a present malformed one is kept for
  // review, and fundsBalance refuses it rather than treating it as empty.
  if(record.ledger===undefined)record.ledger={};
  delete record.funds;
  record.ledgerVersion=FUNDS_LEDGER_VERSION;
  return record;
}

// A copy of a funds record without its funds fields, for services that write
// the whole record object: the ledger is written only through its own keys.
export function withoutFunds(record) {
  const copy={...record};
  for(const key of ["funds","fundsBase","ledger","ledgerVersion"])delete copy[key];
  return copy;
}

// Plans one transaction against a record. `insufficient` is the caller's exact
// refusal text for a debit the balance cannot cover. Returns {duplicate:true}
// when the same transaction is already recorded, so a retry charges once.
export function planFundsTransaction(record,{txId,delta,kind,label="",at=null},insufficient="Insufficient funds.") {
  validTransactionId(txId);finiteNumber(delta,"A funds change");if(delta===0)delta=0;
  if(typeof kind!=="string"||!kind)throw new FundsRefusal("A funds change needs a kind.","funds-invalid");
  const balance=fundsBalance(record),existing=record?.ledger&&Object.hasOwn(record.ledger,txId)?record.ledger[txId]:undefined;
  if(existing) {
    if(existing.delta!==delta||existing.kind!==kind)throw new FundsRefusal(`Funds transaction ${txId} is already recorded with a different amount or kind.`,"funds-conflict");
    return {duplicate:true,txId,entry:existing,before:balance,after:balance};
  }
  const after=settle(balance+delta);
  if(delta<0&&after<0)throw new FundsRefusal(insufficient,"funds-insufficient");
  const entry={delta,kind,label:String(label??""),at};
  return {duplicate:false,txId,entry,before:balance,after};
}
