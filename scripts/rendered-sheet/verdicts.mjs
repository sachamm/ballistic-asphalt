// SPDX-License-Identifier: GPL-3.0-only
// Pass and fail rules for the rendered-sheet check, applied to the plain JSON
// the page returns. Pure, so the rules themselves are tested in Node.
//
// Text needs 4.5:1, or 3:1 when large (WCAG 1.4.3). The project also holds
// disabled controls to that bar. Control edges, check marks and focus rings
// need 3:1 (WCAG 1.4.11). A control is at least 24 CSS px each way (2.5.8).
// Reflow means no sideways scrolling and nothing outside a 320 CSS px
// viewport (1.4.10), and the same at 200% zoom and with text at 200% (1.4.4).
// Text spacing (1.4.12) holds line height >= 1.5, letter spacing >= 0.12em,
// word spacing >= 0.16em and paragraph spacing >= 2em without clipping.
export const NEED={edge:3,ring:3,bands:3,target:24,checkbox:20,forcedText:4.5,focusWidth:2,lineHeight:1.5,letterSpacingEm:0.12,wordSpacingEm:0.16,paragraphSpacingEm:2};

const range=list=>list.length?`${Math.min(...list)} to ${Math.max(...list)}`:"none";

function contrastRun({samples,edges,checkboxes}) {
  const failures=[],hostDependent=[];
  for(const sample of samples) {
    if(sample.image)failures.push(`${sample.element}: sits on a background image, so its contrast cannot be measured`);
    if(sample.kind==="owned"&&sample.ratio<sample.need)failures.push(`${sample.element}: ${sample.text} on ${sample.behind} is ${sample.ratio}:1, below ${sample.need}:1${sample.disabled?" (disabled)":""}`);
    if(sample.kind==="mixed")hostDependent.push({fixed:sample.fixed,side:sample.fixedSide,need:sample.need,hostMustBe:sample.hostMustBe,standIn:sample.ratio,example:sample.element});
  }
  for(const edge of edges) {
    // An absent border still reports a color, so its width and style are checked first.
    if(edge.style==="none"||edge.style==="hidden"||edge.width<1)failures.push(`${edge.element}: button has no edge (${edge.width}px ${edge.style})`);
    else if(!edge.opaque)failures.push(`${edge.element}: button edge or fill is not opaque`);
    else if(edge.ratio<NEED.edge)failures.push(`${edge.element}: edge ${edge.edge} on fill ${edge.fill} is ${edge.ratio}:1, below ${NEED.edge}:1`);
    if(edge.disabled&&edge.style!=="dashed")failures.push(`${edge.element}: a disabled button has no dashed edge`);
  }
  failures.push(...checkboxFailures(checkboxes));
  return {failures,hostDependent,measurements:samples.length+edges.length+checkboxes.length};
}
function checkboxFailures(checkboxes) {
  const failures=[];
  for(const box of checkboxes) {
    if(!box.opaque)failures.push(`${box.element}: custom checkbox fill, edge or mark is not opaque`);
    if(box.size<NEED.checkbox)failures.push(`${box.element}: custom checkbox is ${box.size}px, below ${NEED.checkbox}px`);
    if(box.edge<NEED.edge)failures.push(`${box.element}: checkbox edge is ${box.edge}:1 on its fill`);
    if(box.checked&&!box.markShown)failures.push(`${box.element}: a checked box shows no mark`);
    if(box.checked&&box.markShown&&box.mark<NEED.edge)failures.push(`${box.element}: check mark is ${box.mark}:1 on its fill`);
    if(!box.checked&&box.markShown)failures.push(`${box.element}: an unchecked box shows a mark`);
  }
  return failures;
}

