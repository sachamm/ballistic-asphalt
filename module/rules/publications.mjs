// SPDX-License-Identifier: GPL-3.0-only
// The publications a catalogue entry can come from (#27). An entry records its
// publication and printed page in flags["ballistic-asphalt"].source. A world
// always has the base publication; its GM allows or hides each other one.
// Hiding stops new copies being offered or bought. Items already on a record
// keep working, and an item with no source label is a custom item, never hidden.
import {CLASSIC_RULESET,DELUXE_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
const SCOPE="ballistic-asphalt";
export const BASE_PUBLICATION="classic-2014";
export function basePublicationFor(ruleset=CLASSIC_RULESET) {
  return isDeluxeRuleset(ruleset)?DELUXE_RULESET:BASE_PUBLICATION;
}
export const PUBLICATIONS=Object.freeze({
  "classic-2014":Object.freeze({label:"Classic (2014)",short:"Classic"}),
  "compendium-2e-1990":Object.freeze({label:"Compendium, second edition (1990)",short:"Compendium 1990"}),
  "catalog-2039-1989":Object.freeze({label:"2039 Catalog Update (1989)",short:"2039 Catalog"}),
  "catalog-from-hell-1992":Object.freeze({label:"Catalog from Hell (1992)",short:"Catalog from Hell"}),
  "dueltrack-1986":Object.freeze({label:"Dueltrack (1986)",short:"Dueltrack"}),
  "catalog-2036-1986":Object.freeze({label:"2036 Catalog Update (1986)",short:"2036 Catalog"}),
  "catalog-2035-1985":Object.freeze({label:"Uncle Albert's 2035 Catalog (1985)",short:"2035 Catalog"}),
  "catalog-2038-1988":Object.freeze({label:"2038 Catalog Update (1988)",short:"2038 Catalog"}),
  "road-atlases":Object.freeze({label:"Road Atlases (1987–1989)",short:"Road Atlases"}),
  "truck-stop-1983":Object.freeze({label:"Truck Stop (1983)",short:"Truck Stop"}),
  "sunday-drivers-1982":Object.freeze({label:"Sunday Drivers, second edition (1982)",short:"Sunday Drivers"}),
  "deluxe-1985":Object.freeze({label:"Deluxe (1985)",short:"Deluxe"}),
  "vehicle-guide-2-1987":Object.freeze({label:"Vehicle Guide, volume 2 (1987)",short:"Vehicle Guide 2"})
});
export const OPTIONAL_PUBLICATIONS=Object.freeze(Object.keys(PUBLICATIONS).filter(id=>id!==BASE_PUBLICATION));
// The world-setting key that allows one optional publication.
export const publicationSettingKey=id=>`publication-${id}`;

// The source label of a preset or Item, or null when it has none.
export function sourceOf(record) {
  const source=record?.flags?.[SCOPE]?.source;
  return source&&typeof source==="object"&&typeof source.publication==="string"&&source.publication?source:null;
}
// Additional publications where the same item is also core (e.g., Deluxe 1985).
export function alsoInOf(record) {
  const entries=record?.flags?.[SCOPE]?.alsoIn;
  if(!Array.isArray(entries))return [];
  return entries.filter(entry=>entry&&typeof entry==="object"&&typeof entry.publication==="string"&&entry.publication);
}
export function allSourcesOf(record) {
  const primary=sourceOf(record);
  return [...(primary?[primary]:[]),...alsoInOf(record)];
}
export const validSource=source=>Boolean(source)&&Object.hasOwn(PUBLICATIONS,source.publication)&&Number.isSafeInteger(source.page)&&source.page>0;
// "Classic (2014), p. 55". An unregistered publication shows its saved id, so
// a label written by a newer version is still readable.
export function sourceLabel(source) {
  if(!source||typeof source.publication!=="string"||!source.publication)return null;
  const name=Object.hasOwn(PUBLICATIONS,source.publication)?PUBLICATIONS[source.publication].label:source.publication;
  return Number.isSafeInteger(source.page)&&source.page>0?`${name}, p. ${source.page}`:name;
}

// The allowed set from {id: boolean} choices. The base is always in it;
// unknown ids and values other than true are ignored.
export function allowedPublications(choices={},{ruleset=CLASSIC_RULESET}={}) {
  const base=basePublicationFor(ruleset);
  return new Set([base,...Object.keys(PUBLICATIONS).filter(id=>id!==base&&choices?.[id]===true)]);
}
// Vehicle families allowed for a given set of publications and active ruleset.
export function allowedFamilies(publications,ruleset=CLASSIC_RULESET) {
  const allowed=publications instanceof Set?publications:allowedPublications({},{ruleset});
  const deluxe=isDeluxeRuleset(ruleset)||allowed.has(DELUXE_RULESET);
  const compendium=allowed.has("compendium-2e-1990");
  const families=new Set(["car","cycle","trike"]);
  if(deluxe||compendium) {
    for(const family of ["bus","truck","trailer","tractor","semi","helicopter"])families.add(family);
  }
  if(compendium) {
    for(const family of ["racing","dragster","boat","watercraft","hovercraft"])families.add(family);
  }
  return families;
}
const allowedSet=allowed=>allowed instanceof Set?allowed:allowedPublications();
// A catalogue entry that is no longer sold carries flags["ballistic-asphalt"].withdrawn, the reason in words. It is
// offered in no list and cannot be bought in any world; copies already on a record keep working as they are.
export function withdrawalOf(preset) {
  const reason=preset?.flags?.[SCOPE]?.withdrawn;
  return typeof reason==="string"?reason:"";
}
export function presetAllowed(preset,allowed) {
  if(withdrawalOf(preset))return false;
  const sources=allSourcesOf(preset);
  return !sources.length||sources.some(source=>allowedSet(allowed).has(source.publication));
}
// Refuses a named thing whose source publication this world hides.
export function requireAllowedSource(name,source,allowed) {
  if(!source||allowedSet(allowed).has(source.publication))return;
  const id=source.publication;
  throw new Error(`${name} comes from ${PUBLICATIONS[id]?.label??id}, which this world does not allow. The GM can allow it in the system settings.`);
}
// For a rule that more than one book has: any of `sources` will do. `usual` names the book when there are none.
export function requireAnySource(name,sources,usual,allowed) {
  const books=[...new Set((sources.length?sources:[usual]).map(source=>source.publication))];
  if(books.some(id=>allowedSet(allowed).has(id)))return;
  throw new Error(`${name} comes from ${books.map(id=>PUBLICATIONS[id]?.label??id).join(" or ")}, which this world does not allow. The GM can allow it in the system settings.`);
}
export function requireAllowedPreset(preset,allowed) {
  const withdrawn=withdrawalOf(preset);
  if(withdrawn)throw new Error(`${preset.name} is not sold: ${withdrawn}`);
  const sources=allSourcesOf(preset);
  if(sources.length>1)requireAnySource(preset.name,sources,sources[0],allowed);
  else requireAllowedSource(preset.name,sources[0]??null,allowed);
  return preset;
}
// Whether a catalogue entry or Item is marked as restricted military equipment (Catalog from Hell p. 6).
export const militaryOf=record=>record?.flags?.[SCOPE]?.military===true||record?.system?.protectedAmmo===true;

// A list label: the name, with any military mark and the short name and page of the book its rule is in,
// such as "Machine gun · Classic p. 55".
export function presetListLabel(preset) {
  const source=sourceOf(preset);
  if(!source)return preset.name;
  const page=Number.isSafeInteger(source.page)&&source.page>0?` p. ${source.page}`:"";
  const tag=militaryOf(preset)?" · Military":"";
  return `${preset.name}${tag} · ${PUBLICATIONS[source.publication]?.short??source.publication}${page}`;
}
