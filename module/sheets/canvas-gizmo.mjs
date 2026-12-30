// SPDX-License-Identifier: GPL-3.0-only
// The optional movement handles on the map (#980; docs/planning/ui-ux-workbench-spec.md, 3.5). They only draft and
// preview a move through the Tactical Bar, which has a control for everything they do and is where a move is
// committed. The handles live in their own container on the controls layer, beneath Foundry's door controls, and
// take pointer events there alone; everything else drawn here is passive.
//
// How much is shown depends on the zoom and on how close the nearest other counter is: named handles (T1), one
// chevron for the armed maneuver (T2), or a passive label (T3). Two thresholds per step keep it from flickering.
import {counterCorners,normalizeAngle} from "../rules/geometry.mjs";
import {hoverHeading,sailingBody} from "../rules/amphibious.mjs";
import {movesAfloat,ordinaryMoveEnd} from "../rules/move-plan.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {projectParticipantMovement} from "../rules/movement-obligations.mjs";
import {PIVOT_LABELS} from "../rules/vehicle-impact.mjs";
import {DomBindingScope,HookRegistry} from "./sheet-lifecycle.mjs";
import {deluxeStep} from "./movement-inputs.mjs";

const ID="ballistic-asphalt";
export const CANVAS_GIZMO_SETTING="canvasGizmos";
const HALO=0x101824,AMBER=0xf0ac52,BLUE=0x94d6ff,GOLD=0xf5bc69,RED=0xff8f7e,GREEN=0x86e8bd,GREY=0xcdd6e2;
// Handle sizes in rem: what is drawn, and the area that takes the pointer.
export const GIZMO_SIZES=Object.freeze({handle:2.25,hit:2.75,chevron:1.75});
const DRAG_THRESHOLD=4,DISTANCE_STEP=.25,ANGLE_STEP=15,MAX_ANGLE=90;

const text=(key,data={})=>globalThis.game?.i18n?.format?.(key,data)??key;
const tidy=value=>Number(Number(value).toFixed(2));
const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));
const snap=(value,step)=>Math.round(value/step)*step;
const bearing=degrees=>({x:Math.sin(degrees*Math.PI/180),y:-Math.cos(degrees*Math.PI/180)});

// Zoom `z` and gap `g` to the nearest other visible counter, in inches (Infinity with none).
export function initialGizmoTier(z,g) {
  if(z<.45||g<.75)return "T3";
  return z<.75||g<1.5?"T2":"T1";
}
export function nextGizmoTier(tier,z,g) {
  if(tier==="T3")return z>=.5&&g>=.9?initialGizmoTier(z,g):"T3";
  if(tier==="T2") {
    if(z<.45||g<.75)return "T3";
    return z>=.82&&g>=1.7?"T1":"T2";
  }
  return initialGizmoTier(z,g);
}
/** The tier with its memory. It holds still while a handle is dragged. */
export class GizmoLod {
  constructor(){this.tier=null;this.held=false;}
  update(z,g) {
    if(this.held&&this.tier)return this.tier;
    return this.tier=this.tier?nextGizmoTier(this.tier,z,g):initialGizmoTier(z,g);
  }
  hold(){this.held=true;}
  release(){this.held=false;}
  reset(){this.tier=null;this.held=false;}
}

function segmentDistance(p,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y,span=dx*dx+dy*dy,t=span>0?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/span,0,1):0;
  return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);
}
/** The space between two counters' edges in inches; 0 when they touch or overlap. */
export function counterGap(first,second) {
  const [a,b]=[first,second].map(({pose,length,width})=>counterCorners(pose,length,width));
  const apart=[a,b].some(polygon=>polygon.some((p,index)=>{
    const q=polygon[(index+1)%4],nx=p.y-q.y,ny=q.x-p.x,along=points=>points.map(point=>point.x*nx+point.y*ny);
    const one=along(a),two=along(b);
    return Math.max(...one)<Math.min(...two)||Math.max(...two)<Math.min(...one);
  }));
  if(!apart)return 0;
  const reach=(points,polygon)=>points.flatMap(p=>polygon.map((q,index)=>segmentDistance(p,q,polygon[(index+1)%4])));
  // Rounded, so that a gap placed exactly on a threshold reads as that threshold.
  return Math.round(Math.min(...reach(a,b),...reach(b,a))*1e6)/1e6;
}
export const nearestGap=({pose,length,width,others=[]})=>
  others.reduce((least,other)=>Math.min(least,counterGap({pose,length,width},other)),Infinity);