function forcedRun({forced,samples,checkboxes}) {
  const failures=[];
  if(!forced.active)return {failures:["forced-colors mode was not active in the page"],measurements:1};
  for(const element of forced.optedOut)failures.push(`${element}: opts out with forced-color-adjust`);
  for(const element of forced.edgeless)failures.push(`${element}: button has no visible edge in forced colors`);
  for(const element of forced.disabledPlain)failures.push(`${element}: disabled button has no dashed edge in forced colors`);
  if(forced.disabledSame===true)failures.push("disabled and enabled buttons share one text color in forced colors");
  for(const field of forced.invalid)if(field.style!=="double"||field.width<3)failures.push(`${field.element}: invalid field has a ${field.width}px ${field.style} edge, not 3px double`);
  for(const error of forced.errors)if(error.edge<3||error.style!=="solid")failures.push(`${error.element}: error text has a ${error.edge}px ${error.style} inline-start edge, not 3px solid`);
  if(forced.banner&&(forced.banner.style==="none"||forced.banner.width<1))failures.push("the banner has no frame in forced colors");
  for(const element of forced.shadows)failures.push(`${element}: still draws a box-shadow in forced colors`);
  for(const sample of samples)if(!sample.disabled&&sample.ratio<NEED.forcedText)failures.push(`${sample.element}: ${sample.text} on ${sample.behind} is ${sample.ratio}:1 in forced colors`);
  for(const box of checkboxes){if(box.checked&&(!box.markShown||box.mark<NEED.edge))failures.push(`${box.element}: check mark is not visible in forced colors`);if(box.edge<NEED.edge)failures.push(`${box.element}: checkbox edge is ${box.edge}:1 in forced colors`);}
  return {failures,measurements:samples.length+forced.buttons+forced.invalid.length+forced.errors.length+checkboxes.length+1};
}

function textSpacingFailures(spacing) {
  if(!spacing||!spacing.active)return {failures:["WCAG 1.4.12 text-spacing overrides were not active in the page"],measurements:1};
  const failures=[];
  if(!(spacing.checked>0))failures.push("WCAG 1.4.12 text-spacing probe measured 0 visible text elements");
  for(const item of spacing.lineHeight??[])failures.push(typeof item.ratio==="number"?`${item.element}: line-height is ${item.ratio}, below ${NEED.lineHeight}`:`${item.element}: line-height is ${item.ratio} (unverified, expected at least ${NEED.lineHeight})`);
  for(const item of spacing.letterSpacing??[])failures.push(`${item.element}: letter-spacing is ${item.em}em, below ${NEED.letterSpacingEm}em`);
  for(const item of spacing.wordSpacing??[])failures.push(`${item.element}: word-spacing is ${item.em}em, below ${NEED.wordSpacingEm}em`);
  for(const item of spacing.paragraphSpacing??[])failures.push(`${item.element}: paragraph spacing is ${item.em}em, below ${NEED.paragraphSpacingEm}em`);
  for(const item of spacing.verticalClipped??[])failures.push(`${item.element}: content is clipped vertically under text spacing (${item.scroll}px in ${item.client}px)`);
  return {failures,measurements:1+(spacing.checked??0)+(spacing.paragraphs??0)+(spacing.verticalClipped?.length??0)};
}

function layoutRun({layout,textSpacing}) {
  const failures=[],{viewport}=layout;
  if(layout.pageScroll.width>viewport.width)failures.push(`the page scrolls sideways: ${layout.pageScroll.width}px of content in a ${viewport.width}px viewport`);
  if(layout.window.left<0||layout.window.right>viewport.width)failures.push(`the window spans ${layout.window.left} to ${layout.window.right}px in a ${viewport.width}px viewport`);
  if(layout.window.bottom>viewport.height)failures.push(`the window ends at ${layout.window.bottom}px, below the ${viewport.height}px viewport`);
  if(!layout.titleVisible)failures.push("the window title bar is outside the viewport");
  if(!layout.contentScrolls&&!layout.contentFits)failures.push("the window content is cut off and does not scroll");
  for(const item of layout.outside)failures.push(`${item.element}: spans ${item.left} to ${item.right}px, outside the ${viewport.width}px viewport`);
  for(const item of layout.sideways)failures.push(`${item.element}: scrolls sideways (${item.scroll}px in ${item.client}px), from ${item.from?.join("; ")||"its own content"}`);
  for(const item of layout.clipped)failures.push(`${item.element}: content is clipped (${item.scroll}px in ${item.client}px)`);
  for(const item of layout.small)failures.push(`${item.element}: target is ${item.width} × ${item.height}px, below ${NEED.target}px`);
  let measurements=5+layout.outside.length+layout.sideways.length+layout.clipped.length+layout.small.length;
  if(textSpacing) {
    const spacing=textSpacingFailures(textSpacing);
    failures.push(...spacing.failures);
    measurements+=spacing.measurements;
  }
  return {failures,measurements};
}

