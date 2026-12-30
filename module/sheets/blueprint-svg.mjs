// SPDX-License-Identifier: GPL-3.0-only
// The Vehicle Blueprint's pictures (UI/UX Workbench spec §5.2, §7.3), as text: the owner's top-down wireframe, the
// Public Exterior and the firing-arc inset. Every shape is drawn here from straight lines, circles and simple curves.
// Nothing in this module knows Foundry. The pictures are hidden from assistive technology, so the list beside each one
// says the same in words. Colours come from the ba-wireframe and ba-arc classes only.
//
// The two vehicle pictures share their shapes but not their input. publicExteriorSvg reads buildPublicVehicleVM's
// result and nothing else, so what that view model leaves out can't be drawn.
import {isDragster} from "../rules/drag-racing.mjs";
import {isSemiTrailer,isTractorBody} from "../rules/big-rigs.mjs";
import {hoverSkirtPositions} from "../rules/hovercraft.mjs";
import {TURRET_MOUNTS,BACK_TURRET} from "../rules/turrets.mjs";
import {POD_MOUNTS} from "../rules/weapon-pods.mjs";
import {counterSize} from "../rules/vehicles.mjs";
import {blueprintFamily} from "./view-models/vehicle-schematic-vm.mjs";
import {escapeHtml} from "./view-models/public-vehicle-vm.mjs";

const CENTRE=120,WIDTH=240,TOP=48,BOTTOM=40,GAP=48,BOARD=Object.freeze({w:56,h:88,room:140});
const AREAS=new Set(["top","underbody","deck","topBack","underbodyBack","deckBack"]);
const BACK=new Set(["leftBack","rightBack","topBack","underbodyBack","deckBack"]);
const n=value=>String(Math.round(value*10)/10);
const path=(kind,d)=>`<path class="ba-wireframe__${kind}" d="${d}"/>`;
const circle=(kind,x,y,r)=>`<circle class="ba-wireframe__${kind}" cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`;
const box=(kind,x,y,w,h,r=2)=>`<rect class="ba-wireframe__${kind}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}"/>`;
const label=(x,y,text,anchor="middle")=>`<text class="ba-wireframe__label" x="${n(x)}" y="${n(y)}" text-anchor="${anchor}">${escapeHtml(text)}</text>`;
const line=(...points)=>`M${points.map(([x,y])=>`${n(x)} ${n(y)}`).join("L")}`;
const loop=(...points)=>`${line(...points)}Z`;
const svg=(name,[x,y,w,h],content)=>`<svg class="${name}" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}" aria-hidden="true" focusable="false">${content}</svg>`;

