// SPDX-License-Identifier: GPL-3.0-only
// The side view of the ground ahead (#980; docs/planning/ui-ux-workbench-spec.md, 3.5): path data for one small
// inline SVG and the same facts as lines of text. Pure: it takes the plain input of side-elevation.mjs and gives
// class roles and localization keys, never colours or markup. The drawing is a sketch, and the text says so.

const WIDTH=320,HEIGHT=88,GROUND=60,ABOVE=44,BELOW=18,MARGIN=6;
// Heights drawn where none is recorded, in feet. They are never stated.
const SKETCH={slope:5,ditch:4,climb:8,ceiling:15,flight:10,counter:4};
export const SIDE_ELEVATION_TRIGGERS=Object.freeze(["ramp","slope","ditch","water","climb","ceiling","edge"]);
export const SIDE_ELEVATION_ROLES=Object.freeze(["ground","path","water","danger","ok"]);

const tidy=value=>Number(Number(value).toFixed(1));
const known=value=>Number.isFinite(value);
const slopeWay=turn=>{const along=Math.cos(turn*Math.PI/180);return along>.5?"down":along<-.5?"up":"across";};
const rampFeet=({from,to,angle})=>(to-from)*Math.tan(Math.min(60,angle)*Math.PI/180)*15;

function readout(feature) {
  const {kind}=feature,line=(key,data={})=>({key:`BA.Elevation.${key}`,...data});
  if(kind==="ramp")return line("Ramp",{degrees:tidy(feature.angle)});
  if(kind==="slope")return line({down:"SlopeDown",up:"SlopeUp",across:"SlopeAcross"}[slopeWay(feature.turn)]);
  if(kind==="ditch")return line(feature.hasRamp?"DitchRamp":"Ditch",{feet:tidy(feature.widthFeet)});
  if(kind==="water")return line("Water",{feet:tidy(feature.depthFeet)});
  if(kind==="climb")return known(feature.climbFeet)?line("ClimbHeight",{feet:tidy(feature.climbFeet)}):line("Climb");
  if(kind==="ceiling")return known(feature.heightFeet)?line("CeilingHeight",{feet:tidy(feature.heightFeet)}):line("Ceiling");
  return line(feature.down?"Drop":"Rise",{feet:tidy(feature.heightFeet)});
}

