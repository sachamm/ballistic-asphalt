// SPDX-License-Identifier: GPL-3.0-only
// Color arithmetic for the rendered-sheet check: parsing computed colors,
// alpha compositing, WCAG relative luminance and contrast ratio. Pure, so
// the browser page and the Node tests share one implementation.

// Parses the forms getComputedStyle returns: rgb(), rgba() and the
// space-separated color(srgb r g b / a) form. Returns {r,g,b,a} with 0-255
// channels and 0-1 alpha, or null for anything else.
export function parseColor(text) {
  const value=String(text??"").trim();
  let match=/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(value);
  if(match)return {r:Number(match[1]),g:Number(match[2]),b:Number(match[3]),a:alpha(match[4])};
  match=/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(value);
  if(match)return {r:Number(match[1])*255,g:Number(match[2])*255,b:Number(match[3])*255,a:alpha(match[4])};
  return null;
}
const alpha=text=>text===undefined?1:text.endsWith("%")?Number(text.slice(0,-1))/100:Number(text);

// `top` drawn over an opaque `under`.
export function composite(top,under) {
  const mix=(a,b)=>a*top.a+b*(1-top.a);
  return {r:mix(top.r,under.r),g:mix(top.g,under.g),b:mix(top.b,under.b),a:1};
}

export function luminance({r,g,b}) {
  const linear=channel=>{const c=channel/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;};
  return 0.2126*linear(r)+0.7152*linear(g)+0.0722*linear(b);
}
export const ratioOf=(first,second)=>{const [high,low]=[first,second].sort((a,b)=>b-a);return (high+0.05)/(low+0.05);};
export const contrast=(first,second)=>ratioOf(luminance(first),luminance(second));

// For a fixed color, the other side's luminance range that reaches `target`:
// {darkerThan} is the highest luminance of a darker partner, {lighterThan}
// the lowest of a lighter one. Either is null when no color can reach it.
export function partnerRange(color,target) {
  const own=luminance(color),darker=(own+0.05)/target-0.05,lighter=(own+0.05)*target-0.05;
  return {darkerThan:darker>=0?darker:null,lighterThan:lighter<=1?lighter:null};
}
// The gray (#nnnnnn) whose luminance is closest to `value` without passing it
// in the given direction, so a reported bound is always on the safe side.
export function grayAt(value,direction) {
  let best=null;
  for(let level=0;level<256;level++) {
    const own=luminance({r:level,g:level,b:level});
    if(direction==="darker"?own<=value:own>=value){if(direction==="darker"||best===null)best=level;if(direction==="lighter")break;}
  }
  return best===null?null:`#${best.toString(16).padStart(2,"0").repeat(3)}`;
}
export const hex=({r,g,b})=>`#${[r,g,b].map(channel=>Math.round(channel).toString(16).padStart(2,"0")).join("")}`;