// --- Where everything goes ------------------------------------------------------------------------------------------------
// The hull's size follows the counter's own proportions. A cycle's and a watercraft's counter is wider than the machine.
function hullSize(body,family) {
  if(family==="cycle"||body.startsWith("watercraft"))return {w:38,h:150};
  const {width,height}=counterSize(body),ratio=height/width,h=Math.min(300,Math.max(170,90*ratio));
  return {w:Math.min(90,Math.max(58,h/ratio)),h};
}
function sectionsOf(body,family,facings,bed) {
  const {w,h}=hullSize(body,family),x=CENTRE-w/2;
  if(family==="truck") {
    const cab=(h-GAP)/3;
    return [{x,y:TOP,w,h:cab},{x,y:TOP+cab+GAP,w,h:h-GAP-cab,frame:!bed}];
  }
  return facings.some(face=>BACK.has(face))
    ?[{x,y:TOP,w,h:h/2},{x,y:TOP+h/2,w,h:h/2}]
    :[{x,y:TOP,w,h}];
}
// A facing on an edge is a line just outside the hull; a top, deck or underbody is a panel inside it.
function edge({x,y,w,h},side) {
  const lineAt=off=>side==="front"?[[x+4,y-off],[x+w-4,y-off]]:side==="rear"?[[x+4,y+h+off],[x+w-4,y+h+off]]
    :side==="left"?[[x-off,y+4],[x-off,y+h-4]]:[[x+w+off,y+4],[x+w+off,y+h-4]];
  const text=side==="front"?[x+w/2,y-14,"middle"]:side==="rear"?[x+w/2,y+h+21,"middle"]:side==="left"?[x-13,y+h/2+3,"end"]:[x+w+13,y+h/2+3,"start"];
  return {side,d:line(...lineAt(5)),metal:line(...lineAt(9)),text,at:fraction=>{const [[ax,ay],[bx,by]]=lineAt(5);return [ax+(bx-ax)*fraction,ay+(by-ay)*fraction];}};
}
// `clear` is the room kept at the front and back of a section for tires or fans. A short cab has its panels between its tires.
function panels(section,faces,clear) {
  const cab=section.h<110&&clear.front>40,side=cab?16:7,top=section.y+(cab?8:clear.front),bottom=section.y+section.h-clear.back,height=(bottom-top)/Math.max(1,faces.length);
  return faces.map((face,index)=>{
    const x=section.x+side,y=top+index*height+2,w=section.w-side*2,h=height-4;
    return [face,{side:"area",d:loop([x,y],[x+w,y],[x+w,y+h],[x,y+h]),metal:loop([x+3,y+3],[x+w-3,y+3],[x+w-3,y+h-3],[x+3,y+h-3]),text:[x+5,y+h/2+3,"start"],
      middle:[x+w-12,y+h/2],r:Math.max(4,Math.min(10,h/2-2)),at:fraction=>[x+w*fraction,y+h-3]}];
  });
}
function marksOf(facings,sections,{truck=false,front:nose=46,back:tail=62}={}) {
  const marks=new Map(),[front,rear=front]=sections,back=sections.length>1;
  for(const face of facings) {
    if(AREAS.has(face))continue;
    const section=face==="front"||face==="cabBack"||["left","right"].includes(face)?front:rear;
    marks.set(face,edge(section,face==="cabBack"?"rear":face==="bedFront"?"front":face.replace("Back","")));
  }
  const inside=half=>facings.filter(face=>AREAS.has(face)&&BACK.has(face)===half);
  for(const [face,mark] of [...panels(front,inside(false),{front:nose,back:back?10:tail}),...(back?panels(rear,inside(true),{front:10,back:tail}):[])])marks.set(face,mark);
  return truck||!back?marks:new Map(facings.map(face=>[face,marks.get(face)]));
}
/** The drawing's plan: {family, sections, marks (facing -> place), hull (whole outline), height}. */
export function blueprintLayout({body,facings,bed=""}) {
  const family=blueprintFamily(body),sections=sectionsOf(body,family,facings,bed),last=sections.at(-1),[first]=sections;
  return {body,family,bed,sections,marks:marksOf(facings,sections,{truck:family==="truck",...(family==="hovercraft"?{front:40,back:28}:{})}),hull:{x:first.x,y:first.y,w:first.w,h:last.y+last.h-first.y},height:last.y+last.h+BOTTOM};
}
// A sidecar's or armored box's own six facings, beside the hull and apart from it.
function boardLayout(plan,side,facings) {
  const {x,y,w,h}=plan.hull,at={x:side==="left"?x-BOARD.room-BOARD.w+46:x+w+BOARD.room-46,y:y+h/2-BOARD.h/2,w:BOARD.w,h:BOARD.h};
  return {side,section:at,marks:marksOf(facings,[at],{front:10,back:10})};
}
const frame=(plan,boards)=>{
  const left=boards.some(board=>board.side==="left")?BOARD.room:0,right=boards.some(board=>board.side!=="left")?BOARD.room:0;
  return [-left,0,WIDTH+left+right,plan.height];
};

