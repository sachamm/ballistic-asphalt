// SPDX-License-Identifier: GPL-3.0-only
// The side view (#980): what calls for it, what it says, what a player's view leaves out, and that its drawing is
// plain path data styled by classes in both themes and in forced colors.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sideElevationInput} from "../module/sheets/side-elevation.mjs";
import {buildSideElevation,SIDE_ELEVATION_ROLES,SIDE_ELEVATION_TRIGGERS} from "../module/sheets/view-models/side-elevation-vm.mjs";
import {buildTacticalBarContext} from "../module/sheets/tactical-bar-vm.mjs";
import {catalogFall} from "../module/rules/catalog-airborne.mjs";
import {fallStartRecord} from "../module/rules/falls.mjs";
import {staticSvgAndColorIssues} from "../scripts/content-rules.mjs";

const read=file=>readFileSync(new URL(`../${file}`,import.meta.url),"utf8");
const strings=JSON.parse(read("lang/en.json"));
const phrase=(key,data)=>key.split(".").reduce((value,part)=>value?.[part],strings).replace(/\{(\w+)\}/g,(match,name)=>data[name]??match);
const said=view=>view.lines.map(line=>`${phrase(line.key,line)}: ${phrase(line.whereKey,line)}`);
const FEATURES={
  ramp:{angle:30},slope:{turn:0},ditch:{widthFeet:10,hasRamp:false},water:{depthFeet:2},climb:{climbFeet:null},ceiling:{heightFeet:null},edge:{heightFeet:15,down:true}
};
const view=(features=[],extra={},options)=>buildSideElevation({counter:"Token.a",length:1,reach:3,features,flight:null,climbing:null,...extra},options);
const feature=(kind,extra={})=>({id:kind+"1",kind,from:1,to:2,...FEATURES[kind],...extra});
function checkDrawing(drawn) {
  const [width,height]=drawn.viewBox.match(/^0 0 (\d+) (\d+)$/).slice(1).map(Number);
  assert.ok(drawn.shapes.length>1);
  for(const {role,d} of drawn.shapes) {
    assert.ok(SIDE_ELEVATION_ROLES.includes(role),role);
    assert.match(d,/^M[\d.]+ [\d.]+( L[\d.]+ [\d.]+)+( Z)?$/);
    for(const [index,value] of d.match(/[\d.]+/g).map(Number).entries())assert.ok(value<=(index%2?height:width),`${role}: ${d}`);
  }
}

test("only the listed ground, a flight, a fall, a climb or a helicopter in the air calls for the view",()=>{
  assert.deepEqual([...SIDE_ELEVATION_TRIGGERS].sort(),Object.keys(FEATURES).sort());
  for(const kind of SIDE_ELEVATION_TRIGGERS)checkDrawing(view([feature(kind)]));
  for(const kind of ["jump","fall","heli"])for(const feet of [0,40,1500,null])checkDrawing(view([],{flight:{kind,feet}}));
  checkDrawing(view([],{climbing:{height:7.5,top:15}}));
  checkDrawing(view([feature("water",{from:-.5,to:3.5}),feature("ditch",{from:0,to:1}),feature("edge",{from:-.2,to:-.2,down:false}),
    feature("edge",{id:"e2",heightFeet:1500}),feature("ramp",{angle:89})]));
  assert.equal(view(),null);
  assert.equal(buildSideElevation(null),null);
  for(const kind of ["debris","obstacle","rubble","fixedObstacle","curb","crashBarrier","banked","paved","gravel","offroad","woods","brush","hole","pit","toString"])
    assert.equal(view([{id:"x",kind,from:1,to:2}]),null,kind);
});

