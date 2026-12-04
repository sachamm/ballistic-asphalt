// SPDX-License-Identifier: GPL-3.0-only
import {validateRulesContext} from "../rules/profiles.mjs";
const {AnyField,ObjectField}=foundry.data.fields;
const plain=value=>value!==null&&typeof value==="object"&&[Object.prototype,null].includes(Object.getPrototypeOf(value));

// Preserve raw unsupported JSON while retaining the previous ObjectField merge
// semantics for object patches. A plain AnyField would replace a future context
// with a partial legacy-looking patch and silently discard its unknown fields.
export class RawRulesField extends AnyField {
  _updateDiff(key,value,options,state) {
    if(plain(value)) {
      // Do not merge opaque unsupported data: native merging can reinterpret
      // literal dotted keys/operators. Only admitted legacy objects may merge.
      validateRulesContext(state.source[key]);
      if(!plain(state.source[key]))return super._updateDiff(key,value,options,state);
      return ObjectField.prototype._updateDiff.call(this,key,value,options,state);
    }
    return super._updateDiff(key,value,options,state);
  }
}
