// SPDX-License-Identifier: GPL-3.0-only
// Runs inside the synthetic page (classic script; color.mjs is injected before
// it with its exports turned into globals). Every function returns plain JSON.
/* global parseColor, composite, contrast, partnerRange, grayAt, hex, luminance */
(()=>{
  // The audited content: a window's record body, or a marked root for markup that has none (chat cards).
  const sheet=()=>document.querySelector("[data-audit-root]")??document.querySelector(".record-body");
  const shown=element=>{const style=getComputedStyle(element),box=element.getBoundingClientRect();return box.width>0&&box.height>0&&style.visibility==="visible"&&style.display!=="none";};
  const name=element=>{
    const data=element.dataset??{},key=data.action?`[data-action=${data.action}]`:data.input?`[data-input=${data.input}]`:element.getAttribute("name")?`[name=${element.getAttribute("name")}]`:element.className&&typeof element.className==="string"?`.${element.className.trim().split(/\s+/).join(".")}`:"";
    const text=(element.tagName==="INPUT"||element.tagName==="SELECT"||element.tagName==="TEXTAREA"?"":element.textContent).trim().replace(/\s+/g," ").slice(0,40);
    return `${element.tagName.toLowerCase()}${key}${text?` "${text}"`:""}`;
  };
  // Text kept for assistive technology only: the usual one-pixel clipped box. It takes up no room and shows no ink,
  // so the layout and contrast measurements skip it and what is inside it. It stays in the page and in the
  // accessibility tree. A `.ba-sr-only` element that is not really hidden this way is measured like any other.
  const hiddenBox=element=>{const style=getComputedStyle(element),box=element.getBoundingClientRect();return style.clipPath.replace(/\s+/g,"")==="inset(50%)"&&box.width<=1&&box.height<=1;};
  const srOnly=element=>{for(let node=element.closest(".ba-sr-only");node;node=node.parentElement?.closest(".ba-sr-only")??null)if(hiddenBox(node))return true;return false;};
  // One inside a section nobody is shown (a `hidden` or `inert` ancestor, or one that is not displayed) is left out:
  // that text is not lost, the whole section is put away.
  window.baScreenReaderOnly=()=>[...document.querySelectorAll(".ba-sr-only")].filter(element=>!element.parentElement?.closest("[hidden],[inert]")&&(element.getClientRects().length>0||getComputedStyle(element).display==="none")).map(element=>({element:name(element),hidden:hiddenBox(element),text:element.textContent.trim().length>0,exposed:!element.closest('[aria-hidden="true"],[hidden],[inert]')&&getComputedStyle(element).display!=="none"&&getComputedStyle(element).visibility==="visible"}));
  const HOST=()=>new Set((document.body.dataset.hostColors??"").split("|").filter(Boolean));
  const isHostColor=color=>HOST().has(hex(color));
  // The opaque color behind an element's text, and whether its base layer is the host stand-in.
  function backdrop(element) {
    const layers=[];let host=true,image=false;
    for(let node=element;node&&node.nodeType===1;node=node.parentElement) {
      const style=getComputedStyle(node);
      if(style.backgroundImage!=="none")image=true;
      const color=parseColor(style.backgroundColor);
      if(color&&color.a>0){layers.push(color);if(color.a>=1){host=node.hasAttribute("data-host")||isHostColor(color);break;}}
    }
    let color=layers.length&&layers.at(-1).a>=1?layers.pop():{r:255,g:255,b:255,a:1};
    for(const layer of layers.reverse())color=composite(layer,color);
    return {color,host,image};
  }
  const ownText=element=>[...element.childNodes].some(node=>node.nodeType===3&&node.textContent.trim());
  const control=element=>["INPUT","SELECT","TEXTAREA"].includes(element.tagName)&&element.type!=="checkbox";

  window.baOpenDetails=()=>{for(const details of document.querySelectorAll("details"))details.open=true;return true;};

  // One sample per element that shows text: its color, the color behind it and their ratio.
  window.baContrast=({forced=false}={})=>{
    const samples=[];
    for(const element of sheet().querySelectorAll("*")) {
      if(!(ownText(element)||control(element))||!shown(element)||element.tagName==="OPTION"||srOnly(element))continue;
      const style=getComputedStyle(element),text=parseColor(style.color),behind=backdrop(element);
      if(!text)continue;
      const color=text.a<1?composite(text,behind.color):text,size=parseFloat(style.fontSize),bold=Number(style.fontWeight)>=700;
      const large=size>=24||(bold&&size>=18.66),need=large?3:4.5,ratio=contrast(color,behind.color);
      const textHost=!forced&&isHostColor(text),behindHost=!forced&&behind.host;
      const sample={element:name(element),text:hex(color),behind:hex(behind.color),ratio:Math.round(ratio*100)/100,need,disabled:element.matches(":disabled"),image:behind.image,
        kind:textHost&&behindHost?"host":textHost||behindHost?"mixed":"owned"};
      if(sample.kind==="mixed") {
        // The system fixes one side; report what the host's side must be for the pair to pass.
        const fixed=textHost?behind.color:color,range=partnerRange(fixed,need);
        sample.fixed=hex(fixed);sample.fixedSide=textHost?"background":"text";
        sample.hostMustBe={darkerThan:range.darkerThan===null?null:grayAt(range.darkerThan,"darker"),lighterThan:range.lighterThan===null?null:grayAt(range.lighterThan,"lighter")};
      }
      samples.push(sample);
    }
    return samples;
  };

  // Non-text contrast of each visible button: its edge against its own fill.
  window.baButtonEdges=()=>[...sheet().querySelectorAll("button")].filter(shown).map(button=>{
    const style=getComputedStyle(button),edge=parseColor(style.borderTopColor),fill=parseColor(style.backgroundColor);
    return {element:name(button),disabled:button.disabled||button.matches(":disabled"),style:style.borderTopStyle,width:parseFloat(style.borderTopWidth),edge:edge?hex(edge):null,fill:fill?hex(fill):null,opaque:Boolean(edge&&fill&&edge.a>=1&&fill.a>=1),ratio:edge&&fill?Math.round(contrast(edge,fill)*100)/100:null};
  });

  // Reflow: nothing wider than the viewport, no sideways scrolling, no clipped text.
  window.baLayout=()=>{
    const width=document.documentElement.clientWidth,height=window.innerHeight,app=document.querySelector(".application"),content=app.querySelector(".window-content"),box=app.getBoundingClientRect();
    const outside=[],sideways=[],clipped=[],small=[];
    for(const element of [app,...app.querySelectorAll("*")]) {
      if(!shown(element)||element.tagName==="OPTION"||srOnly(element))continue;
      const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
      if(rect.right>width+1||rect.left<-1)outside.push({element:name(element),left:Math.round(rect.left),right:Math.round(rect.right)});
      if(element.scrollWidth>element.clientWidth+1&&["auto","scroll"].includes(style.overflowX)&&!control(element)) {
        // Name the innermost elements that stick out, so the cause is findable.
        const edge=rect.left+element.clientLeft+element.clientWidth+1,wide=[...element.querySelectorAll("*")].filter(child=>shown(child)&&!srOnly(child)&&child.getBoundingClientRect().right>edge);
        sideways.push({element:name(element),scroll:element.scrollWidth,client:element.clientWidth,from:wide.filter(child=>!wide.some(other=>other!==child&&child.contains(other))).slice(0,3).map(name)});
      }
      if(element.scrollWidth>element.clientWidth+1&&["hidden","clip"].includes(style.overflowX)&&!control(element))clipped.push({element:name(element),scroll:element.scrollWidth,client:element.clientWidth});
      if(element.matches("button,select,summary,input")&&!element.matches(":disabled")) {
        // A checkbox is also operated through the label that wraps it.
        const target=element.type==="checkbox"&&element.closest("label")?element.closest("label").getBoundingClientRect():rect;
        if(target.width<24||target.height<24)small.push({element:name(element),width:Math.floor(target.width*10)/10,height:Math.floor(target.height*10)/10});
      }
    }
    return {viewport:{width,height},pageScroll:{width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight},
      window:{left:Math.round(box.left),right:Math.round(box.right),top:Math.round(box.top),bottom:Math.round(box.bottom)},
      contentScrolls:content.scrollHeight>content.clientHeight+1&&["auto","scroll"].includes(getComputedStyle(content).overflowY),contentFits:content.scrollHeight<=content.clientHeight+1,
      titleVisible:(()=>{const title=app.querySelector(".window-header").getBoundingClientRect();return title.top>=-1&&title.bottom<=height+1;})(),
      outside,sideways,clipped,small,srOnly:window.baScreenReaderOnly()};
  };

  // Keyboard order: number every control a Tab press should reach, in document order.
  window.baTabbables=()=>{
    const focusable=element=>element.tabIndex>=0&&!element.matches(":disabled")&&shown(element)&&!element.closest("[inert]");
    const selector="button,input,select,textarea,summary,a[href],[tabindex]";
    // Browsers make a scroll container a Tab stop when nothing inside it can take focus, so that it can be scrolled by keyboard.
    const scroller=element=>{const style=getComputedStyle(element);return ["auto","scroll"].includes(style.overflowY)&&element.scrollHeight>element.clientHeight+1||["auto","scroll"].includes(style.overflowX)&&element.scrollWidth>element.clientWidth+1;};
    const list=[...document.querySelectorAll("*")].filter(element=>element.matches(selector)?focusable(element):!element.matches("html,body")&&shown(element)&&!element.closest("[inert]")&&scroller(element)&&![...element.querySelectorAll(selector)].some(focusable));
    list.forEach((element,index)=>{element.dataset.baTab=String(index);});
    return list.map(name);
  };
  window.baFocused=()=>{
    const element=document.activeElement;
    if(!element||element===document.body)return null;
    const style=getComputedStyle(element),rect=element.getBoundingClientRect();
    // The visible area left by every clipping ancestor and the viewport.
    const clip={left:0,top:0,right:document.documentElement.clientWidth,bottom:window.innerHeight};
    for(let node=element.parentElement;node;node=node.parentElement) {
      const own=getComputedStyle(node);
      if(own.overflowX==="visible"&&own.overflowY==="visible")continue;
      const box=node.getBoundingClientRect();
      if(own.overflowX!=="visible"){clip.left=Math.max(clip.left,box.left+node.clientLeft);clip.right=Math.min(clip.right,box.left+node.clientLeft+node.clientWidth);}
      if(own.overflowY!=="visible"){clip.top=Math.max(clip.top,box.top+node.clientTop);clip.bottom=Math.min(clip.bottom,box.top+node.clientTop+node.clientHeight);}
    }
    const outlineRaw=parseColor(style.outlineColor),outline=outlineRaw&&outlineRaw.a<1?composite(outlineRaw,backdrop(element.parentElement??element).color):outlineRaw,width=style.outlineStyle==="none"?0:parseFloat(style.outlineWidth),offset=parseFloat(style.outlineOffset)||0;
    const shadow=/rgba?\([^)]+\)/.exec(style.boxShadow),band=shadow?parseColor(shadow[0]):null,reach=Math.max(0,width+offset);
    const tall=rect.height>clip.bottom-clip.top,wide=rect.width>clip.right-clip.left;
    // A control larger than the visible area cannot fit, but some of it must still show.
    const fitsDown=tall?rect.top<clip.bottom-1&&rect.bottom>clip.top+1:rect.top>=clip.top-1&&rect.bottom<=clip.bottom+1;
    const fitsAcross=wide?rect.left<clip.right-1&&rect.right>clip.left+1:rect.left>=clip.left-1&&rect.right<=clip.right+1;
    const whole=fitsDown&&fitsAcross;
    // A browser scrolls a multi-line field far enough to show its caret line, not always the whole box.
    const line=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.2,caretOnly=!whole&&element.tagName==="TEXTAREA"&&rect.top>=clip.top-1&&rect.top+line+parseFloat(style.paddingTop)<=clip.bottom+1&&rect.left>=clip.left-1&&rect.right<=clip.right+1;
    // A stand-in for one of Foundry's own elements, outside any window the system styles: its focus ring is the host's.
    const hostOwned=element.hasAttribute("data-host")&&!element.closest(".application.ballistic-asphalt");
    // Focus not obscured (WCAG 2.2, 2.4.11): anything that stays put while the content scrolls (`sticky` or `fixed`)
    // must leave the focused control and its ring uncovered. A bar that holds the focused control does not cover it,
    // and neither does one inside it (a pinned row in a scroll area that is itself the Tab stop).
    const rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16,ringBox={left:rect.left-reach,top:rect.top-reach,right:rect.right+reach,bottom:rect.bottom+reach};
    const pinned=[...document.querySelectorAll(".application *")].filter(node=>["sticky","fixed"].includes(getComputedStyle(node).position)&&shown(node));
    const sticky={rem,height:0,tallest:null,overlaps:[]};
    for(const node of pinned) {
      const box=node.getBoundingClientRect();
      if(box.height>sticky.height){sticky.height=Math.round(box.height*10)/10;sticky.tallest=name(node);}
      if(node.contains(element)||element.contains(node))continue;
      const across=Math.min(box.right,ringBox.right)-Math.max(box.left,ringBox.left),down=Math.min(box.bottom,ringBox.bottom)-Math.max(box.top,ringBox.top);
      if(across>0.5&&down>0.5)sticky.overlaps.push({element:name(node),across:Math.round(across*10)/10,down:Math.round(down*10)/10});
    }
    return {index:element.dataset.baTab===undefined?null:Number(element.dataset.baTab),hostOwned,element:name(element),
      outline:{style:style.outlineStyle,width,offset,color:outline?hex(outline):null},band:band?hex(band):null,
      bands:outline&&band?Math.round(contrast(outline,band)*100)/100:null,
      behind:hex(backdrop(element.parentElement??element).color),ring:outline?Math.round(contrast(outline,backdrop(element.parentElement??element).color)*100)/100:null,
      inView:whole||caretOnly,caretOnly,
      sticky,oversize:tall||wide,ringClear:{top:Math.round((rect.top-clip.top)*10)/10,bottom:Math.round((clip.bottom-rect.bottom)*10)/10,left:Math.round((rect.left-clip.left)*10)/10,right:Math.round((clip.right-rect.right)*10)/10,reach}};
  };

  // Forced colors: what each state keeps once author colors are replaced.
  window.baForced=()=>{
    const active=matchMedia("(forced-colors: active)").matches,buttons=[...sheet().querySelectorAll("button")].filter(shown);
    const edge=element=>{const style=getComputedStyle(element);return {style:style.borderTopStyle,width:parseFloat(style.borderTopWidth),color:style.borderTopColor,fill:style.backgroundColor};};
    const optedOut=[...sheet().querySelectorAll("*")].filter(element=>getComputedStyle(element).forcedColorAdjust==="none").map(name);
    const edgeless=buttons.filter(button=>{const own=edge(button);return own.style==="none"||own.width<1||own.color===own.fill;}).map(name);
    const disabledPlain=buttons.filter(button=>button.matches(":disabled")&&edge(button).style!=="dashed").map(name);
    const disabledSame=(()=>{const off=buttons.find(button=>button.matches(":disabled")),on=buttons.find(button=>!button.matches(":disabled"));return off&&on?getComputedStyle(off).color===getComputedStyle(on).color:null;})();
    const invalid=[...sheet().querySelectorAll('[aria-invalid="true"]')].filter(shown).map(element=>({element:name(element),...edge(element)}));
    const errors=[...sheet().querySelectorAll("p.ba-danger,div.ba-danger,p.ba-error,div.ba-error,.ba-save-errors")].filter(element=>shown(element)&&element.textContent.trim()).map(element=>{const style=getComputedStyle(element);return {element:name(element),edge:parseFloat(style.borderInlineStartWidth),style:style.borderInlineStartStyle};});
    const banner=(()=>{const element=sheet().querySelector(".ba-banner");return element?edge(element):null;})();
    const shadows=[...sheet().querySelectorAll("*")].filter(element=>shown(element)&&getComputedStyle(element).boxShadow!=="none").map(name);
    return {active,optedOut,edgeless,disabledPlain,disabledSame,invalid,errors,banner,shadows,buttons:buttons.length};
  };
  window.baCheckbox=()=>[...sheet().querySelectorAll('[data-input="boardingHarness"],[data-link-member]')].filter(shown).map(box=>{
    const style=getComputedStyle(box),mark=getComputedStyle(box,"::after"),rect=box.getBoundingClientRect(),fill=parseColor(style.backgroundColor),edge=parseColor(style.borderTopColor),tick=parseColor(mark.borderBottomColor);
    return {element:name(box),checked:box.checked,disabled:box.matches(":disabled"),size:Math.floor(Math.min(rect.width,rect.height)),opaque:Boolean(fill&&edge&&fill.a>=1&&edge.a>=1&&(mark.display==="none"||(tick&&tick.a>=1))),markShown:mark.display!=="none",edge:fill&&edge?Math.round(contrast(edge,fill)*100)/100:null,mark:fill&&tick?Math.round(contrast(tick,fill)*100)/100:null};
  });
})();