// The gap keeps handles off the neighbours. A push has no handles, and its rammer always touches: only the zoom counts.
const planGap=plan=>!plan.move&&plan.ghosts.length?Infinity:nearestGap(plan);

/** What the handles need to know, from the bar's own input and view model; null where there is nothing to show. */
export function canvasGizmoPlan({context,input}={}) {
  const token=input?.actingToken,{tray}=context??{};
  if(!context?.active||context.hidden||!context.showTraySection||!tray||!input.scene?.id||
    ![token?.scale,token?.length,token?.width,token?.pose?.x,token?.pose?.y,token?.pose?.rotation].every(Number.isFinite))return null;
  const gizmo=input.gizmo??{},vehicle=input.actor?.type==="vehicle",firing=tray.isFire||tray.isOnFoot;
  if(!(tray.isMove&&vehicle)&&!firing&&!tray.isCollision)return null;
  const {x,y,rotation}=token.pose;
  const plan={sceneId:input.scene.id,tokenUuid:token.uuid,scale:token.scale,pose:{x,y,rotation},length:token.length,width:token.width,
    rem:Number(input.layoutInput?.rootPx)>0?Number(input.layoutInput.rootPx):16,others:gizmo.others??[],move:null,
    sightline:firing?gizmo.sightline??null:null,
    ghosts:tray.isCollision?(input.pushGhosts??[]).map(ghost=>({...ghost,label:PIVOT_LABELS[ghost.pivot]??ghost.pivot})):[]};
  if(tray.isMove&&vehicle) {
    const {move}=tray,open=id=>move.slots.some(slot=>slot.id===id&&slot.available),armed=move.slots.find(slot=>slot.selected);
    const remaining=move.remaining??projectParticipantMovement(input.actor,input.state).remaining;
    const {system}=input.actor;
    plan.move={verb:armed?.id??move.selectedSlot,label:armed?.label??"",ready:Boolean(armed?.available),
      distance:move.distance,angle:move.angle,drift:move.drift,skid:move.skid,reverse:Number(system?.speed)<0,
      sailing:movesAfloat(sailingBody(system),system?.turnState?.heli),vectorHeading:hoverHeading(system),
      maxDistance:remaining>=DISTANCE_STEP?remaining:1,deluxe:isDeluxeRuleset(input.state?.rules?.ruleset),
      straight:open("straight"),bend:open("bend"),
      skids:move.allowsAttachedSkid?move.skidOptions.map(option=>option.value):[],previewed:Boolean(input.preview?.ok)};
  }
  return plan;
}

const heading=plan=>plan.pose.rotation+(plan.move?.reverse?180:0);
// Which way a straight move goes: a hovercraft may be carried along another heading than the one it faces.
const travel=plan=>Number.isFinite(plan.move?.vectorHeading)?plan.move.vectorHeading+(plan.move.reverse?180:0):heading(plan);
const signedAngle=({move},side)=>move.deluxe?deluxeStep("bend",{angle:side*Math.abs(move.angle||45)}).value:side*(Math.abs(move.angle)||ANGLE_STEP);

