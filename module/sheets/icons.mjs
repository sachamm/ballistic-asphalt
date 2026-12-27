// SPDX-License-Identifier: GPL-3.0-only
// Small inline pictures for sheets and chat cards. Every shape below was drawn for this project
// from straight lines, circles, rectangles and simple curves on a 24-unit grid; none is taken
// or traced from an icon set or from any publisher's artwork. The pictures are decoration: each
// is hidden from assistive technology, so the control or text beside it must carry the meaning.
// Vehicle glyphs are seen from above with the front at the top, like the counters.

const dot=(x,y,r=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;

/** The drawing inside each glyph, keyed by glyph name. */
export const ICON_SHAPES=Object.freeze({
  plus:`<path d="M12 5v14M5 12h14"/>`,
  minus:`<path d="M5 12h14"/>`,
  check:`<path d="M5 13l4.5 4.5L19 7"/>`,
  cross:`<path d="M6 6l12 12M18 6L6 18"/>`,
  chevronUp:`<path d="M6 15l6-6 6 6"/>`,
  chevronDown:`<path d="M6 9l6 6 6-6"/>`,
  chevronLeft:`<path d="M15 6l-6 6 6 6"/>`,
  chevronRight:`<path d="M9 6l6 6-6 6"/>`,
  warning:`<path d="M12 3.5L21.5 20h-19zM12 10v4.5"/>${dot(12,17.2,0.8)}`,
  info:`<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/>${dot(12,7.6,0.8)}`,
  lock:`<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>`,
  unlock:`<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>`,
  search:`<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>`,
  edit:`<path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5"/>`,
  remove:`<path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13"/>`,
  armor:`<path d="M12 3l7.5 3v5.5c0 4.5-3 7.7-7.5 9.5-4.5-1.8-7.5-5-7.5-9.5V6z"/>`,
  target:`<circle cx="12" cy="12" r="7"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>`,
  weapon:`<rect x="3" y="9" width="12" height="6" rx="1"/><path d="M15 12h6M7 15v4h4v-4"/>`,
  ammo:`<path d="M6 20v-9l2-4 2 4v9zM14 20v-9l2-4 2 4v9z"/>`,
  tire:`<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/>`,
  power:`<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>`,
  fuel:`<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>`,
  fire:`<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.5 1.5-4 3-5.5 0 2 1 3 2 3.5 0-3 0-6 1-9z"/>`,
  crew:`<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/>`,
  cargo:`<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>`,
  speed:`<path d="M4 17a9 9 0 1 1 16 0M12 15l4-6"/>`,
  handling:`<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M3.5 10.5h6.7M13.8 10.5h6.7M12 14v7"/>`,
  damage:`<path d="M12 2.5l2.2 5.6L20 6.5l-2.9 5.3 4.4 4-5.9.7.3 6-3.9-4.5-3.9 4.5.3-6-5.9-.7 4.4-4L4 6.5l5.8 1.6z"/>`,
  dice:`<rect x="4" y="4" width="16" height="16" rx="3"/>${dot(8.5,8.5)}${dot(12,12)}${dot(15.5,15.5)}`,
  money:`<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1.2-1.6-1.8-3-1.8-1.7 0-3 .9-3 2.2 0 3 6 1.4 6 4.4 0 1.4-1.3 2.3-3 2.3-1.5 0-2.6-.7-3.1-1.9M12 5.5v13"/>`,
  weight:`<path d="M7 8h10l3 12H4z"/><circle cx="12" cy="5.5" r="2.5"/>`,
  space:`<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M12 4v16M4 12h16"/>`,
  car:`<rect x="7" y="3" width="10" height="18" rx="3"/><path d="M8.5 9h7M8.5 16h7M5 7v3M19 7v3M5 15v3M19 15v3"/>`,
  cycle:`<path d="M12 2.5v5M12 16.5v5M7.5 8.5h9M9.5 8.5l1 8h3l1-8"/>`,
  trike:`<path d="M12 2.5v5M12 7.5l-4 7v5h8v-5zM5.5 15v5M18.5 15v5"/>`,
  truck:`<rect x="7" y="2.5" width="10" height="6" rx="1.5"/><rect x="6.5" y="10" width="11" height="11.5" rx="1"/><path d="M4.5 4.5v3M19.5 4.5v3M4.5 15v4.5M19.5 15v4.5"/>`,
  bus:`<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M8.5 6h7M10 10h4M10 13.5h4M10 17h4"/>`,
  tractor:`<rect x="7" y="2.5" width="10" height="8" rx="1.5"/><path d="M10 10.5v11M14 10.5v11M5 14v6M19 14v6"/><circle cx="12" cy="17" r="2"/>`,
  trailer:`<path d="M12 2v3M4.5 15v5M19.5 15v5M9 9h6"/><rect x="6.5" y="5" width="11" height="17" rx="1"/>`,
  boat:`<path d="M12 2.5c3.5 3.5 5 7 5 11v7.5H7v-7.5c0-4 1.5-7.5 5-11zM9.5 14h5"/>`,
  hovercraft:`<rect x="5" y="3" width="14" height="18" rx="6"/><circle cx="9.5" cy="16" r="2"/><circle cx="14.5" cy="16" r="2"/><path d="M9.5 8h5"/>`,
  helicopter:`<path d="M12 5.5c2 0 3 2 3 4.5s-1.2 5-3 6c-1.8-1-3-3.5-3-6s1-4.5 3-4.5zM12 16v6M9.5 21h5M4 4l16 12M20 4L4 16"/>`,
  pedestrian:`<circle cx="12" cy="5" r="2.5"/><path d="M12 7.5V15M7.5 10.5h9M12 15l-3.5 6.5M12 15l3.5 6.5"/>`
});
/** Every glyph name, in the order above. */
export const ICON_NAMES=Object.freeze(Object.keys(ICON_SHAPES));
export const hasIcon=name=>typeof name==="string"&&Object.hasOwn(ICON_SHAPES,name);

/**
 * The markup for one glyph. It takes the text color of its surroundings and is `size` CSS pixels square.
 * The name must be one of ICON_NAMES and the size a positive number, so nothing a user typed can reach the markup.
 */
export function icon(name,{size=16}={}) {
  if(!hasIcon(name))throw new Error(`Unknown icon: ${String(name)}`);
  if(typeof size!=="number"||!Number.isFinite(size)||size<=0)throw new Error("Icon size must be a positive number.");
  return `<svg class="ba-icon ba-icon-${name}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_SHAPES[name]}</svg>`;
}

/** The glyph name for each result of vehicleFamily(), plus the larger road bodies and people on foot. */
export const FAMILY_ICONS=Object.freeze({car:"car",cycle:"cycle",trike:"trike",truck:"truck",bus:"bus",tractor:"tractor",trailer:"trailer",boat:"boat",watercraft:"boat",hovercraft:"hovercraft",helicopter:"helicopter",pedestrian:"pedestrian"});
/** The glyph for a kind of vehicle; a kind without its own glyph gets the car. */
export const familyIcon=(family,options)=>icon(Object.hasOwn(FAMILY_ICONS,family)?FAMILY_ICONS[family]:"car",options);
