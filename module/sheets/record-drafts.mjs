// SPDX-License-Identifier: GPL-3.0-only
// Form scalars only. Draft values and their original baselines stay local.
export class RecordDrafts {
  entries=new Map();
  pending=new Map();
  remember(name,value,base) {
    const previous=this.entries.get(name);
    const original=previous?previous.base:base;
    if(Object.is(value,original)&&Object.is(base,original)&&!this.pending.has(name))this.entries.delete(name);
    else this.entries.set(name,{base:original,value});
  }
  project(name,saved) {
    const draft=this.entries.get(name);
    if(!draft)return {value:saved,conflict:false};
    if(Object.is(draft.value,saved)&&!(this.pending.has(name)&&!Object.is(this.pending.get(name),draft.value))){this.entries.delete(name);return {value:saved,conflict:false};}
    return {value:draft.value,conflict:!Object.is(saved,draft.base)&&!(this.pending.has(name)&&Object.is(saved,this.pending.get(name)))};
  }
  changes(read,permitted=()=>true) {
    const changes={},conflicts=[];
    for(const [name]of this.entries) {
      if(!permitted(name))continue;
      const projected=this.project(name,read(name));
      if(projected.conflict)conflicts.push(name);
      else if(this.entries.has(name))changes[name]=projected.value;
    }
    return {changes,conflicts};
  }
  resolve(name,saved,keep) {
    const draft=this.entries.get(name);if(!draft)return;
    if(keep)this.entries.set(name,{...draft,base:saved});
    else this.entries.delete(name);
  }
  begin(submitted,canonical=submitted) {for(const name of Object.keys(submitted))this.pending.set(name,canonical[name]);}
  fail(submitted) {for(const name of Object.keys(submitted))this.pending.delete(name);}
  acknowledge(submitted,read,canonical=submitted) {
    for(const [name,value]of Object.entries(submitted)) {
      this.pending.delete(name);
      const draft=this.entries.get(name),saved=canonical[name];if(!draft||!Object.is(read(name),saved))continue;
      if(Object.is(draft.value,value))this.entries.delete(name);
      else this.entries.set(name,{...draft,base:saved});
    }
  }
}
