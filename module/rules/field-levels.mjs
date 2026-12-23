// SPDX-License-Identifier: GPL-3.0-only
// Road-field scene levels (issue #204, Sacha's decision on the #188 readings):
// a dropped road field affects only counters on the scene level it was laid on.
// A field that records no level (laid before levels were recorded) reaches
// every level. Foundry v14 stores a Drawing's levels as a set of level ids, an
// empty set meaning every level, and a Token's level as one level id.

// Whether a field recording `fieldLevels` reaches a counter on `counterLevel`.
export function fieldReachesLevel(fieldLevels,counterLevel) {
  const levels=[...(fieldLevels??[])];
  if(!levels.length)return true;
  return counterLevel!=null&&levels.includes(counterLevel);
}
// The Drawing data recording the laying counter's level; nothing when it has none.
export const fieldLevelData=layerLevel=>layerLevel==null?{}:{levels:[layerLevel]};
// Issue #206 (Sacha, 2026-12-23): a grenade blast affects only targets on the
// level it goes off on. The level sets a blast at `level` reaches: none (every
// level) for a grenade recorded before levels were.
export const blastLevels=level=>level==null?[]:[level];
// Whether two level sets share a level; an empty set is every level. For
// documents with a level set of their own (Regions, Walls), so one on every
// level, or a blast recorded without a level, always meets.
export function levelsMeet(first,second) {
  const a=[...(first??[])],b=new Set(second??[]);
  return !a.length||!b.size||a.some(level=>b.has(level));
}