/** The handles of one tier. Places are scene pixels; `visual` and `hit` are diameters in screen pixels. */
export function gizmoHandles(plan,tier,zoom) {
  const {move,scale,rem}=plan;
  if(!move||tier==="T3")return [];
  const chevron=tier==="T2",visual=rem*(chevron?GIZMO_SIZES.chevron:GIZMO_SIZES.handle),hit=rem*(chevron?GIZMO_SIZES.chevron:GIZMO_SIZES.hit);
  // Neighbouring hit areas stay clear of each other and of the counter at every zoom.
  const out=rem*2/zoom,ahead=bearing(heading(plan)),right=bearing(heading(plan)+90);
  const nose=plan.length*scale/2,flank=plan.width*scale/2;
  const at=(forward,side)=>({x:plan.pose.x*scale+ahead.x*forward+right.x*side,y:plan.pose.y*scale+ahead.y*forward+right.y*side});
  // Going another way than it faces, the straight handle lies on that way, beyond the ring of the others.
  const askew=Math.abs(normalizeAngle(travel(plan)-heading(plan)+180)-180)>1e-6,way=bearing(travel(plan)),corner=Math.hypot(nose,flank);
  const along=reach=>({x:plan.pose.x*scale+way.x*reach,y:plan.pose.y*scale+way.y*reach});
  const straight={id:"straight",verb:"straight",side:0,turn:travel(plan),armed:move.verb==="straight",
    place:askew?along(Math.max(nose+out,Math.hypot(nose,flank+out))+1.5*out):at(nose+out,0),
    label:text("BA.Gizmo.Straight",{distance:tidy(move.verb==="straight"?move.distance:Math.min(1,move.maxDistance))})};
  const bend=side=>({id:side<0?"bend-left":"bend-right",verb:"bend",side,armed:move.verb==="bend"&&Math.sign(move.angle)===side,
    place:at(nose,side*(flank+out)),label:text(side<0?"BA.Gizmo.BendLeft":"BA.Gizmo.BendRight",{degrees:tidy(Math.abs(signedAngle(plan,side)))})});
  let handles;
  if(chevron) {
    const armed=move.verb==="straight"&&move.straight?straight:move.verb==="bend"&&move.bend?bend(move.angle<0?-1:1):null;
    handles=armed?[{...armed,place:(gap=>askew&&armed===straight?along(corner+gap):at(nose+gap,0))(rem*(GIZMO_SIZES.chevron/2+.25)/zoom),chevron:true}]:[];
  } else handles=[...(move.straight?[straight]:[]),...(move.bend?[bend(-1),bend(1)]:[]),
    ...(move.skids.length?[{id:"skid",verb:"skid",side:0,armed:move.skid>0,place:at(-(nose+out),0),
      label:move.skid>0?text("BA.Gizmo.SkidSet",{distance:tidy(move.skid)}):text("BA.Gizmo.Skid")}]:[])];
  return handles.map(({place,...handle})=>({chevron:false,turn:heading(plan),...handle,...place,visual,hit}));
}

/** The draft a handle asks the bar for, dragged from `start` to `point` (scene pixels) or, without them, pressed. */
export function gizmoDraft(plan,{verb,side},start=null,point=null) {
  const {move,scale,pose}=plan;
  if(verb==="skid") {
    // The bar's own buttons switch a chosen skid off, so choosing the longest again ends the round.
    const next=move.skids.find(value=>value>move.skid+1e-9)??move.skids.at(-1);
    return {verb,value:next};
  }
  const dragged=start&&point;
  if(verb==="straight") {
    const from=move.verb==="straight"?move.distance:Math.min(1,move.maxDistance);
    if(!dragged)return {verb,value:from};
    const ahead=bearing(travel(plan)),along=((point.x-start.x)*ahead.x+(point.y-start.y)*ahead.y)/scale;
    return {verb,value:clamp(snap(from+along,DISTANCE_STEP),DISTANCE_STEP,Math.max(DISTANCE_STEP,move.maxDistance))};
  }
  const from=signedAngle(plan,side);
  if(!dragged)return {verb,value:from};
  const angle=p=>Math.atan2(p.x-pose.x*scale,pose.y*scale-p.y)*180/Math.PI;
  const turned=((angle(point)-angle(start)+540)%360+360)%360-180;
  const size=clamp(snap(Math.abs(from)+side*turned,ANGLE_STEP),ANGLE_STEP,MAX_ANGLE);
  return {verb,value:side*(move.deluxe?size<67.5?45:90:size)};
}

