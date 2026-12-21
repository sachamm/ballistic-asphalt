// SPDX-License-Identifier: GPL-3.0-only
// The keyed funds ledger (issue #141). A plain ObjectField casts a malformed
// stored value to {}, which would silently drop the ledger history and expose
// the opening base as spendable. This field keeps any stored value as it is,
// so fundsBalance refuses a malformed ledger, and keeps ObjectField's per-key
// merge for well-formed ledgers so concurrent transactions do not overwrite
// each other. A patch never merges into, or replaces, a malformed ledger.
const {AnyField,ObjectField}=foundry.data.fields;
const plain=value=>value!==null&&typeof value==="object"&&[Object.prototype,null].includes(Object.getPrototypeOf(value));

export class RawLedgerField extends AnyField {
  _updateDiff(key,value,options,state) {
    if(!plain(state.source[key]))throw new Error("The funds ledger is malformed; review it before changing funds.");
    if(plain(value))return ObjectField.prototype._updateDiff.call(this,key,value,options,state);
    throw new Error("Funds ledger entries change only through their own keys.");
  }
}
