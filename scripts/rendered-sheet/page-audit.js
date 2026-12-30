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
      if(!(ownText(element)||control(element))||!shown(element)||element.tagName==="OPTION"||element.closest(".ba-sr-only"))continue;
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
  // The bar's runtime keeps its open tray inside the space above the bar; stand in for that measurement here.
  window.baFitTray=()=>{
    const bar=document.querySelector(".application.ba-tactical-bar");if(!bar)return false;
    bar.style.setProperty("--ba-tray-max-height",`min(20rem, ${Math.max(0,Math.floor(bar.getBoundingClientRect().top)-16)}px)`);
    return true;
  };

  window.baLayout=()=>{
    const width=document.documentElement.clientWidth,height=window.innerHeight,app=document.querySelector(".application"),content=app.querySelector(".window-content")??app,box=app.getBoundingClientRect();
    const outside=[],sideways=[],clipped=[],small=[];
    for(const element of [app,...app.querySelectorAll("*")]) {
      if(!shown(element)||element.tagName==="OPTION"||element.closest(".ba-sr-only"))continue;
      const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
      if(rect.right>width+1||rect.left<-1)outside.push({element:name(element),left:Math.round(rect.left),right:Math.round(rect.right)});
      if(element.scrollWidth>element.clientWidth+1&&["auto","scroll"].includes(style.overflowX)&&!control(element)) {
        // Name the innermost elements that stick out, so the cause is findable.
        const edge=rect.left+element.clientLeft+element.clientWidth+1,wide=[...element.querySelectorAll("*")].filter(child=>shown(child)&&child.getBoundingClientRect().right>edge);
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
      titleVisible:(()=>{const title=(app.querySelector(".window-header")??app).getBoundingClientRect();return title.top>=-1&&title.bottom<=height+1;})(),
      outside,sideways,clipped,small};
  };

  // Keyboard order: number every control a Tab press should reach, in document order.
  window.baTabbables=()=>{
    // A radio group is one Tab stop: its chosen button, whatever its order. The arrow keys reach the others.
    const groupStop=element=>{
      if(!element.matches('input[type="radio"][name]')||element.checked)return true;
      return ![...document.querySelectorAll('input[type="radio"]')].some(other=>other.checked&&other.name===element.name&&other.form===element.form);
    };
    const focusable=element=>element.tabIndex>=0&&groupStop(element)&&!element.matches(":disabled")&&shown(element)&&!element.closest("[inert]");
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
    // Check whether unrelated painted overlays completely obscure the focused element's visible rectangle (SC 2.4.11).
    // Composites effective layer alpha across hit elements above the control (accounting for ancestor opacity and
    // background alpha) so translucent washes stay passing while opaque or stacked near-opaque covers fail.
    // Note: elementsFromPoint() respects pointer-events, so a pointer-events:none visual overlay is outside this heuristic.
    let obscured=false,obscuredBy=null;
    const visLeft=Math.max(rect.left,clip.left),visRight=Math.min(rect.right,clip.right),visTop=Math.max(rect.top,clip.top),visBottom=Math.min(rect.bottom,clip.bottom);
    if((whole||caretOnly)&&visRight-visLeft>=2&&visBottom-visTop>=2) {
      const label=element.closest("label"),same=hit=>!hit||element===hit||element.contains(hit)||hit.contains(element)||(label&&label.contains(hit));
      const OPAQUE_COVER_ALPHA=0.85;
      const nodeOpacity=s=>{const value=parseFloat(s.opacity);return Number.isFinite(value)?Math.max(0,Math.min(1,value)):1;};
      const nodeAlpha=(node,s)=>{
        if(s.visibility!=="visible")return 0;
        if(s.backgroundImage!=="none"||ownText(node))return 1;
        const bg=parseColor(s.backgroundColor);
        return bg?Math.max(0,Math.min(1,bg.a)):0;
      };
      const paintedCover=hits=>{
        const seen=new Set();
        let totalAlpha=0,cover=null;
        for(const hit of hits) {
          if(same(hit))break;
          if(seen.has(hit))continue;
          let layerAlpha=0,layerCover=null;
          for(let node=hit;node&&node.nodeType===1&&!node.contains(element);node=node.parentElement) {
            const alreadySeen=seen.has(node);
            seen.add(node);
            const s=getComputedStyle(node),own=alreadySeen?0:nodeAlpha(node,s),prev=layerAlpha;
            layerAlpha=(1-(1-layerAlpha)*(1-own))*nodeOpacity(s);
            if(own>0&&(prev<OPAQUE_COVER_ALPHA||!layerCover))layerCover=node;
            if(layerAlpha<=0)layerCover=null;
          }
          if(layerAlpha>0) {
            const prevTotal=totalAlpha;
            totalAlpha=1-(1-totalAlpha)*(1-layerAlpha);
            if(layerCover&&(prevTotal<OPAQUE_COVER_ALPHA||!cover))cover=layerCover;
          }
        }
        return totalAlpha>=OPAQUE_COVER_ALPHA?cover:null;
      };
      const pts=[[visLeft+1,visTop+1],[(visLeft+visRight)/2,(visTop+visBottom)/2],[visRight-1,visBottom-1]];
      const covers=pts.map(([x,y])=>paintedCover(document.elementsFromPoint(x,y)));
      if(covers.every(Boolean)){obscured=true;obscuredBy=name(covers[1]??covers[0]);}
    }
    return {index:element.dataset.baTab===undefined?null:Number(element.dataset.baTab),hostOwned,element:name(element),
      outline:{style:style.outlineStyle,width,offset,color:outline?hex(outline):null},band:band?hex(band):null,
      bands:outline&&band?Math.round(contrast(outline,band)*100)/100:null,
      behind:hex(backdrop(element.parentElement??element).color),ring:outline?Math.round(contrast(outline,backdrop(element.parentElement??element).color)*100)/100:null,
      inView:whole||caretOnly,caretOnly,obscured,obscuredBy,
      oversize:tall||wide,ringClear:{top:Math.round((rect.top-clip.top)*10)/10,bottom:Math.round((clip.bottom-rect.bottom)*10)/10,left:Math.round((rect.left-clip.left)*10)/10,right:Math.round((clip.right-rect.right)*10)/10,reach}};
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