test("the words give each thing, its size where one is recorded, and how far ahead it is",()=>{
  assert.deepEqual(said(view([feature("ramp"),feature("water",{from:-.5,to:.2})])),["Water, 2 ft deep: at the counter","Ramp, 30°: 0.5\" ahead"]);
  assert.deepEqual([0,180,90].map(turn=>said(view([feature("slope",{turn})]))[0].split(":")[0]),["Slope, downhill","Slope, uphill","Slope across the direction of travel"]);
  const mixed=view([feature("ditch",{hasRamp:true}),feature("ceiling"),feature("ceiling",{id:"c2",heightFeet:20}),feature("climb"),
    feature("climb",{id:"k2",climbFeet:12}),feature("edge"),feature("edge",{id:"e2",down:false})]);
  assert.deepEqual(said(mixed).map(line=>line.split(":")[0]),
    ["Ditch with a ramp, 10 ft wide","Ceiling","Ceiling, 20 ft up","Something to climb","Something to climb, 12 ft high","Drop of 15 ft","Rise of 15 ft"]);
  assert.deepEqual(said(view([],{flight:{kind:"heli",feet:45}})),["Flying: 45 ft above the ground"]);
  assert.deepEqual(said(view([],{flight:{kind:"jump",feet:null}})),["Jumping: height not recorded"]);
  assert.deepEqual(said(view([],{climbing:{height:7.5,top:15}})),["Climbing: 7.5 of 15 ft up"]);
  // Every line's words exist.
  for(const kind of SIDE_ELEVATION_TRIGGERS)for(const line of said(view([feature(kind)])))assert.doesNotMatch(line,/undefined|\{/);
});

test("a view put away stays away until something else calls for it",()=>{
  const {signature,dismissed}=view([feature("ramp")]);
  assert.equal(dismissed,false);
  assert.equal(view([feature("ramp",{from:.5})],{},{dismissed:signature}).dismissed,true,"the same ramp, nearer");
  assert.equal(view([feature("ramp"),feature("water")],{},{dismissed:signature}).dismissed,false);
  assert.equal(view([feature("ramp")],{counter:"Token.b"},{dismissed:signature}).dismissed,false);
  assert.equal(view([feature("ramp")],{flight:{kind:"jump",feet:4}},{dismissed:signature}).dismissed,false);
});

test("the bar carries the view in every tray but the GM's queue",()=>{
  const actor={uuid:"Actor.a",id:"a",type:"vehicle",name:"A",system:{design:{body:"midsize"},speed:10,crew:[]}};
  const input={state:{id:"e",active:true,turn:1,phase:1,participants:[actor.uuid]},actor,participants:[actor],actors:[actor],user:{id:"g",isGM:true},
    isVehicleOwner:true,trayOpen:true,elevation:{counter:"Token.a",length:1,reach:3,features:[feature("ramp")]}};
  const {signature}=buildTacticalBarContext({...input,activeTraySection:"move"}).tray.elevation;
  assert.equal(buildTacticalBarContext({...input,elevationDismissed:signature}).tray.elevation.dismissed,true);
  assert.equal(buildTacticalBarContext({...input,elevation:null}).tray.elevation,null);
  const queue=buildTacticalBarContext({...input,activeTraySection:"gm-queue"});
  assert.equal(queue.tray.isGmQueue,true);
  assert.equal(queue.tray.elevation,null);
});

// A scene with 100 pixels to the inch and a car at (3, 5) heading up the map.
function setup({isGM=false,speed=20,turnState={},type="vehicle",pedestrian,body="midsize",ruleset="classic-2014"}={}) {
  const user={id:isGM?"g":"p",isGM},regions=new Map(),walls=[];
  const scene={id:"s",grid:{size:100,distance:15},walls:{contents:walls},regions:{get:id=>regions.get(id),get contents(){return [...regions.values()];}}};
  const token={id:"t",uuid:"Scene.s.Token.t",parent:scene,elevation:0,toObject(){return {elevation:this.elevation,level:null};}};
  const actor={type,system:type==="vehicle"?{speed,design:{body},turnState}:{pedestrian}};
  const place=(id,terrain,[x,y,width,height],{hidden=false,visibility=0,ownership={default:0},elevation={bottom:null,top:null}}={})=>regions.set(id,{
    id,hidden,visibility,ownership,visible:false,testUserPermission:()=>false,
    toObject:()=>({_id:id,name:"Secret "+id,hidden,visibility,ownership,elevation,shapes:[{type:"rectangle",x:x*100,y:y*100,width:width*100,height:height*100}],
      flags:{"ballistic-asphalt":{terrain}}})});
  const wall=(id,y,dir=1,height=1,[left,right]=[2,4])=>walls.push({id,toObject:()=>({_id:id,c:[left*100,y*100,right*100,y*100],dir,move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:height}}})});
  const input=(rotation=0)=>sideElevationInput({token,actor,user,state:{active:true,id:"e",turn:2,phase:1,rules:{ruleset}},shape:{pose:{x:3,y:5,rotation},length:1,width:.5,scale:100}});
  return {place,wall,input,token,actor};
}
const spans=input=>input.features.map(({kind,from,to})=>[kind,Number(from.toFixed(3)),Number(to.toFixed(3))]);