function sketch({length,reach,features,flight,climbing}) {
  const low=-length/2-.25,span=length+reach+.25,x=at=>MARGIN+(at-low)/span*(WIDTH-2*MARGIN),of=kind=>features.filter(row=>row.kind===kind);
  const edges=of("edge").sort((a,b)=>a.from-b.from);
  const lift=flight?known(flight.feet)?flight.feet:SKETCH.flight:climbing?climbing.height:0;
  const rise=edges.filter(edge=>edge.down===edge.from<=0).reduce((sum,edge)=>sum+edge.heightFeet,0),drop=edges.filter(edge=>edge.down===edge.from>0).reduce((sum,edge)=>sum+edge.heightFeet,0);
  const top=Math.max(12,lift+SKETCH.counter,rise,climbing?.top??0,...of("ramp").map(rampFeet),...of("climb").map(row=>row.climbFeet??SKETCH.climb),...of("ceiling").map(row=>row.heightFeet??SKETCH.ceiling));
  const up=ABOVE/top,down=Math.min(up,BELOW/Math.max(1,drop,...of("water").map(row=>row.depthFeet),of("ditch").length?SKETCH.ditch:0));
  // The ground's height changes at each edge; the counter's own ground is the datum.
  const level=at=>edges.reduce((feet,edge)=>feet+(edge.from>0?(at>edge.from?(edge.down?-1:1):0):(at<edge.from?(edge.down?1:-1):0))*edge.heightFeet,0);
  const y=feet=>Math.min(HEIGHT-4,Math.max(4,GROUND-feet*(feet<0?down:up)));
  const path=(...points)=>points.map(([at,height],index)=>`${index?"L":"M"}${x(at).toFixed(1)} ${y(height).toFixed(1)}`).join(" ");
  const shapes=[],draw=(role,d)=>shapes.push({role,d});
  // The ground, open where water or a ditch lies.
  const open=[...of("water"),...of("ditch")].sort((a,b)=>a.from-b.from),end=low+span;
  let at=low;
  const stretch=(from,to)=>{
    if(to-from<1e-6)return;
    const steps=edges.filter(edge=>edge.from>from&&edge.from<to).flatMap(edge=>[[edge.from,level(edge.from-1e-6)],[edge.from,level(edge.from+1e-6)]]);
    draw("ground",path([from,level(from+1e-6)],...steps,[to,level(to-1e-6)]));
  };
  for(const {from,to} of open){stretch(at,Math.max(at,from));at=Math.max(at,to);}
  stretch(at,end);
  for(const row of of("water")) {
    const middle=level((row.from+row.to)/2);
    draw("ground",path([row.from,middle],[row.from,middle-row.depthFeet],[row.to,middle-row.depthFeet],[row.to,middle]));
    draw("water",path([row.from,middle],[row.to,middle]));
  }
  for(const row of of("ditch")){const middle=level((row.from+row.to)/2);draw("danger",path([row.from,middle],[row.from,middle-SKETCH.ditch],[row.to,middle-SKETCH.ditch],[row.to,middle]));}
  for(const row of of("ramp")){const foot=level(row.from);draw("ground",path([row.from,foot],[row.to,foot+rampFeet(row)],[row.to,foot]));}
  for(const row of of("slope")) {
    const way=slopeWay(row.turn),foot=level(row.from);
    draw("ground",way==="up"?path([row.from,foot],[row.to,foot+SKETCH.slope],[row.to,foot]):way==="down"?path([row.from,foot],[row.from,foot+SKETCH.slope],[row.to,foot]):path([row.from,foot+SKETCH.slope/2],[row.to,foot+SKETCH.slope/2]));
  }
  for(const row of of("climb")){const foot=level(row.from),height=foot+(row.climbFeet??SKETCH.climb);draw("ok",path([row.from,foot],[row.from,height],[row.to,height],[row.to,foot]));}
  for(const row of of("ceiling"))draw("danger",path([row.from,row.heightFeet??SKETCH.ceiling],[row.to,row.heightFeet??SKETCH.ceiling]));
  for(const edge of edges)draw("danger",path([edge.from,level(edge.from-1e-6)],[edge.from,level(edge.from+1e-6)]));
  if(climbing)draw("ok",path([length/2+.05,0],[length/2+.05,climbing.top]));
  if(lift>0)draw("path",path([0,0],[0,lift]));
  const back=-length/2,front=length/2;
  draw("path",`${path([back,lift],[back,lift+SKETCH.counter*.7],[front-length/4,lift+SKETCH.counter*.7],[front,lift])} Z`);
  return shapes;
}

/**
 * The side view, or null when nothing around the counter calls for one. `signature` names what called for it, so a
 * view put away stays away until that changes; it is for the bar alone and is not shown.
 */
export function buildSideElevation(input=null,{dismissed=null}={}) {
  if(!input||!(input.length>0))return null;
  const {length,reach=3,flight=null,climbing=null}=input;
  const features=(input.features??[]).filter(row=>SIDE_ELEVATION_TRIGGERS.includes(row?.kind)&&known(row.from)&&known(row.to)).sort((a,b)=>a.from-b.from||a.to-b.to);
  if(!features.length&&!flight&&!climbing)return null;
  const signature=JSON.stringify([input.counter??"",flight?.kind??"",Boolean(climbing),[...new Set(features.map(row=>`${row.kind}:${row.id}`))].sort()]);
  const lines=[];
  if(flight)lines.push({...{jump:{key:"BA.Elevation.Jump"},fall:{key:"BA.Elevation.Fall"},heli:{key:"BA.Elevation.Helicopter"}}[flight.kind],
    whereKey:known(flight.feet)?"BA.Elevation.Height":"BA.Elevation.HeightUnknown",distance:known(flight.feet)?tidy(flight.feet):""});
  if(climbing)lines.push({key:"BA.Elevation.Climbing",whereKey:"BA.Elevation.ClimbProgress",distance:tidy(climbing.height),top:tidy(climbing.top)});
  for(const row of features) {
    const ahead=row.from-length/2;
    lines.push({...readout(row),...(ahead>.005?{whereKey:"BA.Elevation.Ahead",distance:Number(ahead.toFixed(2))}:{whereKey:"BA.Elevation.Here",distance:""})});
  }
  return {signature,dismissed:signature===dismissed,viewBox:`0 0 ${WIDTH} ${HEIGHT}`,shapes:sketch({length,reach,features,flight,climbing}),lines};
}