// --- The hull and what every machine of its body has ------------------------------------------------------------------------
const taper=(x,y,w,h,nose,shoulder)=>loop([x+w/2-nose/2,y],[x+w/2+nose/2,y],[x+w,y+shoulder],[x+w,y+h-6],[x+w-6,y+h],[x+6,y+h],[x,y+h-6],[x,y+shoulder]);
function hullShapes({body,family,bed,sections,hull}) {
  const {x,y,w,h}=hull;
  if(family==="truck") {
    const [cab,back]=sections,rails=path("detail",`${line([x+22,cab.y+cab.h],[x+22,back.y+back.h])}${line([x+w-22,cab.y+cab.h],[x+w-22,back.y+back.h])}`);
    return box("hull",cab.x,cab.y,cab.w,cab.h,8)+rails+(back.frame?"":box("hull",back.x,back.y,back.w,back.h,3)+(bed==="tipper"?path("detail",line([x+6,back.y+8],[x+w-6,back.y+8])):""));
  }
  const divide=sections.length>1?path("divider",line([x,sections[1].y],[x+w,sections[1].y])):"";
  if(family==="boat")return path("hull",taper(x,y,w,h,8,h*0.32))+divide;
  if(family==="racing")return path("hull",taper(x,y,w,h,w*0.4,h*0.3))+divide;
  if(family==="helicopter")return path("hull",taper(x,y,w,h*0.72,w*0.5,24))+path("hull",loop([x+w/2-7,y+h*0.72],[x+w/2+7,y+h*0.72],[x+w/2+4,y+h],[x+w/2-4,y+h]));
  return box("hull",x,y,w,h,{car:14,trike:22,cycle:19,hovercraft:30}[family]??4)+divide;
}
const TIRE={w:11,h:24};
function tireMarks(wheels,{hull,sections}) {
  const {x,y,w}=hull,last=sections.at(-1),bottom=last.y+last.h,corners=new Map();
  for(const corner of wheels)corners.set(corner,(corners.get(corner)??0)+1);
  let out="";
  for(const [corner,count] of corners) {
    const [end,side]=corner.split("-"),rows=Math.min(2,count),columns=Math.ceil(count/rows);
    for(let index=0;index<count;index++) {
      const row=Math.floor(index/columns),column=index%columns,across=2+column*(TIRE.w+1);
      out+=box("tire",!side?CENTRE-TIRE.w/2:side==="left"?x+across:x+w-across-TIRE.w,end==="front"?y+8+row*(TIRE.h+2):bottom-8-TIRE.h-row*(TIRE.h+2),TIRE.w,TIRE.h,3);
    }
  }
  return out;
}
const cornerAt=({hull},corner)=>{
  const [end,side]=String(corner).split("-"),{x,y,w,h}=hull;
  return [!side?CENTRE:side==="left"?x:x+w,end==="front"?y+20:y+h-20,side==="right"?1:-1];
};