test("the ground is read along the direction of travel, forward or in reverse, out to three inches",()=>{
  const {place,input}=setup();
  place("w",{kind:"water",depthFeet:2},[2,3,2,1]);
  place("far",{kind:"ditch",widthFeet:10},[2,0,2,1]);
  place("beside",{kind:"ditch",widthFeet:10},[4,3,1,1]);
  place("rubble",{kind:"rubble"},[2,4,2,1]);
  assert.deepEqual(spans(input()),[["water",1,2]]);
  assert.deepEqual(spans(input(180)),[]);
  const back=setup({speed:-10});
  back.place("w",{kind:"water",depthFeet:2},[2,3,2,1]);
  assert.deepEqual(spans(back.input(180)),[["water",1,2]]);
  // Ground under one side only is still under the counter.
  const side=setup();
  side.place("s",{kind:"slope",direction:90},[3.2,4,1,2]);
  assert.deepEqual(spans(side.input()),[["slope",-.5,1]]);
  assert.equal(side.input().features[0].turn,90);
});

test("ground is found under any part of the counter's width, however narrow, and not beside it (#980)",()=>{
  const {place,wall,input}=setup({isGM:true});
  place("w",{kind:"water",depthFeet:2},[3.08,3,.1,1]);
  place("beside",{kind:"ditch",widthFeet:10},[3.25,3,.1,1]);
  wall("short",2.5,1,1,[3.08,3.18]);
  wall("past",2.5,1,1,[3.25,3.4]);
  assert.deepEqual(input().features.map(({id,from,to})=>[id,Number(from.toFixed(3)),Number(to.toFixed(3))]),[["w",1,2],["short",2.5,2.5]]);
  // Two arms of one Region with a gap between them along the way.
  const bent=setup();
  bent.place("u",{kind:"water",depthFeet:2},[3.1,1.5,.05,.5]);
  bent.place("v",{kind:"water",depthFeet:2},[2.8,3.5,.05,.5]);
  assert.deepEqual(spans(bent.input()).sort((a,b)=>a[1]-b[1]),[["water",1,1.5],["water",3,3.5]]);
});

test("a hovercraft's side view looks the way it is carried, not the way it faces (#980)",()=>{
  const carried=(speed,vectorHeading=90)=>{
    const {place,input}=setup({speed,body:"hoverSmall",turnState:{hover:{vectorHeading}}});
    place("north",{kind:"ditch",widthFeet:10},[2,3,2,1]);
    place("east",{kind:"water",depthFeet:2},[4,4,1,2]);
    place("west",{kind:"slope",direction:270},[1,4,1,2]);
    return input();
  };
  assert.deepEqual(spans(carried(20)),[["water",1,2]]);
  assert.equal(carried(20).length,.5,"sideways, the counter is as long as it is wide");
  assert.deepEqual(spans(carried(-20)),[["slope",1,2]]);
  assert.equal(carried(-20).features[0].turn,0,"downhill the way it goes");
  assert.deepEqual(spans(carried(20,0)),[["ditch",1,2]]);
});

test("a ceiling counts above the counter; other ground only at its elevation",()=>{
  const {place,input}=setup();
  place("c",{kind:"ceiling"},[2,3,2,1],{elevation:{bottom:20,top:25}});
  place("r",{kind:"ramp",angle:30},[2,3,2,1],{elevation:{bottom:20,top:25}});
  place("below",{kind:"ceiling"},[2,3,2,1],{elevation:{bottom:-20,top:-10}});
  assert.deepEqual(input().features.map(({id,heightFeet})=>[id,heightFeet]),[["c",20]]);
});