function ringFailures(stop,{dual,prefix=""}) {
  const failures=[],{outline}=stop;
  if(outline.style==="none"||outline.width<NEED.focusWidth)failures.push(`${prefix}${stop.element}: focus outline is ${outline.width}px ${outline.style}`);
  // Two adjoining bands that contrast with each other stay visible on any surface.
  else if(dual&&!(stop.bands>=NEED.bands)&&!(stop.ring>=NEED.ring))failures.push(`${prefix}${stop.element}: focus ring ${outline.color} is ${stop.ring}:1 on ${stop.behind} with no contrasting second band`);
  if(!stop.inView)failures.push(`${prefix}${stop.element}: is not scrolled into view when focused`);
  else if(stop.obscured)failures.push(`${prefix}${stop.element}: focus target is obscured by ${stop.obscuredBy||"another element"}`);
  else if(!stop.caretOnly&&!stop.oversize)for(const side of ["top","bottom","left","right"])if(stop.ringClear[side]<stop.ringClear.reach-0.5&&stop.ringClear[side]>=-1)failures.push(`${prefix}${stop.element}: focus ring is clipped at the ${side} (${stop.ringClear[side]}px of ${stop.ringClear.reach}px)`);
  return failures;
}
function isCompleteStop(stop) {
  if(!stop||typeof stop!=="object")return false;
  if(typeof stop.element!=="string"||!stop.element)return false;
  if(stop.hostOwned)return true;
  if(!stop.outline||typeof stop.outline!=="object"||typeof stop.outline.style!=="string"||typeof stop.outline.width!=="number")return false;
  if(typeof stop.inView!=="boolean"||typeof stop.obscured!=="boolean")return false;
  if(stop.inView&&!stop.obscured&&!stop.caretOnly&&!stop.oversize) {
    if(!stop.ringClear||typeof stop.ringClear!=="object")return false;
    for(const key of ["top","bottom","left","right","reach"])if(typeof stop.ringClear[key]!=="number")return false;
  }
  return true;
}
function keyboardRun({expected,forward,backward},{dual=true}={}) {
  const failures=[],stopIndex=entry=>entry&&typeof entry==="object"?entry.index:entry;
  const forwardOrder=forward.map(stopIndex),backwardOrder=backward.map(stopIndex);
  const wanted=expected.map((_,index)=>index);
  if(JSON.stringify(forwardOrder)!==JSON.stringify(wanted)) {
    const missed=wanted.filter(index=>!forwardOrder.includes(index));
    failures.push(missed.length?`Tab skips ${missed.length} of ${wanted.length} controls, first: ${expected[missed[0]]}`:`Tab order differs from document order (${forwardOrder.slice(0,12).join(", ")}…)`);
  }
  const wantedReverse=[...wanted].reverse();
  if(JSON.stringify(backwardOrder)!==JSON.stringify(wantedReverse)) {
    const missed=wantedReverse.filter(index=>!backwardOrder.includes(index));
    failures.push(missed.length?`Shift+Tab skips ${missed.length} of ${wanted.length} controls, first: ${expected[missed[0]]}`:"Shift+Tab does not walk the same controls in reverse");
  }
  const validStops=[];
  const checkStops=(stops,prefix)=>{
    for(const [position,stop] of stops.entries()) {
      if(!isCompleteStop(stop)) {
        const label=stop&&typeof stop==="object"&&stop.element?stop.element:expected[stopIndex(stop)]??`stop ${position}`;
        failures.push(`${prefix}${label}: missing focus measurements`);
        continue;
      }
      validStops.push(stop);
      // A stop on one of the host's own elements is counted and reported; its focus ring is Foundry's to draw.
      if(!stop.hostOwned)failures.push(...ringFailures(stop,{dual,prefix}));
    }
  };
  checkStops(forward,"");
  checkStops(backward,"Shift+Tab ");
  return {
    failures,
    measurements:expected.length*2+validStops.length*3,
    caretOnly:[...new Set(validStops.filter(stop=>stop.caretOnly).map(stop=>stop.element))],
    hostStops:[...new Set(validStops.filter(stop=>stop.hostOwned).map(stop=>stop.element))]
  };
}

function nativeKeysRun({summary,buttonClicks}) {
  const failures=[];
  if(JSON.stringify(summary)!==JSON.stringify([false,true,false]))failures.push(`Enter then Space on a summary gave open states ${JSON.stringify(summary)}`);
  if(buttonClicks!==2)failures.push(`Enter then Space on a button gave ${buttonClicks} clicks, not 2`);
  return {failures,measurements:4};
}

const sameAs=failures=>(actual,expected,text)=>{if(JSON.stringify(actual)!==JSON.stringify(expected))failures.push(`${text}: ${JSON.stringify(actual)}, not ${JSON.stringify(expected)}`);};

