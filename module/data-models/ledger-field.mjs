// SPDX-License-Identifier: GPL-3.0-only
// The keyed funds ledger (issue #141). A plain ObjectField casts a malformed
// stored value to {}, which would silently drop the ledger history and expose
// the opening base as spendable. This field keeps any stored value as it is,
// so fundsBalance refuses a malformed ledger, and keeps ObjectField's per-key
// merge for well-formed ledgers so concurrent transactions do not overwrite
// each other. A patch never merges into, or replaces, a malformed ledger.
// Replacing the whole record (Import Data, or a copied vehicle's service
// started empty) is not a patch: the core hands this field a new, empty parent
// and the ledger wrapped in ForcedReplacement. A well-formed ledger is taken
// as given there; the record locks decide who may replace the record.
const {AnyField,ObjectField}=foundry.data.fields;
const plain=value=>value!==null&&typeof value==="object"&&[Object.prototype,null].includes(Object.getPrototypeOf(value));

export class RawLedgerField extends AnyField {
  _updateDiff(key,value,options,state) {
    const {ForcedReplacement,DataFieldOperator}=foundry.data.operators;
    if(value instanceof ForcedReplacement&&!Object.hasOwn(state.source,key)&&plain(DataFieldOperator.get(value)))return super._updateDiff(key,value,options,state);
    if(!plain(state.source[key]))throw new Error("The funds ledger is malformed; review it before changing funds.");
    if(plain(value))return ObjectField.prototype._updateDiff.call(this,key,value,options,state);
    throw new Error("Funds ledger entries change only through their own keys.");
  }
}