/** Where the counter would stand after a drafted maneuver, by the shared geometry; the bar's preview checks the rules. */
export function gizmoGhost(plan,draft={}) {
  const {move,pose,length,width}=plan;
  if(!move)return null;
  const kind=draft.verb&&draft.verb!=="skid"?draft.verb:move.verb;
  if(!["straight","bend","drift","swerve","pivot"].includes(kind))return null;
  const distance=kind==="straight"?draft.value??move.distance:kind==="pivot"?move.distance:1;
  const angle=draft.verb==="bend"?draft.value:move.angle;
  if(![distance,angle,move.drift].every(Number.isFinite)||distance<0)return null;
  return {pose:ordinaryMoveEnd({pose,length,width},{kind,distance,angle,drift:move.drift},move),length,width};
}

const destroyed=display=>!display||display.destroyed;
const drawable=plan=>Boolean(plan&&globalThis.canvas?.ready&&canvas.scene?.id===plan.sceneId&&canvas.controls);
const zoomNow=()=>Number(globalThis.canvas?.stage?.scale?.x)||1;
const enabled=()=>{try{return globalThis.game?.settings?.get?.(ID,CANVAS_GIZMO_SETTING)!==false;}catch{return true;}};
const outline=({pose,length,width},scale)=>counterCorners(pose,length,width).flatMap(point=>[point.x*scale,point.y*scale]);
// While a handle is held it takes the pointer everywhere, so the release cannot fall to anything beneath it.
const EVERYWHERE={contains:()=>true};

export class CanvasGizmo {
  constructor({hooks,win}={}) {
    this.lod=new GizmoLod();this.hooks=hooks;this.win=win;
    this.plan=null;this.onChange=null;this.root=null;this.gesture=null;this.registry=null;this.later=null;
  }

  /** Shows a plan, or takes the handles away when there is none. */
  show(plan,{onChange}={}) {
    if(!plan)return this.clear();
    this.onChange=onChange??null;
    this.#listen();
    const same=this.plan&&["sceneId","tokenUuid","scale","length","width"].every(key=>this.plan[key]===plan[key]);
    if(this.gesture) {
      // Another change redraws the bar mid-drag. The handles wait for the release unless their counter moved.
      if(same&&plan.move&&JSON.stringify(plan.pose)===JSON.stringify(this.plan.pose)&&
        plan.move.reverse===this.plan.move.reverse&&plan.move.vectorHeading===this.plan.move.vectorHeading){this.later=plan;return true;}
      this.cancel({redraw:false});
    }
    if(!same)this.lod.reset();
    this.plan=plan;
    return this.render();
  }

  clear() {
    this.cancel({redraw:false});
    this.#remove();
    this.lod.reset();
    this.registry?.dispose();
    this.registry=this.plan=this.onChange=null;
    return false;
  }

