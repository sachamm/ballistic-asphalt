// SPDX-License-Identifier: GPL-3.0-only
// Form scalars only. Draft values and their original baselines stay local.
export class RecordDrafts {
  entries=new Map();
  remember(name,value,base) {
    const previous=this.entries.get(name);
    const original=previous?previous.base:base;
    if(Object.is(value,original))this.entries.delete(name);
    else this.entries.set(name,{base:original,value});
  }
  project(name,saved) {
    const draft=this.entries.get(name);
    if(!draft)return {value:saved,conflict:false};
    if(Object.is(draft.value,saved)){this.entries.delete(name);return {value:saved,conflict:false};}
    return {value:draft.value,conflict:!Object.is(saved,draft.base)};
  }
  changes(read) {
    const changes={},conflicts=[];
    for(const [name]of this.entries) {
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
  acknowledge(submitted) {
    for(const [name,value]of Object.entries(submitted))if(Object.is(this.entries.get(name)?.value,value))this.entries.delete(name);
  }
}
