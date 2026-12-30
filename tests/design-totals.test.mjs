// SPDX-License-Identifier: GPL-3.0-only
// The designer's live totals and linked problems (issue #38). The markup, focus and keys are checked in a browser by
// scripts/check-rendered-sheet.mjs; here, what the code reads and decides.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {unreadableProblems,designDraft,designErrorControl,designStatus,bindDesignTotals,bindEquipmentKeys} from "../module/sheets/design-totals.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const field=(name,value,{type="number",label=name,locked=false,...extra}={})=>({name,value,type,disabled:locked,validity:{valid:true},
  closest:selector=>selector==="label"?{childNodes:[{nodeType:3,textContent:label}]}:selector==="fieldset"?{querySelector:()=>({childNodes:[{nodeType:3,textContent:"Left"}]})}:null,...extra});
const form=(fields,{equipment=[],person=null}={})=>({
  querySelectorAll:selector=>selector==="[name]"?fields:selector.startsWith(".record-equipment")?equipment:[],
  querySelector:selector=>selector==='[data-input="person"]'?person:null});

test("a draft reads the editable design and armor fields, and leaves out fixed ones and anything unreadable",()=>{
  const blank=field("system.design.budget",""),draft=designDraft(form([
    field("system.design.body","van",{type:"select-one"}),field("system.design.radial","on",{type:"checkbox",checked:true}),
    field("system.design.plant","car1",{type:"select-one",locked:true}),field("system.design.wheels","6"),blank,
    field("system.design.engineMods","a",{type:"select-multiple",multiple:true,selectedOptions:[{value:"a"},{value:"b"}]}),
    field("system.armor.front.max","12"),field("system.armor.front.value","3"),field("system.sidecarArmor.left.metalMax","2"),field("system.speed","40")]));
  assert.deepEqual([draft.design,draft.armor,draft.sidecarArmor],[{body:"van",radial:true,wheels:6,engineMods:["a","b"]},{front:{max:12}},{left:{metalMax:2}}]);
  assert.deepEqual(draft.unreadable,[blank]);
  // A field in a saved-edit conflict is still read, unless its number cannot be.
  const conflict=(value,extra={})=>field("system.design.budget",value,{validity:{valid:false,customError:true,...extra}}),read=input=>{const {design,unreadable}=designDraft(form([input]));return [design.budget,unreadable.length];};
  assert.deepEqual([read(conflict("5")),read(conflict("")),read(conflict("-5",{rangeUnderflow:true})),read(conflict("1.5",{stepMismatch:true}))],[[5,0],[undefined,1],[undefined,1],[undefined,1]]);
});

test("each unreadable armor field has its own problem, named by its side",()=>{
  const side=(name,legend)=>field(name,"",{label:"Maximum",closest:selector=>selector==="fieldset[disabled]"?null:({childNodes:[{nodeType:3,textContent:"Maximum"}],querySelector:()=>({childNodes:[{nodeType:3,textContent:legend}]})})});
  const fields=[side("system.armor.front.max","Front"),side("system.armor.rear.max","Rear"),side("system.sidecarArmor.front.max","Front"),side("system.bedBoxArmor.front.max","Front")];
  const problems=unreadableProblems(designDraft(form(fields)).unreadable);
  assert.deepEqual([...problems.values()].map(cause=>cause.label),["Front: Maximum","Rear: Maximum","Sidecar Front: Maximum","Armored box Front: Maximum"]);
  assert.deepEqual([...problems.values()].map(cause=>cause.control),fields);
});

test("bindDesignTotals watches bedBoxArmor inputs alongside design, armor, and sidecarArmor",()=>{
  const listeners=new Map();
  const boxInput=field("system.bedBoxArmor.front.max","5",{addEventListener:(type,cb)=>{listeners.set(type,cb);}});
  const status={textContent:""},list={hidden:false,contains:()=>false,replaceChildren(){},querySelectorAll:()=>[]};
  const root={
    ownerDocument:{activeElement:null,createElement:()=>({append(){},setAttribute(){},dataset:{}})},
    querySelector:selector=>selector==="[data-design-errors]"?list:selector==="[data-design-status]"?status:null,
    querySelectorAll:selector=>selector==="[name]"?[boxInput]:[]
  };
  const drafts=[];
  bindDesignTotals(root,"sheet",draft=>{drafts.push(draft.bedBoxArmor.front.max);return {weight:0,maxLoad:100,cost:0,usedSpaces:0,spaces:10,acceleration:5,topSpeed:60,handlingClass:3,errors:[]};});
  assert.deepEqual(drafts,[5]);
  assert.equal(listeners.has("input"),true);
  assert.equal(listeners.has("change"),true);
  boxInput.value="12";
  listeners.get("input")();
  assert.deepEqual(drafts,[5,12]);
});