// --- Fittings that can be seen from outside ---------------------------------------------------------------------------------
// One drawing for each kind, whoever looks: a decoy and what it imitates arrive here as the same kind.
const turretMark=(plan,mount)=>{
  const back=mount===BACK_TURRET,faces=back?["topBack","deckBack","underbodyBack"]:plan.family==="helicopter"?["underbody"]:["top","deck","underbody"];
  const mark=faces.map(face=>plan.marks.get(face)).find(Boolean),section=back?plan.sections.at(-1):plan.sections[0];
  return mark?{at:mark.middle,r:mark.r}:{at:[CENTRE,section.y+section.h/2],r:9};
};
const FITTINGS={
  turret:(plan,{mount})=>{const {at:[x,y],r}=turretMark(plan,mount);return circle("turret",x,y,r)+path("detail",line([x,y],[x,y-r-3]));},
  ramPlate:({hull:{x,y,w}})=>path("fitting",loop([x-2,y-1],[x+w+2,y-1],[x+w-3,y-10],[x+3,y-10])),
  bodyBlades:({hull:{x,y,w,h}})=>path("fitting",[0.35,0.5,0.65].map(at=>loop([x,y+h*at-4],[x-9,y+h*at],[x,y+h*at+4])+loop([x+w,y+h*at-4],[x+w+9,y+h*at],[x+w,y+h*at+4])).join("")),
  wheelguard:(plan,{corner,raised})=>{const [x,y,out]=cornerAt(plan,corner);return path(raised===false?"fitting--stowed":"fitting",line([x+out*3,y-16],[x+out*8,y-10],[x+out*8,y+10],[x+out*3,y+16]));},
  wheelHub:(plan,{corner})=>{const [x,y,out]=cornerAt(plan,corner);return circle("fitting",x-out*7,y,4);},
  pod:({hull:{x,y,w,h}},{mount})=>mount==="left"?box("fitting",x-24,y+h/2-20,14,40,6):mount==="right"?box("fitting",x+w+10,y+h/2-20,14,40,6):box("fitting",CENTRE-7,y+h/2-20,14,40,6),
  carrier:({hull:{x,y,w,h}})=>box("fitting--stowed",x+12,y+h*0.3,w-24,h*0.4,3)+path("detail",line([x+12,y+h*0.5],[x+w-12,y+h*0.5])),
  windShell:({hull:{x,y,w,h}})=>path("fitting",`M${n(x-6)} ${n(y+h*0.4)}Q${CENTRE} ${n(y-26)} ${n(x+w+6)} ${n(y+h*0.4)}`),
  hitch:({hull:{y,h}})=>path("fitting",line([CENTRE,y+h],[CENTRE,y+h+9]))+circle("fitting",CENTRE,y+h+11,3),
  spoiler:({hull:{x,y,w,h}})=>path("fitting",line([x+4,y+h-4],[x+w-4,y+h-4])),
  airdam:({hull:{x,y,w}})=>path("fitting",line([x+4,y+4],[x+w-4,y+4])),
  engine:({hull:{y,h}},{end})=>box("fitting",CENTRE-11,end==="front"?y+h*0.2:y+h*0.72,22,26),
  racingShell:({hull:{x,y,w,h}})=>box("fitting--stowed",x+4,y+34,w-8,h-68,12),
  fifthWheel:({hull:{y,h}},{guard})=>circle("fitting",CENTRE,y+h-18,9)+circle("detail",CENTRE,y+h-18,2)+(guard?path("fitting",`M${CENTRE-14} ${n(y+h-14)}A15 15 0 0 1 ${CENTRE+14} ${n(y+h-14)}`):""),
  sleeper:({hull:{x,y,w,h}})=>path("detail",line([x+4,y+h*0.58],[x+w-4,y+h*0.58])),
  windjammer:({hull:{x,y,w,h}},{raised})=>path(raised===false?"fitting--stowed":"fitting",`M${n(x+8)} ${n(y+h*0.3)}Q${CENTRE} ${n(y+h*0.18)} ${n(x+w-8)} ${n(y+h*0.3)}`),
  emergencyPlate:({hull:{x,y,w,h}})=>path("fitting",line([x+10,y+h*0.2],[x+w-10,y+h*0.2])),
  ramps:({hull:{x,y,w,h}})=>path("fitting",loop([x+8,y+h],[x+24,y+h],[x+24,y+h+8],[x+8,y+h+8])+loop([x+w-24,y+h],[x+w-8,y+h],[x+w-8,y+h+8],[x+w-24,y+h+8])),
  propeller:({hull:{y,h}},{index,count})=>{const x=CENTRE+(index-(count-1)/2)*22;return path("fitting",`M${n(x-8)} ${n(y+h+3)}Q${n(x)} ${n(y+h+10)} ${n(x+8)} ${n(y+h+3)}Q${n(x)} ${n(y+h-4)} ${n(x-8)} ${n(y+h+3)}Z`);},
  jetDrive:({hull:{y,h}})=>box("fitting",CENTRE-6,y+h-2,12,9),
  keel:({hull:{y,h}})=>path("fitting--stowed",line([CENTRE,y+h*0.3],[CENTRE,y+h-6])),
  hydrofoils:({hull:{x,y,w,h}})=>path("fitting",[0.35,0.85].map(at=>line([x-10,y+h*at],[x+w+10,y+h*at])).join("")),
  fan:({hull:{y,h}},{index,count})=>circle("fitting",CENTRE+(index-(count-1)/2)*20,y+h-14,8),
  skirtGuard:(plan,{side})=>path("fitting",skirt(plan,side,17)),
  wing:({hull:{x,y,w,h}},{side})=>side==="left"?path("fitting",loop([x,y+h*0.32],[x-32,y+h*0.38],[x-32,y+h*0.46],[x,y+h*0.46])):path("fitting",loop([x+w,y+h*0.32],[x+w+32,y+h*0.38],[x+w+32,y+h*0.46],[x+w,y+h*0.46])),
  foils:({hull:{x,y,w}})=>path("fitting",line([x-10,y+16],[x+4,y+16])+line([x+w-4,y+16],[x+w+10,y+16])),
  coaxialRotor:plan=>rotor(plan,44,0.25),
  tailRotor:({hull:{y,h}})=>path("fitting",line([CENTRE+6,y+h-16],[CENTRE+6,y+h+4])),
  gear:({hull:{x,y,w,h}},{type})=>type==="pontoons"?box("fitting",x-12,y+20,9,h*0.55,4)+box("fitting",x+w+3,y+20,9,h*0.55,4)
    :type==="wheels"||type==="wheelsRetracted"?[[CENTRE,y+10],[x+6,y+h*0.6],[x+w-6,y+h*0.6]].map(([cx,cy])=>circle(type==="wheels"?"tire":"fitting--stowed",cx,cy,5)).join("")
      :path("fitting",line([x-7,y+22],[x-7,y+h*0.6])+line([x+w+7,y+22],[x+w+7,y+h*0.6]))
};
const rotor=({hull:{y,h}},radius,turn=0)=>{
  const cy=y+h*0.36;
  return path("rotor",[0,0.5].map(at=>{const angle=Math.PI*(at+turn),dx=Math.sin(angle)*radius,dy=Math.cos(angle)*radius;return line([CENTRE-dx,cy-dy],[CENTRE+dx,cy+dy]);}).join(""))+circle("detail",CENTRE,cy,4);
};
function skirt({hull:{x,y,w,h},sections},side,off=12) {
  const split=sections.length>1,middle=y+h/2,back=side.endsWith("Back"),from=back?middle+2:y+14,to=split&&!back?middle-2:y+h-14;
  if(side==="front"||side==="rear"){const at=side==="front"?y-off:y+h+off;return line([x+6,at],[x+w-6,at]);}
  const at=side.startsWith("left")?x-off:x+w+off;
  return line([at,from],[at,to]);
}
const drawFittings=(plan,fittings)=>fittings.map(fitting=>{const draw=FITTINGS[fitting.kind];return draw?`<g class="ba-wireframe__part" data-part="${fitting.kind}">${draw(plan,fitting)}</g>`:"";}).join("");
// What the body alone tells: a trailer's tongue or kingpin and legs, a rotor, the skirt ring.
function bodyParts(plan) {
  const {family,body,hull:{x,y,w,h}}=plan;
  if(family==="carTrailer")return path("detail",line([x+14,y],[CENTRE,y-20])+line([x+w-14,y],[CENTRE,y-20]))+circle("detail",CENTRE,y-22,3);
  if(isSemiTrailer(body))return circle("detail",CENTRE,y+22,5)+box("detail",x+12,y+h*0.3,8,8)+box("detail",x+w-20,y+h*0.3,8,8);
  if(family==="helicopter")return rotor(plan,56);
  if(family==="hovercraft")return hoverSkirtPositions(body).map(side=>`<path class="ba-wireframe__skirt" data-skirt="${side}" d="${skirt(plan,side)}"/>`).join("")+circle("detail",CENTRE,y+26,11);
  if(family==="cycle")return path("detail",line([CENTRE-22,y+34],[CENTRE+22,y+34]));
  if(family==="car")return path("detail",line([x+10,y+h*0.27],[x+w-10,y+h*0.27]));
  return "";
}