  /** Draws the current plan; the tier starts afresh whenever nothing could be shown. */
  render() {
    if(!drawable(this.plan)||!enabled()){this.cancel({redraw:false});this.#remove();this.lod.reset();return false;}
    if(this.gesture)return true;
    const zoom=zoomNow(),tier=this.lod.update(zoom,planGap(this.plan)),key=JSON.stringify([this.plan,tier]);
    if(destroyed(this.root)||this.root.parent!==canvas.controls||this.key!==key) {
      this.#remove();
      this.key=key;
      this.#build(tier);
    }
    this.#arrange(zoom);
    return true;
  }

  /** Ends a drag without drafting anything. */
  cancel({redraw=true}={}) {
    if(!this.gesture)return;
    this.#release();
    if(redraw)this.render();
  }

  #listen() {
    if(this.registry)return;
    this.registry=new HookRegistry({hooks:this.hooks});
    this.registry.on("canvasPan",()=>{if(this.root&&zoomNow()!==this.zoom)this.gesture?this.#arrange(zoomNow()):this.render();});
    this.registry.on("canvasReady",()=>this.render());
    this.registry.on("canvasTearDown",()=>{this.cancel({redraw:false});this.#remove();this.lod.reset();});
  }

  #remove() {
    // A canvas teardown may already have destroyed the container with its layer.
    if(!destroyed(this.root))this.root.destroy({children:true});
    this.root=this.passive=this.drag=null;
    this.handles=[];
    this.key=null;
  }

  // Beneath the doors, so a door control under a handle still opens.
  #place() {
    const {controls}=canvas,index=controls.children?.indexOf?.(controls.doors)??-1;
    if(index<0||!controls.addChildAt)controls.addChild(this.root);
    else {
      if(this.root.parent===controls)controls.removeChild(this.root);
      controls.addChildAt(this.root,controls.children.indexOf(controls.doors));
    }
  }

  #text(label,color=GREY) {
    const node=new PIXI.Text(label,{fontFamily:"sans-serif",fontSize:12,fontWeight:"bold",fill:color,stroke:HALO,strokeThickness:4,align:"center"});
    node.eventMode="none";
    node.anchor?.set?.(.5,.5);
    return node;
  }

  #build(tier) {
    const {plan}=this,root=this.root=new PIXI.Container();
    root.eventMode="passive";
    const layer=()=>{const graphic=new PIXI.Graphics();graphic.eventMode="none";root.addChild(graphic);return graphic;};
    this.tier=tier;
    this.passive=layer();
    this.drag=layer();
    this.labels=[];
    const {sightline,move,ghosts}=plan;
    if(tier==="T1") {
      const taken=[];
      for(const ghost of ghosts) {
        const ahead=bearing(ghost.pose.rotation),reach=ghost.length/2+.2,place={x:ghost.pose.x+ahead.x*reach,y:ghost.pose.y+ahead.y*reach};
        // Choices that come to nearly the same place are listed one under another.
        const above=taken.filter(other=>Math.hypot(other.x-place.x,other.y-place.y)<.25).length;
        taken.push(place);
        this.#label(ghost.label,place,ghost.selected?AMBER:GREY,{x:0,y:above*16});
      }
      if(sightline&&Number.isFinite(sightline.range))this.#label(text("BA.Gizmo.Range",{distance:tidy(sightline.range)}),
        {x:(sightline.from.x+sightline.to.x)/2,y:(sightline.from.y+sightline.to.y)/2},sightline.inArc===false?RED:sightline.inArc?GREEN:GREY);
    }
    if(tier==="T3"&&move) {
      const below=Math.max(...counterCorners(plan.pose,plan.length,plan.width).map(point=>point.y));
      this.#label(text("BA.Gizmo.Pill",{maneuver:move.label}),{x:plan.pose.x,y:below},GREY,{x:0,y:16});
    }
    this.handles=gizmoHandles(plan,tier,zoomNow()).map(handle=>this.#handle(handle));
    this.#place();
  }