test("the totals of a draft are worked out without changing the vehicle",()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const before=car.toObject(),saved=designFor(car),typed=designFor(car,undefined,{design:designDraft(form([field("system.design.body","luxury",{type:"select-one"}),field("system.design.budget","1")])).design});
  assert.notEqual(typed.cost,saved.cost);
  assert.ok(typed.errors.includes("Budget exceeded."));assert.ok(!saved.errors.includes("Budget exceeded."));
  assert.deepEqual(car.toObject(),before);
});

test("a problem leads to the field that causes it, or to the next one still open to change",()=>{
  const button={disabled:false,closest:()=>null},person={disabled:false,closest:()=>null};
  const fields=locked=>[field("system.design.body","van",{label:"Body",locked}),field("system.design.chassis","light",{label:"Chassis",locked}),field("system.design.budget","5",{label:"Budget"}),
    field("system.armor.left.max","0",{label:"Maximum"}),field("system.armor.right.max","4",{label:"Maximum"})];
  const target=(message,locked=false)=>{const found=designErrorControl(form(fields(locked),{equipment:[button],person}),message);return found&&[found.control.name??(found.control===person?"person":"equipment"),found.label];};
  assert.deepEqual(target("Budget exceeded."),["system.design.budget","Budget"]);
  assert.deepEqual(target("Maximum chassis load exceeded."),["system.design.chassis","Chassis"]);
  assert.deepEqual(target("Maximum chassis load exceeded.",true),["equipment","Equipment"],"the chassis is fixed after the first build");
  const cells=form([field("system.design.plant","car1"),field("system.design.highOutputCells","on")]);
  assert.equal(designErrorControl(cells,"High-output cells fit only the electric power plant of a cycle or a trike.").control.name,"system.design.highOutputCells");
  const power=locked=>designErrorControl(form([field("system.design.plant","car1",{locked})],{equipment:[button]}),"Insufficient power to move the loaded vehicle.").control;
  assert.equal(power(false).name,"system.design.plant");assert.equal(power(true),button,"the plant is fixed after the first build");
  assert.deepEqual(target("Interior space exceeded."),["system.design.body","Body"]);
  assert.deepEqual(target("Allocate one driver and count each gunner among the crew."),["person","Crew"]);
  assert.deepEqual(target("Cycles use front and rear armor and weapon mounts only."),["system.armor.right.max","Left: Maximum"],"the side that has armor");
  const ends=form([field("system.armor.front.max","5"),field("system.armor.rear.max","0")]);
  assert.equal(designErrorControl(ends,"Bumper spikes need armor on their facing.").control.name,"system.armor.rear.max","the end without armor");
  assert.deepEqual(target("Install only one brush blade."),["equipment","Equipment"]);
  assert.equal(designErrorControl(form([]),"Install only one brush blade."),null,"nothing here can be edited");
});

test("every pattern that links a problem to a field matches a message the rules still give",()=>{
  const read=folder=>readdirSync(new URL(folder,import.meta.url)).filter(name=>name.endsWith(".mjs")).map(name=>readFileSync(new URL(`${folder}${name}`,import.meta.url),"utf8")).join("\n");
  const rules=read("../module/rules/"),messages=[...rules.matchAll(/"([A-Z][^"\n]{12,})"/g),...rules.matchAll(/`([A-Z][^`\n]{12,})`/g)].map(match=>match[1]);
  const patterns=[...readFileSync(new URL("../module/sheets/design-totals.mjs",import.meta.url),"utf8").matchAll(/^ {2}\[\/(.+)\/(i?),\[/gm)];
  assert.equal(patterns.length,24);
  for(const [,body,flags] of patterns)for(const part of body.split("|"))assert.ok(messages.some(message=>new RegExp(part,flags).test(message)),part);
});

test("the count of problems is one short sentence",()=>{
  assert.deepEqual([[],["a"],["a","b"]].map(designStatus),["No design problems.","1 design problem.","2 design problems."]);
});

test("the search keys reach the matching presets and clear the box, and leave other keys alone",()=>{
  let handler,cleared=0,focused=0;const search={value:"gun",addEventListener:(_,callback)=>{handler=callback;}},select={options:[1],focus:()=>focused++};
  bindEquipmentKeys({search,select,clear:()=>cleared++});
  const press=(key,extra={})=>{let stopped=false;handler({key,preventDefault:()=>{stopped=true;},stopPropagation(){},...extra});return stopped;};
  assert.deepEqual([press("ArrowDown"),press("Enter"),focused],[true,true,2]);
  assert.deepEqual([press("a"),press("Tab"),press("Enter",{isComposing:true}),focused],[false,false,false,2]);
  select.options=[];assert.equal(press("ArrowDown"),true);assert.equal(focused,2,"no match, so focus stays");
  assert.deepEqual([press("Escape"),search.value,cleared],[true,"",1]);
  assert.equal(press("Escape"),false,"an empty box leaves Escape to the window");
});