// --- The owner's wireframe --------------------------------------------------------------------------------------------------
/**
 * What the owner's picture shows beside armor and wheels, read from the design and the installed Items:
 * [{kind, ...}] for FITTINGS. Decoys are drawn as what they imitate; the list beside the picture names them.
 */
export function wireframeFittings({vehicle={},items=[]}={}) {
  const system=vehicle.system??vehicle,design=system.design??{},body=design.body??"midsize",family=blueprintFamily(body),out=[];
  const fitted=items.filter(item=>item?.system&&item.system.location!=="cargo"&&!item.system.onSidecar),of=(...kinds)=>fitted.filter(item=>kinds.includes(item.system.kind));
  for(const mount of TURRET_MOUNTS)if(of("turret","fakeTurret").some(item=>(item.system.mount===BACK_TURRET?BACK_TURRET:"turret")===mount))out.push({kind:"turret",mount});
  if(of("ramplate","decoyRamplate").length)out.push({kind:"ramPlate"});
  if(of("bodyBlades","fakeBlades").length)out.push({kind:"bodyBlades"});
  for(const item of of("wheelguard"))out.push({kind:"wheelguard",corner:item.system.guardCorner,raised:item.system.guardRaised!==false});
  for(const item of of("wheelHub"))out.push({kind:"wheelHub",corner:item.system.guardCorner});
  for(const mount of POD_MOUNTS)if(of("weaponPod").some(item=>item.system.mount===mount))out.push({kind:"pod",mount});
  for(const [kind,part] of [["carTopCarrier","carrier"],["spoiler","spoiler"],["airdam","airdam"]])if(of(kind).length)out.push({kind:part});
  if(design.windShell)out.push({kind:"windShell"});
  if(design.hitch)out.push({kind:"hitch"});
  if(isDragster(body))out.push({kind:"engine",end:design.enginePosition??"rear"});
  if(body==="funnyCar")out.push({kind:"racingShell"});
  if(isTractorBody(body)) {
    out.push({kind:"fifthWheel",guard:Number(design.fifthWheelGuard??0)>0});
    if(Number(design.sleeperAreas??0)>0||/Sleeper/.test(body))out.push({kind:"sleeper"});
    if(design.windjammer)out.push({kind:"windjammer",raised:design.windjammerState?.lowered!==true});
  }
  if(isSemiTrailer(body)){if(design.emergencyPlate)out.push({kind:"emergencyPlate"});if(design.wheelRamps||design.assaultRamp)out.push({kind:"ramps"});}
  if(family==="boat") {
    const count=Number(design.propellers??0);
    for(let index=0;index<count;index++)out.push({kind:"propeller",index,count});
    for(const [flag,kind] of [["jetDrive","jetDrive"],["hydrofoils","hydrofoils"]])if(design[flag])out.push({kind});
    if(design.externalKeel||design.weightedKeel)out.push({kind:"keel"});
  }
  if(family==="hovercraft") {
    const count=Math.min(4,Math.max(2,Number(design.thrustFans??3)));
    for(let index=0;index<count;index++)out.push({kind:"fan",index,count});
    const sides=hoverSkirtPositions(body);
    for(const [index,entry] of (design.skirtGuards??[]).entries())if(sides[index]&&(Number(entry)||Number(entry?.plastic??0)+Number(entry?.metal??0))>0)out.push({kind:"skirtGuard",side:sides[index]});
  }
  if(family==="helicopter") {
    out.push({kind:design.cacr?"coaxialRotor":"tailRotor"});
    out.push({kind:"gear",type:design.pontoons?"pontoons":design.retractableLandingGear?system.turnState?.heli?.gearState==="retracted"?"wheelsRetracted":"wheels":"skids"});
    if(Number(design.weaponWingSize??0)>0)out.push({kind:"wing",side:"left"},{kind:"wing",side:"right"});
    if(design.maneuverFoils)out.push({kind:"foils"});
  }
  return out;
}
/** How much of a facing's plastic and metal is left: "ok", "warn", "danger" or "zero" (nothing left, or none fitted). */
export function armorState({plastic=0,plasticMax=0,metal=0,metalMax=0}={}) {
  const left=plastic+metal,full=plasticMax+metalMax;
  if(left<=0||full<=0)return "zero";
  return left/full>=2/3?"ok":left/full>=1/3?"warn":"danger";
}
const armorText=row=>`${row.plastic}/${row.plasticMax}${row.hasMetal?` M${row.metal}/${row.metalMax}`:""}`;
function armorMark(row,mark,selected) {
  if(!mark)return "";
  const [x,y,anchor]=mark.text,state=armorState(row),hatch=state==="zero"&&mark.side!=="area"?path("hatch",[0.2,0.4,0.6,0.8].map(at=>{const [hx,hy]=mark.at(at);return line([hx-3,hy+3],[hx+3,hy-3]);}).join("")):"";
  return `<g class="ba-wireframe__facing" data-facing="${row.facing}">${selected?path("selection",mark.d):""}${path(`armor--${state}`,mark.d)}${row.hasMetal?path("armor--metal",mark.metal):""}${hatch}${label(x,y,armorText(row),anchor)}</g>`;
}
function board(plan,name,side,facings,{selected="",detached=false}={}) {
  const at=boardLayout(plan,side,facings.map(row=>row.facing)),{x,y,w,h}=at.section;
  return {side:at.side,content:`<g class="ba-wireframe__board" data-board="${name}">${box(detached?"detached":"hull",x,y,w,h,8)}${detached||name!=="sidecar"?"":path("detail",line([side==="left"?x+w:x,y+h/2],[side==="left"?plan.hull.x:plan.hull.x+plan.hull.w,y+h/2]))}${
    facings.map(row=>armorMark(row,at.marks.get(row.facing),selected===`${name}:${row.facing}`)).join("")}</g>`};
}
/**
 * The owner's top-down wireframe, nose up. `vm` is buildVehicleSchematicVM's result, `fittings` wireframeFittings',
 * `selected` a facing ("front"), or a board's ("sidecar:front", "bedBox:front"); `words` the few localized words on it.
 */