  // A passive label at a place in inches, moved by `nudge` screen pixels.
  #label(label,{x,y},color,nudge={x:0,y:0}) {
    const node=this.#text(label,color);
    this.root.addChild(node);
    this.labels.push({node,x:x*this.plan.scale,y:y*this.plan.scale,nudge});
  }

  #handle(handle) {
    const display=new PIXI.Container(),face=new PIXI.Graphics(),color={straight:AMBER,bend:BLUE,skid:GOLD}[handle.verb],half=handle.visual/2;
    face.eventMode="none";
    face.lineStyle(handle.armed?3:2,color,1);
    face.beginFill(HALO,.85);
    face.drawCircle(0,0,half);
    face.endFill();
    const line=(...points)=>{face.moveTo(...points[0]);for(const point of points.slice(1))face.lineTo(...point);};
    const {side}=handle;
    face.lineStyle(3,color,1);
    if(handle.chevron)line([-7,4],[0,-5],[7,4]);
    else if(handle.verb==="skid"){line([-6,8],[-2,3],[-6,-2],[-2,-8]);line([2,8],[6,3],[2,-2],[6,-8]);}
    else if(handle.verb==="bend"){line([-side*5,9],[-side*5,0],[side*6,-5]);line([side*1,-9],[side*7,-5],[side*3,1]);}
    else {line([0,9],[0,-8]);line([-6,-2],[0,-9],[6,-2]);}
    face.rotation=handle.turn*Math.PI/180;
    display.addChild(face);
    if(!handle.chevron) {
      const label=this.#text(handle.label),dx=handle.x-this.plan.pose.x*this.plan.scale,dy=handle.y-this.plan.pose.y*this.plan.scale,away=Math.hypot(dx,dy)||1;
      label.position.set(dx/away*(half+4+(label.width||0)/2),dy/away*(half+10));
      display.addChild(label);
    }
    const area=new PIXI.Circle(0,0,handle.hit/2);
    display.hitArea=area;
    display.eventMode="static";
    display.cursor="pointer";
    display.on("pointerdown",event=>this.#begin(display,handle,event));
    // PIXI sends every move to every handle; only the held one answers.
    display.on("globalpointermove",event=>this.#move(display,event));
    display.on("pointerup",event=>this.#end(event));
    display.on("pointerupoutside",event=>this.#end(event));
    this.root.addChild(display);
    return {id:handle.id,display,area};
  }

  // Handles and labels keep their size on screen; lines are drawn again at the new width.
  #arrange(zoom) {
    this.zoom=zoom;
    const places=new Map(gizmoHandles(this.plan,this.tier,zoom).map(handle=>[handle.id,handle]));
    for(const {id,display} of this.handles) {
      const place=places.get(id);
      if(place)display.position.set(place.x,place.y);
      display.scale.set(1/zoom);
    }
    for(const {node,x,y,nudge} of this.labels){node.position.set(x+nudge.x/zoom,y+nudge.y/zoom);node.scale.set(1/zoom);}
    this.#drawPassive(zoom);
    this.#drawDrag(zoom);
  }

  #outline(graphic,counter,color,width,zoom) {
    for(const [size,shade] of [[width+3,HALO],[width,color]]){graphic.lineStyle(size/zoom,shade,.95);graphic.drawPolygon(outline(counter,this.plan.scale));}
  }

  #drawPassive(zoom) {
    const {plan,passive,tier}=this,{move,sightline,ghosts,scale}=plan;
    passive.clear();
    if(tier==="T3")return;
    // The bar's checked preview takes the place of this outline.
    const ghost=move?.ready&&!move.previewed&&!this.gesture?gizmoGhost(plan):null;
    if(ghost)this.#outline(passive,ghost,move.verb==="bend"?BLUE:AMBER,2,zoom);
    if(tier!=="T1")return;
    for(const choice of ghosts)this.#outline(passive,choice,choice.selected?AMBER:GREY,choice.selected?3:1.5,zoom);
    if(!sightline)return;
    const {from,to,inArc}=sightline,dx=(to.x-from.x)*scale,dy=(to.y-from.y)*scale,length=Math.hypot(dx,dy);
    if(!(length>0))return;
    // A line outside every arc is dashed, so it does not rest on colour alone.
    const dash=inArc===false?10/zoom:length,gap=inArc===false?8/zoom:0;
    for(const [size,shade] of [[5,HALO],[2,inArc===false?RED:inArc?GREEN:GREY]]) {
      passive.lineStyle(size/zoom,shade,.95);
      for(let start=0;start<length;start+=dash+gap) {
        const end=Math.min(length,start+dash);
        passive.moveTo(from.x*scale+dx*start/length,from.y*scale+dy*start/length);
        passive.lineTo(from.x*scale+dx*end/length,from.y*scale+dy*end/length);
      }
    }
  }

  #drawDrag(zoom) {
    this.drag.clear();
    const ghost=this.gesture?.draft&&gizmoGhost(this.plan,this.gesture.draft);
    if(ghost)this.#outline(this.drag,ghost,this.gesture.draft.verb==="bend"?BLUE:AMBER,3,zoom);
  }

  #begin(display,handle,event) {
    // Other buttons still pan the map, and a second finger does not disturb a drag.
    if(this.gesture||(event.button??0)!==0)return;
    event.stopPropagation();
    this.lod.hold();
    const {x,y}=event.getLocalPosition(canvas.controls),scope=new DomBindingScope(),win=this.win??globalThis.window;
    this.gesture={pointerId:event.pointerId,display,handle,start:{x,y},draft:null,scope,area:display.hitArea,onChange:this.onChange};
    // Foundry v14's PIXI dispatches in window capture. #release removes this bubble listener
    // unless PIXI missed the release (e.g. the last mouse button came up over HTML).
    scope.on(win,"pointerup",({pointerId})=>{if(pointerId===this.gesture?.pointerId)this.cancel();});
    // PIXI does not pass on a pointer the browser takes back.
    scope.on(win,"pointercancel",({pointerId})=>{if(pointerId===this.gesture?.pointerId)this.cancel();});
    scope.on(win,"blur",()=>this.cancel());
    // Escape gives up the drag, before Foundry or the bar can act on the same key.
    scope.on(win,"keydown",key=>{if(key.key!=="Escape")return;key.preventDefault();key.stopImmediatePropagation();this.cancel();},true);
    display.hitArea=EVERYWHERE;
    this.root.addChild(display);
    canvas.controls.addChild(this.root);
  }

  #move(display,event) {
    const {gesture}=this;
    if(gesture?.display!==display||event.pointerId!==gesture.pointerId||gesture.handle.verb==="skid")return;
    const {x,y}=event.getLocalPosition(canvas.controls),zoom=zoomNow();
    if(!gesture.draft&&Math.hypot(x-gesture.start.x,y-gesture.start.y)*zoom<DRAG_THRESHOLD)return;
    gesture.draft=gizmoDraft(this.plan,gesture.handle,gesture.start,{x,y});
    this.#drawPassive(zoom);
    this.#drawDrag(zoom);
  }

  #end(event) {
    const {gesture}=this;
    if(!gesture||event.pointerId!==gesture.pointerId)return;
    event.stopPropagation();
    // A mouse reports only the last button let go. Another one was pressed during the drag, so it is given up.
    if((event.button??0)!==0)return this.cancel();
    const draft=gesture.draft??gizmoDraft(this.plan,gesture.handle),{onChange}=gesture;
    this.#release();
    this.render();
    Promise.resolve(onChange?.(draft)).catch(error=>console.error("ballistic-asphalt | canvas handles",error));
  }

  #release() {
    const {display,area,scope}=this.gesture;
    scope.dispose();
    this.gesture=null;
    this.lod.release();
    if(!destroyed(display))display.hitArea=area;
    if(!destroyed(this.root)&&globalThis.canvas?.controls&&this.root.parent===canvas.controls)this.#place();
    if(this.later){this.plan=this.later;this.later=null;}
  }
}

const gizmo=new CanvasGizmo();
export const showCanvasGizmo=(plan,options)=>gizmo.show(plan,options);
export const clearCanvasGizmo=()=>gizmo.clear();

/** Call from `init`. The setting is each user's own. */
export function registerCanvasGizmoSetting({gameRef=globalThis.game}={}) {
  gameRef.settings.register(ID,CANVAS_GIZMO_SETTING,{name:"BA.Gizmo.Setting",hint:"BA.Gizmo.SettingHint",
    scope:"client",config:true,type:Boolean,default:true,onChange:()=>gizmo.render()});
}