// Typing a budget the design breaks, following the problem from the last step back to its field, correcting it there,
// then a check box.
function builderRun({typed,listed,followed,corrected,checked}) {
  const failures=[],same=sameAs(failures);
  same(typed.focus,"budget","focus while typing");
  same(typed.value,5,"the budget the draft was given");
  same([listed.problems,listed.canSave],[["Budget exceeded."],false],"the last step's problems, and whether it saves");
  same([followed.focus,followed.value],["budget","5"],"Enter on the problem went to");
  same([corrected.problems,corrected.canSave],[[],true],"after a larger budget, the last step's problems, and whether it saves");
  same([checked.sent,checked.shown],[true,true],"Space on a check box sent and then showed");
  return {failures,measurements:10};
}

// Arrow keys, Home and End move the focus along a tab list; Enter chooses. A stacked list uses Down Arrow.
function tabKeysRun({count,focus,stops,chosen,stacked}) {
  const failures=[],same=sameAs(failures);
  same(count>2,true,"more than two tabs to move between");
  same(focus,[1,count-1,0,0],"Right Arrow, End, Home, and Right Arrow from the last tab went to tabs");
  same(stops,1,"tabs in the Tab order");
  same(chosen,[0],"tabs chosen, by Enter alone");
  same(stacked,[0,1],"Right Arrow, then Down Arrow, in a stacked list went to tabs");
  return {failures,measurements:9};
}

// Presses a key until focus leaves the page (`next` returns null) or comes back
// to the first stop, whichever the browser does, and returns the stops in order.
export async function walkStops(next,limit) {
  const stops=[];
  for(let presses=0;presses<limit;presses++){const stop=await next();if(!stop||(stops.length&&stop.index===stops[0].index))break;stops.push(stop);}
  return stops;
}

export function evaluateRun(run) {
  if(run.check==="contrast")return contrastRun(run);
  if(run.check==="forced-colors")return forcedRun(run);
  if(run.check==="layout")return layoutRun(run);
  if(run.check==="text-spacing")return textSpacingFailures(run.textSpacing);
  if(run.check==="keyboard")return keyboardRun(run);
  if(run.check==="forced-focus")return keyboardRun(run,{dual:false});
  if(run.check==="native-keys")return nativeKeysRun(run);
  if(run.check==="builder")return builderRun(run);
  if(run.check==="tab-keys")return tabKeysRun(run);
  throw new Error(`Unknown check: ${run.check}`);
}

// Totals, plus one line per system color that only passes on some host surfaces.
export function summarize(results) {
  const byCheck={},pairs=new Map(),caretOnly=new Set(),hostOwned=new Set();let measurements=0,caretStops=0,hostStops=0;
  for(const result of results) {
    const entry=byCheck[result.run.check]??={runs:0,failures:0};
    entry.runs++;entry.failures+=result.failures.length;measurements+=result.measurements;
    for(const element of result.caretOnly??[]){caretOnly.add(element);caretStops++;}
    for(const element of result.hostStops??[]){hostOwned.add(element);hostStops++;}
    for(const pair of result.hostDependent??[]) {
      const key=`${result.run.theme}|${pair.side}|${pair.fixed}|${pair.need}`,seen=pairs.get(key);
      if(seen){seen.count++;seen.standIn.push(pair.standIn);}else pairs.set(key,{theme:result.run.theme,...pair,count:1,standIn:[pair.standIn]});
    }
  }
  const hostDependent=[...pairs.values()].map(({standIn,...pair})=>({...pair,standInRatios:range(standIn),standInPasses:Math.min(...standIn)>=pair.need}));
  const notes=hostDependent.map(pair=>`${pair.theme} theme: system ${pair.side} ${pair.fixed} (${pair.count} samples, e.g. ${pair.example}) reaches ${pair.need}:1 only if Foundry's ${pair.side==="text"?"surface":"text"} is ${[pair.hostMustBe.darkerThan&&`${pair.hostMustBe.darkerThan} or darker`,pair.hostMustBe.lighterThan&&`${pair.hostMustBe.lighterThan} or lighter`].filter(Boolean).join(", or ")||"a color that does not exist"}. On the stand-in it measured ${pair.standInRatios}:1.`);
  if(caretStops)notes.push(`${caretStops} Tab stops on a multi-line field (${[...caretOnly].join(", ")}) showed its first line and caret but not the whole box. Browsers scroll a text field to its caret; this is not counted as a failure.`);
  if(hostStops)notes.push(`${hostStops} Tab stops were on a stand-in for one of Foundry's own elements (${[...hostOwned].join(", ")}). Its focus ring is Foundry's and was not judged.`);
  return {runs:results.length,measurements,byCheck,hostDependent,notes};
}