export function wireframeSvg(vm,{fittings=[],selected="",words={}}={}) {
  const plan=blueprintLayout({body:vm.body,facings:vm.facings.map(row=>row.facing),bed:vm.truckBed}),{x,y,w,h}=plan.hull,boards=[];
  if(vm.sidecarBoard)boards.push(board(plan,"sidecar",vm.sidecarBoard.side,vm.sidecarBoard.facings,{selected,detached:!vm.sidecarBoard.attached}));
  if(vm.bedBoxBoard)boards.push(board(plan,"bedBox","right",vm.bedBoxBoard.facings,{selected}));
  return svg("ba-blueprint__svg",frame(plan,boards),[
    label(CENTRE,12,`▲ ${words.front??"FRONT"}`),label(x-34,y+4,words.left??"L"),label(x+w+34,y+4,words.right??"R"),
    hullShapes(plan),bodyParts(plan),tireMarks(vm.wheels,plan),drawFittings(plan,fittings),
    // A cycle's rider and sides are open to fire, whatever its front and rear armor.
    vm.centerlineExposed?`<g data-part="exposed">${path("exposed",line([CENTRE,y+40],[CENTRE,y+h-40]))}${vm.sidecarBoard?.side==="right"?label(x-8,y+h/2,words.exposed??"Exposed","end"):label(x+w+8,y+h/2,words.exposed??"Exposed","start")}</g>`:"",
    ...vm.facings.map(row=>armorMark(row,plan.marks.get(row.facing),selected===row.facing)),
    // The higher of a bus's two turrets fires over the other.
    vm.family==="bus"&&fittings.filter(part=>part.kind==="turret").length>1?(({at:[tx,ty]})=>label(tx,ty+3,"H"))(turretMark(plan,vm.higherTurret)):"",
    ...boards.map(entry=>entry.content)
  ].join(""));
}

