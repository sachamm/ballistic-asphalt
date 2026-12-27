// SPDX-License-Identifier: GPL-3.0-only
// Text lookup for the pure sheet view-models (issue #820). A view-model never reads Foundry's `game.i18n`: the
// sheet hands in a lookup, and without one (unit tests, the rendered-sheet tools) the English fallback written
// beside each key is used. `{name}` placeholders are filled the way Foundry's `format` fills them.

const fill=(text,data)=>String(text).replace(/\{(\w+)\}/g,(match,name)=>Object.hasOwn(data,name)?String(data[name]):match);

// `i18n` is a `key => text` function, an object with `localize`, or nothing. A lookup that throws, returns the key
// itself or returns nothing usable falls back to the given English text.
export function fallbackText(i18n) {
  const lookup=typeof i18n==="function"?i18n:typeof i18n?.localize==="function"?key=>i18n.localize(key):null;
  return (key,fallback,data={})=>{
    let found;
    try{found=lookup?.(key);}catch{found=undefined;}
    return fill(typeof found==="string"&&found!==""&&found!==key?found:fallback,data??{});
  };
}

// A label with its first letter raised: the rules modules name places in lower case ("back left", "cab front").
export const sentenceCase=text=>{const value=String(text??"");return value.charAt(0).toLocaleUpperCase()+value.slice(1);};