test("a ceiling without a top is drawn and gives its height (#980)",()=>{
  const {place,input,token}=setup();
  place("c",{kind:"ceiling"},[2,3,2,1],{elevation:{bottom:20,top:null}});
  assert.equal(token.elevation,0);
  const drawn=buildSideElevation(input());
  checkDrawing(drawn);
  assert.ok(drawn.shapes.some(({role})=>role==="danger"),JSON.stringify(drawn.shapes));
  assert.deepEqual(said(drawn).map(line=>line.split(":")[0]),["Ceiling, 20 ft up"]);
});

test("side elevation includes public v14 Regions for a player without Observer permission (#980)",()=>{
  const {place,input}=setup();
  const water=(id,options)=>place(id,{kind:"water",depthFeet:2},[2,3,2,1],options);
  water("layer",{visibility:0});
  water("always",{visibility:2});
  water("unlocked",{visibility:4});
  water("gm",{visibility:1});
  water("observer",{visibility:3});
  water("hidden",{visibility:2,hidden:true});
  water("denied",{visibility:4,ownership:{default:0,p:0}});
  assert.deepEqual(input().features.map(row=>row.id).sort(),["always","layer","unlocked"]);
});

test("a player is told nothing of a Region they may not see or an edge their vehicle is not already over, and no names",()=>{
  for(const isGM of [false,true]) {
    const {place,wall,input}=setup({isGM});
    place("trap",{kind:"ditch",widthFeet:10},[2,3,2,1],{hidden:true});
    wall("drop",3.5);
    const found=input();
    assert.deepEqual(found.features.map(row=>row.kind),isGM?["ditch","edge"]:[]);
    assert.doesNotMatch(JSON.stringify(found),/Secret/);
  }
});

test("an edge under the vehicle is a drop or a rise by the way it is going (#980)",()=>{
  // The drop lies down the map, under the front of a car that faces it.
  const over=speed=>{
    const {wall,input}=setup({speed,turnState:{edgeCorner:{corner:"front-left",edge:"drop",scene:"s"}}});
    wall("drop",5.3);
    return input(180);
  };
  const seen=input=>input.features.map(({id,from,down})=>[id,Number(from.toFixed(3)),down]);
  assert.deepEqual(seen(over(10)),[["drop",.3,true]]);
  assert.deepEqual(seen(over(-10)),[["drop",-.3,false]],"backing away, the high side is ahead");
  assert.deepEqual(said(buildSideElevation(over(-10))),["Rise of 15 ft: at the counter"]);
  const [ground]=buildSideElevation(over(-10)).shapes.filter(({role})=>role==="ground"),heights=ground.d.match(/ ([\d.]+)(?= L|$)/g).map(Number);
  assert.ok(heights[0]>heights.at(-1),"the ground behind it is the lower: "+ground.d);
});

test("a falling vehicle without movement has finished its phase, as the rules count it (#980)",()=>{
  // One inch down under the Catalog rules: the phase it goes over, and the phase it lands in.
  const height=(speed,phase,extra={},linked=false)=>{
    const {token,actor}=setup({speed,turnState:{airborne:catalogFall({speed,at:{turn:2,phase:1},height:1}),...extra}});
    return sideElevationInput({token,actor,linked,user:{id:"p"},state:{active:true,id:"e",turn:2,phase,rules:{ruleset:"classic-2014"}},shape:{pose:{x:3,y:5,rotation:0},length:1,width:.5,scale:100}}).flight;
  };
  const {phases}=catalogFall({speed:0,at:{turn:2,phase:1},height:1});
  assert.deepEqual(height(0,1),{kind:"fall",feet:11.25});
  assert.deepEqual(height(0,phases),{kind:"fall",feet:0});
  assert.deepEqual(height(50,1),{kind:"fall",feet:15},"one with movement left is still at the edge's height");
  assert.deepEqual(height(50,1,{phase:"e:2:1",spent:1}),{kind:"fall",feet:11.25});
  assert.deepEqual(height(50,1,{},true),{kind:"fall",feet:11.25},"one that is towed or carried has none of its own");
});