// --- The Public Exterior ----------------------------------------------------------------------------------------------------
// One small sign for each class a firing port may be declared as.
const PORTS={
  smallBore:"M-3 3V-3H3V3Z",largeBore:"M-5 4V-4H5V4Z",rocket:"M-4 4L0-5L4 4Z",laser:"M0-5L4 0L0 5L-4 0Z",flamethrower:"M-4 4Q0-8 4 4Z",
  droppedSolid:"M-5 2H5M-5-2H5",droppedLiquid:"M0-5Q6 4 0 4Q-6 4 0-5Z",droppedGas:"M-5 2Q-2-4 0 0Q2-4 5 2Z",unclassified:"M-4-4L4 4M4-4L-4 4"
};
function portMark(plan,sidecar,port) {
  const corner=/^(front|rear)[-]?(Left|Right|left|right)$/.exec(port.mount),{x,y,w,h}=plan.hull;
  const place=()=>{
    if(port.sidecar&&sidecar){const mark=sidecar.marks.get(port.mount);if(mark)return mark.at(port.positionFraction);const {section}=sidecar;return [section.x+section.w*port.positionFraction,section.y+section.h/2];}
    if(TURRET_MOUNTS.includes(port.mount)){const {at:[tx,ty],r}=turretMark(plan,port.mount);return [tx+(port.positionFraction-0.5)*r*2,ty];}
    const mark=plan.marks.get(port.mount);
    if(mark)return mark.at(port.positionFraction);
    if(corner)return [(corner[2].toLowerCase()==="left"?x+6:x+w-6)+(port.positionFraction-0.5)*10,corner[1]==="front"?y+2:y+h-2];
    // Declared at a place this body has no facing for: shown on the middle, and named in the list.
    return [x+w*port.positionFraction,y+h/2];
  };
  const [px,py]=place();
  // The ring appears only within an inch, on an imitation port and on nothing else.
  return `<g class="ba-wireframe__port" data-port-class="${port.category}" transform="translate(${n(px)} ${n(py)})"><path d="${PORTS[port.category]??PORTS.unclassified}"/>${port.decoyObserved?`<circle class="ba-wireframe__decoy" cx="0" cy="0" r="8"/>`:""}</g>`;
}
/** The outside of a vehicle as anyone may see it. `vm` is buildPublicVehicleVM's result and the only thing drawn from. */
export function publicExteriorSvg(vm,{words={}}={}) {
  const plan=blueprintLayout({body:vm.body,facings:vm.facings.map(row=>row.facing),bed:vm.bed??""}),{x,y,w}=plan.hull,boards=[];
  const six=["front","rear","left","right","top","underbody"],outline=mark=>mark?path("edge",mark.d):"";
  const addBoard=(name,side)=>{const at=boardLayout(plan,side,six),{section}=at;boards.push({side,at,content:`<g class="ba-wireframe__board" data-board="${name}">${box("hull",section.x,section.y,section.w,section.h,8)}</g>`});return at;};
  const sidecar=vm.hasSidecar?addBoard("sidecar",vm.sidecarSide??"right"):null;
  if(vm.hasBedBox)addBoard("bedBox","right");
  return svg("ba-blueprint__svg",frame(plan,boards),[
    label(CENTRE,12,`▲ ${words.front??"FRONT"}`),label(x-34,y+4,words.left??"L"),label(x+w+34,y+4,words.right??"R"),
    hullShapes(plan),bodyParts(plan),tireMarks(vm.wheels??[],plan),
    ...vm.facings.filter(row=>!row.hiddenBehindBed).map(row=>outline(plan.marks.get(row.facing))),
    ...boards.map(entry=>entry.content),drawFittings(plan,vm.fittings),
    ...vm.ports.map(port=>portMark(plan,sidecar,port))
  ].join(""));
}

// --- The firing-arc inset ---------------------------------------------------------------------------------------------------
/**
 * The 7.5rem inset of one weapon's arc, nose up. `overlay` is firingArcPlan's, made for a counter at the origin that
 * faces up, in inches; `reach` how far out it was drawn. Blocked ground is outlined and dashed, never colour alone.
 */
export function arcInsetSvg(overlay,{reach=12}={}) {
  if(!overlay)return "";
  const {length,width}=overlay,points=[...overlay.arcs,...overlay.blocked,...(overlay.zone?[overlay.zone]:[])].flat();
  const far=Math.max(length,width,...(overlay.zone?points.map(Math.abs):[Math.min(reach,Math.max(...points.map(Math.abs),0))])),scale=52/Math.max(far,1e-6);
  const shape=list=>{const out=[];for(let i=0;i<list.length;i+=2)out.push(`${n(60+list[i]*scale)} ${n(60+list[i+1]*scale)}`);return `M${out.join("L")}Z`;};
  const wedge=(kind,list)=>`<path class="ba-arc__wedge--${kind}" d="${shape(list)}"/>`;
  const w=Math.max(6,width*scale),h=Math.max(9,length*scale);
  return `<svg class="ba-arc-inset" viewBox="0 0 120 120" aria-hidden="true" focusable="false">${overlay.arcs.map(arc=>wedge("active",arc)).join("")}${overlay.zone?wedge("active",overlay.zone):""}${overlay.blocked.map(arc=>wedge("blocked",arc)).join("")}${
    box("hull",60-w/2,60-h/2,w,h,2)}${path("detail",line([60,60],[60,60-h/2-4]))}</svg>`;
}