test("the counter's own height comes from its saved flight, fall, climb or helicopter record",()=>{
  assert.equal(setup().input().flight,null);
  assert.deepEqual(setup({turnState:{heli:{airborne:true,altitude:3}}}).input().flight,{kind:"heli",feet:45});
  assert.equal(setup({turnState:{heli:{airborne:false,altitude:3}}}).input().flight,null);
  const falling=fallStartRecord({heightInches:4,speed:20,at:{turn:2,phase:1},id:"f"});
  assert.deepEqual(setup({turnState:{falling}}).input().flight,{kind:"fall",feet:60});
  assert.deepEqual(setup({turnState:{falling:{kind:"fall"}}}).input().flight,{kind:"fall",feet:null},"an unreadable record");
  const climber=setup({type:"driver",pedestrian:{climb:{encounter:"e",height:7.5,top:15,name:"Secret tower"}}}).input();
  assert.deepEqual([climber.climbing,climber.flight],[{height:7.5,top:15},null]);
  assert.equal(sideElevationInput({token:null}),null);
});

test("the template's drawing is hidden from assistive technology, carries classes only, and has its words beside it",()=>{
  const template=read("templates/tactical-bar.hbs"),[svg]=template.match(/<svg class="ba-elevation-svg"[\s\S]*?<\/svg>/);
  assert.match(svg,/ viewBox="\{\{tray\.elevation\.viewBox\}\}" aria-hidden="true" focusable="false"/);
  assert.doesNotMatch(svg,/#[0-9a-f]{3,8}\b|style=|currentColor|<script|\son\w+=|<use|data:|fill=|stroke=/i);
  assert.deepEqual(staticSvgAndColorIssues("templates/tactical-bar.hbs",template),[]);
  assert.match(template,/<\/svg>\s*<ul class="ba-elevation__label ba-elevation-readout">/);
  const [button]=template.match(/<button[^>]*barDismissElevation[^>]*>/);
  assert.match(button,/type="button"/);assert.match(button,/data-keyboard-focus="true"/);
  assert.match(button,/\{\{#if isCompact\}\} ba-elevation-dismiss--compact/);
});

test("strokes and words keep their contrast in both themes, and forced colors remap every part",()=>{
  const luminance=hex=>{const [r,g,b]=[1,3,5].map(at=>parseInt(hex.slice(at,at+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};
  const ratio=(a,b)=>{const [x,y]=[luminance(a),luminance(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
  const values=name=>[...read("styles/tokens.css").matchAll(new RegExp(`--ba-${name}: (#[0-9a-f]{6});`,"g"))].map(match=>match[1]);
  const ground=values("surface-inset"),forced=read("styles/forced-colors.css"),css=read("styles/tactical-bar.css");
  assert.equal(ground.length,2,"dark and light");
  for(const role of SIDE_ELEVATION_ROLES) {
    const strokes=values(`elevation-${role}`);
    assert.equal(strokes.length,2,role);
    // The light "ok" stroke is the lowest: 4.4565 to four places (stylesheet-accessibility.test.mjs).
    for(const [index,stroke] of strokes.entries())assert.ok(ratio(stroke,ground[index])>=4.4564,`${role}: ${ratio(stroke,ground[index])}`);
    assert.match(css,new RegExp(`\\.ba-elevation__${role} \\{[^}]*stroke: var\\(--ba-elevation-${role}\\)`));
    assert.match(forced,new RegExp(`\\.ba-elevation__${role} \\{ stroke: (CanvasText|Highlight); \\}`));
  }
  for(const [index,color] of values("text-primary").entries())assert.ok(ratio(color,ground[index])>=4.5);
  assert.match(css,/\.ba-elevation-dismiss--compact \{ min-height: 2rem; min-width: 2rem;/);
  assert.match(css,/max-width: min\(20rem, calc\(100vw - 1rem\)\)/);
});
