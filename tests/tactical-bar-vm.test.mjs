// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import {equal,match,ok,deepEqual,doesNotMatch} from "node:assert/strict";
import {rammerContact} from "../module/sheets/tactical-bar-inputs.mjs";
import {readFileSync} from "node:fs";
import {
	BAR_ACTION_PREFIX,
	BAR_RESERVED_ACTIONS,
	COLLISION_STAGES,
	DEFAULT_DRAWER_ID,
	MOVE_SLOT_DEFS,
	NO_SCENE_VIEWED_LABEL,
	ON_FOOT_COMPASS_CELLS,
	TACTICAL_BAR_APP_ID,
	TACTICAL_BAR_ROOT_ATTR,
	TACTICAL_BAR_TEMPLATE,
	UNBOUND_SCENE_LABEL,
	buildGateBadgeContext,
	buildInactiveLauncherContext,
	buildPhasePipsContext,
	buildTacticalBarContext as bar
} from "../module/sheets/tactical-bar-vm.mjs";
import {
	CommandGate,
	KeyboardPointPicker,
	MAP_CHANGED_REVALIDATING_NOTICE,
	OverrideLedger,
	PHASE5_DISCARD_WARNING,
	REMOTE_GUIDANCE_CONTROL_REFUSAL,
	REMOTE_OPERATOR_PHYSICAL_REFUSAL,
	SalvoComposer
} from "../module/sheets/tactical-bar-state.mjs";
import {HIDDEN_MOVER_NOTICE} from "../module/sheets/view-models/encounter-actions.mjs";

const VM=readFileSync(new URL("../module/sheets/tactical-bar-vm.mjs",import.meta.url),"utf8");
const HBS=readFileSync(new URL("../templates/tactical-bar.hbs",import.meta.url),"utf8");
const CSS=readFileSync(new URL("../styles/tactical-bar.css",import.meta.url),"utf8");
const FORCED_CSS=readFileSync(new URL("../styles/forced-colors.css",import.meta.url),"utf8");

const gm={id:"gm1",isGM:true},player={id:"p1",isGM:false};
// Attached skids and free angles belong to the Classic edition.
const rulesOf=ruleset=>({schemaVersion:1,profileId:"legacy-alpha",profileVersion:1,equipmentVersion:0,conformance:"unverified",informationMode:"public",options:{},ruleset}),classic=rulesOf("classic-2014");
const seat=(actorId="d1")=>({actorId,role:"driver"});
const camera=()=>({visible:true,orientation:"horizontal",side:"bottom",minimized:false,rect:{left:0,top:31,right:320,bottom:256,width:320,height:225}});
const phase1=(...ids)=>({active:true,id:"enc1",turn:1,phase:1,participants:ids.length?ids:["Actor.v1"]});
const crewed=(actor,...crew)=>({actor,actors:[...crew,actor],participants:[actor]});

function driverOf(id,name,{onFoot=false,seatedVehicle="",lastFired="",speed=5,spent=0,destroyed=false,hidden=false}={}) {
	return {
		id,
		uuid:`Actor.${id}`,
		name,
		type:"driver",
		hidden,
		system:{
			onFoot,
			seatedVehicle,
			lastFired,
			destroyed,
			health:{value:3,max:3},
			skills:{driving:1,gunner:1},
			pedestrian:{pace:"walk",encounter:"enc1",stamp:0,spent},
			speed
		}
	};
}

function carOf(id,name,{
	body="midsize",speed=30,handling=3,handlingStatus=3,acceleration=10,topSpeed=100,
	crew=[],sidecar=null,guidance=null,destroyed=false,built=true,hidden=false,
	spent=0,maneuvered=false,phase="enc1:1:1",heli=null,boat=null,armorStock=[],items=[],towing=null
}={}) {
	return {
		id,
		uuid:`Actor.${id}`,
		name,
		type:"vehicle",
		hidden,
		items,
		system:{
			speed,
			handling,
			handlingStatus,
			acceleration,
			topSpeed,
			destroyed,
			design:{body},
			crew,
			...(sidecar?{sidecar}:{}),
			...(guidance?{guidance}:{}),
			initialized:built,service:{armorStock},
			...(towing?{towing}:{}),
			turnState:{phase,spent,maneuvered,...(heli?{heli}:{}),...(boat?{boat}:{})}
		}
	};
}

if(process.env.BA_HANDLEBARS)test("Handlebars escapes names",async()=>{
	const {createRequire}=await import("node:module");
	const h=createRequire(import.meta.url)(process.env.BA_HANDLEBARS);
	match(h.compile(HBS)(bar({user:gm,scene:{id:"s",name:"<b>"}})),/&lt;b&gt;/);
});
function renderBar(context) {
	const partials=new Map();
	const source=HBS.replace(/{{#\*inline "(\w+)"}}([\s\S]*?){{\/inline}}/g,(_,name,body)=>{
		partials.set(name,body);
		return "";
	});
	const expand=text=>text.replace(/{{> (\w+)}}/g,(_,name)=>{ok(partials.has(name),"Unknown partial "+name);return expand(partials.get(name));});
	const template=expand(source);
	const tokens=template.replace(/\{\{!--[\s\S]*?--\}\}/g,"").split(/(\{\{[^}]+\}\})/);
	const root=[],stack=[];
	let body=root;
	for(const token of tokens) {
		if(!token.startsWith("{{")){body.push(token);continue;}
		const expr=token.slice(2,-2).trim();
		if(expr.startsWith("#")){
			const [kind,path]=expr.slice(1).split(/\s+/);
			ok(["if","unless","each","with"].includes(kind));
			const block={kind,path,yes:[],no:[]};
			body.push(block);
			stack.push(body);
			body=block.yes;
		}else if(expr==="else")body=stack.at(-1).at(-1).no;
		else if(expr.startsWith("/")){
			body=stack.pop();
			equal(body.at(-1).kind,expr.slice(1));
		}else body.push({path:expr});
	}
	equal(stack.length,0);
	const render=(nodes,ctx)=>nodes.map(node=>{
		if(typeof node==="string")return node;
		const {path,kind,yes,no}=node;
		const value=path==="this"?ctx:path.split(".").reduce((obj,key)=>obj?.[key],ctx);
		if(!kind)return value??"";
		const present=Array.isArray(value)?value.length>0:Boolean(value);
		if(kind==="each"&&present)return value.map(item=>render(yes,item)).join("");
		if(kind==="with"&&present)return render(yes,value);
		return render(present!==(kind==="unless")?yes:no,ctx);
	}).join("");
	return render(root,context);
}

function parseRootElements(html) {
	const cleaned=html.replace(/<!--[\s\S]*?-->/g,"").trim();
	const tagRe=/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g;
	const voidTags=new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr","circle","path","rect","line","polygon","polyline"]);
	let depth=0,roots=0,m;
	const stack=[];
	while((m=tagRe.exec(cleaned))!==null) {
		const [,slash,rawTag,attrs]=m;
		const tag=rawTag.toLowerCase();
		const selfClose=/\/\s*$/.test(attrs)||voidTags.has(tag);
		if(slash) {
			const popped=stack.pop();
			equal(popped,tag);
			depth--;
		} else {
			if(depth===0)roots++;
			if(!selfClose){stack.push(tag);depth++;}
		}
	}
	equal(stack.length,0);
	return roots;
}

test("Launcher without a scene offers world vehicles and View scene",()=>{
	const car=carOf("v1","Patrol Sedan",{built:true});
	const ctx=bar({
		state:{active:false},
		user:gm,
		scene:null,
		candidates:[car],
		actors:[car]
	});
	equal(ctx.active,false);
	equal(ctx.isInactive,true);
	equal(ctx.launcher.visible,true);
	equal(ctx.launcher.sceneSummary,NO_SCENE_VIEWED_LABEL);
	equal(ctx.launcher.isWorldVehiclesOnly,true);
	equal(ctx.launcher.showViewScene,true);
	equal(ctx.launcher.canStart,true);
	equal(ctx.launcher.startLabel,"Start scene encounter");
});

test("Scene launcher warns about reservations and unbuilt cars",()=>{
	const driver=driverOf("d1","Alex",{onFoot:false,seatedVehicle:"Actor.v1"});
	const carA=carOf("v1","Car A",{crew:[seat()],built:true});
	const carB=carOf("v2","Car B",{crew:[seat()],built:false});
	const ctx=buildInactiveLauncherContext({
		state:{active:false},
		user:gm,
		scene:{id:"s1",name:"Arena Alpha"},
		candidates:[carA,carB],
		actors:[driver,carA,carB]
	});
	equal(ctx.hasScene,true);
	match(ctx.sceneSummary,/Arena Alpha/);
	equal(ctx.hasOccupancyConflict,false);
	equal(ctx.canStart,true);
	ok(ctx.warnings.some(w=>w.text==="Alex also has a reserved place in Car B."));
	ok(ctx.warnings.some(w=>w.kind==="unbuilt"&&w.text.includes("Car B")));
});

test("Launcher flags occupancy, shared gear, armor and legacy conflicts",()=>{
	const driver=driverOf("d1","Sam",{onFoot:false,seatedVehicle:""});
	const sharedGun={uuid:"Item.shared1",name:"Machine Gun"};
	const carA=carOf("v1","Car A",{crew:[seat()],items:[sharedGun],armorStock:[{refit:"r",remainingPoints:5}]});
	const carB=carOf("v2","Car B",{crew:[seat()],items:[sharedGun]});
	const ctx=buildInactiveLauncherContext({
		state:{active:false},
		user:gm,
		scene:{id:"s1",name:"Arena Alpha"},
		candidates:[carA,carB],
		actors:[driver,carA,carB],
		launcher:{legacyConflicts:["Legacy double occupancy in saved encounter."]}
	});
	equal(ctx.canStart,false);
	equal(ctx.hasOccupancyConflict,true);
	equal(ctx.showConflictDiagnostic,true);
	equal(ctx.showRepairRoster,true);
	equal(ctx.showLegacyReconciliation,true);
	ok(ctx.refusals.some(r=>r.kind==="physical-occupancy"));
	ok(ctx.refusals.some(r=>r.kind==="shared-equipment"));
	ok(ctx.refusals.some(r=>r.kind==="paid-armor"&&r.vehicleUuid==="Actor.v1"));
});

test("Non-GM launcher is hidden",()=>{
	const ctx=bar({state:{active:false},user:player,scene:null});
	equal(ctx.launcher.visible,false);
	equal(ctx.launcher.canStart,false);
	equal(ctx.showRestingBarContent,false);
});

test("Gate recovery, timeout unlock and scene availability",()=>{
	const gate=new CommandGate({timeoutMs:15_000});
	const started=gate.begin({action:"attack",actorUuid:"Actor.v1",vehicleUuid:"Actor.v1",now:1000});
	equal(started.ok,true);
	gate.resolveGmQuery("Actor.v1",{status:"partial",messageId:"msg-1",now:1500});
	const partialBadge=buildGateBadgeContext({
		state:{active:true,id:"enc1",turn:3,phase:2,scene:"s1"},
		mode:"fire",
		gateEntry:gate.getEntry("Actor.v1"),
		hasActiveGM:true,
		boundScene:true
	});
	equal(partialBadge.clockLabel,"T3·P2 · F");
	equal(partialBadge.statusLabel,"Recovery required");
	equal(partialBadge.tone,"warn");
	match(partialBadge.feedbackText,/Recovery required/);

	const gate2=new CommandGate({timeoutMs:15_000});
	gate2.begin({action:"move",actorUuid:"Actor.v2",vehicleUuid:"Actor.v2",now:1000});
	gate2.evaluateTimeouts({now:20_000});
	const unconfirmed=buildGateBadgeContext({
		state:{active:true,id:"enc1",turn:1,phase:1},
		mode:"move",
		gateEntry:gate2.getEntry("Actor.v2"),
		hasActiveGM:false,
		boundScene:false
	});
	equal(unconfirmed.statusLabel,"Unconfirmed — check Chat");
	equal(unconfirmed.showUnlock,true);
	equal(unconfirmed.availabilityNotice,"Waiting for active GM");

	const otherScene=buildGateBadgeContext({
		state:{active:true,id:"enc1",turn:1,phase:1,scene:"s1"},
		mode:"move",
		hasActiveGM:true,
		gmViewingOtherScene:true,
		boundScene:true
	});
	equal(otherScene.availabilityNotice,"GM is viewing another scene");

	const unbound=buildGateBadgeContext({
		state:{active:true,id:"enc1",turn:1,phase:1,scene:""},
		mode:"move",
		hasActiveGM:true,
		boundScene:false
	});
	equal(unbound.availabilityNotice,UNBOUND_SCENE_LABEL);
	equal(unbound.isUnboundScene,true);
});

test("Order disclosure and More folding",()=>{
	const d1=driverOf("d1","Driver One",{seatedVehicle:"Actor.v1"});
	const car=carOf("v1","Long Vehicle Name Exceeding Twenty Chars",{speed:15,crew:[seat()]});
	const state={active:true,id:"enc1",turn:2,phase:1,scene:"s1",participants:["Actor.v1"]};

	const closedCtx=bar({
		state,user:player,...crewed(car,d1),
		drawerOpen:false,drawerId:DEFAULT_DRAWER_ID,
		layoutInput:{viewportWidthPx:1280,viewportHeightPx:720}
	});
	equal(closedCtx.row1.orderButton.expanded,false);
	equal(closedCtx.row1.orderButton.controlsId,"");
	ok(closedCtx.row1.shortName.length<=20);

	const openFoldedCtx=bar({
		state,user:gm,...crewed(car,d1),
		drawerOpen:true,drawerId:DEFAULT_DRAWER_ID,moreOpen:true,
		layoutInput:{
			viewportWidthPx:1280,viewportHeightPx:720,
			leftObstructions:{sceneControls:{left:0,top:0,right:380,bottom:720,width:380,height:720}},
			rightObstructions:{sidebarTabs:{left:920,top:0,right:1280,bottom:720,width:360,height:720}}
		}
	});
	equal(openFoldedCtx.row1.orderButton.expanded,true);
	equal(openFoldedCtx.row1.orderButton.controlsId,DEFAULT_DRAWER_ID);
	equal(openFoldedCtx.row1.showMore,true);
	equal(openFoldedCtx.row1.foldedPhasePips,true);
});

test("15 mph phase schedule, towing and climb caveats",()=>{
	const car=carOf("v1","Road Sedan",{speed:15});
	const pips=buildPhasePipsContext({actor:car,state:{active:true,id:"enc1",turn:1,phase:1}});
	deepEqual(pips.pips.map(p=>p.inches),[1,0,0.5,0,0]);
	equal(pips.caption,"at current speed");

	const towedCar={...car,towed:true};
	const towedPips=buildPhasePipsContext({actor:towedCar,state:{active:true,id:"enc1",turn:1,phase:1}});
	ok(towedPips.pips.every(p=>p.state==="unavailable"));
	match(towedPips.caveat,/Towed or carried/);
});

test("Six tactical modes in priority order",()=>{
	const d1=driverOf("d1","Driver",{seatedVehicle:"Actor.v1"});
	const car=carOf("v1","Car",{speed:30,crew:[seat()]});
	const state=phase1();

	const jump={activeTraySection:"on-foot",trayOpen:true,jumpInfo:{offered:true}};
	const gmRec=bar({...jump,
		state,user:gm,...crewed(car,d1),
		phaseDebrisStatusValue:"fireStarted"
	});
	equal(gmRec.mode,"gm-recovery");
	equal(gmRec.modePriorityLevel,1);
	ok(gmRec.tray.isGmQueue);

	const waiting=bar({
		state,user:player,...crewed(car,d1),
		phaseDebrisStatusValue:"fireStarted"
	});
	equal(waiting.mode,"move");
	match(waiting.globalStatusNotice,/Waiting for GM/);

	const force=gateEntry=>bar({gateEntry,...jump,
		state,user:player,...crewed(car,d1),
		forcedState:{active:true,kind:"crash",label:"Crash Table Roll"}
	});
	const forced=force();
	ok(forced.tray.forced.canCommit);
	match(renderBar(force({status:"pending"})),/barCommitMove[^>]* disabled>/);
	equal(forced.mode,"forced-state");
	equal(forced.modePriorityLevel,2);
	ok(forced.tray.isForced);
	equal(forced.cancelIncompatiblePreviews,true);
	equal(forced.cancelIncompatibleOverrides,true);

	const push=bar({
		state,user:player,...crewed(car,d1),
		pendingPush:{dueThisPhase:true,isStruckDriver:true,side:"left",type:"t-bone",pivotSaved:false}
	});
	equal(push.mode,"pending-push");
	equal(push.modePriorityLevel,3);

	const ped=driverOf("d2","Runner",{onFoot:true});
	const onFoot=bar({
		state:{...state,participants:["Actor.d2"]},
		user:player,actor:ped,actors:[ped],participants:[ped]
	});
	equal(onFoot.mode,"on-foot");
	equal(onFoot.modePriorityLevel,4);

	const carDone=carOf("v1","Car",{speed:30,spent:1,crew:[seat()]});
	const fire=bar({
		state,user:player,...crewed(carDone,d1)
	});
	equal(fire.mode,"fire");
	equal(fire.modePriorityLevel,5);

	const move=bar({
		state,user:player,...crewed(car,d1)
	});
	equal(move.mode,"move");
	equal(move.modePriorityLevel,6);
});

test("Crew tab breakpoints, overflow and Fired badge",()=>{
	const d1=driverOf("d1","Driver",{seatedVehicle:"Actor.v1",lastFired:"enc1:1"});
	const d2=driverOf("d2","Gunner A",{seatedVehicle:"Actor.v1"});
	const d3=driverOf("d3","Gunner B",{seatedVehicle:"Actor.v1"});
	const car=carOf("v1","Van",{
		speed:30,
		crew:[seat(),{actorId:"d2",role:"gunner"},{actorId:"d3",role:"gunner"}]
	});
	const state=phase1();

	car.system.turnState.spent=1;
	const canFire=actingCrewId=>bar({state,user:player,...crewed(car,d1,d2,d3),actingCrewId}).tray.fire.available;
	ok(!canFire()&&canFire(d2.id));
	const narrow=bar({
		state,user:player,...crewed(car,d1,d2,d3),
		crewOverflowOpen:true,actingCrewId:d3.id,
		layoutInput:{
			viewportWidthPx:1280,viewportHeightPx:720,
			leftObstructions:{sceneControls:{left:0,top:0,right:260,bottom:720,width:260,height:720}},
			rightObstructions:{sidebarTabs:{left:1020,top:0,right:1280,bottom:720,width:260,height:720}}
		}
	});
	equal(narrow.row2.crewTabs.visibleTabs.length,2);
	equal(narrow.row2.crewTabs.visibleTabs.find(t=>!t.tabIndex).id,d3.id);
	equal(narrow.row2.crewTabs.overflowCount,1);
	equal(narrow.row2.crewTabs.overflowLabel,"+1");
	equal(narrow.row2.crewTabs.visibleTabs[0].fired,true);
	equal(narrow.row2.crewTabs.visibleTabs[0].firedLabel,"Fired");

	const wide=bar({
		state,user:player,...crewed(car,d1,d2,d3),
		layoutInput:{viewportWidthPx:1920,viewportHeightPx:1080}
	});
	equal(wide.row2.crewTabs.visibleTabs.length,3);
	equal(wide.row2.crewTabs.showOverflow,false);
});

test("Speed draft and vehicle-specific brake ladders",()=>{
	const d1=driverOf("d1","Driver",{seatedVehicle:"Actor.v1"});
	const rig=carOf("v1","Rig",{speed:50,crew:[seat()],towing:{trailerId:"Actor.t1"}});
	const items=[{system:{kind:"heavyBrakes",location:"body",durability:{value:5}}},{system:{kind:"brakeControl",durability:{value:1}}}];
	const state={active:true,id:"enc1",turn:1,phase:1,movementStarted:false,participants:["Actor.v1"]};

	const ctx=bar({
		state,user:player,actor:rig,items,actors:[d1,rig],participants:[rig],
		activeTraySection:"speed",trayOpen:true,speedDraft:{targetSpeed:35}
	});
	equal(ctx.tray.speed.available,true);
	equal(ctx.tray.speed.delta,-15);
	equal(ctx.tray.speed.brakeLadder.family,"ground");
	equal(ctx.tray.speed.brakeLadder.heavyBrakes,true);
	match(ctx.tray.speed.brakeLadder.towingWarning,/2d6 tire damage/);
	match(ctx.tray.speed.brakeLadder.brakeControlNote,/cancels ordinary braking/);

	for(const patch of [{location:"cargo"},{durability:{value:0}}]){
		Object.assign(items[1].system,{location:"body"},patch);
		ok(!bar({state,user:player,...crewed(rig,d1),items}).tray.speed.brakeLadder.brakeControlNote);
	}
	const dHeli=driverOf("dh1","Pilot",{seatedVehicle:"Actor.h1"});
	const heli=carOf("h1","Chopper",{body:"heliSmall",speed:40,crew:[seat("dh1")]});
	const heliCtx=bar({
		state:{...state,participants:["Actor.h1"]},user:player,...crewed(heli,dHeli),
		activeTraySection:"speed",trayOpen:true
	});
	equal(heliCtx.tray.speed.brakeLadder.family,"helicopter");
	equal(heliCtx.tray.speed.brakeLadder.maxFree,10);
	equal(heliCtx.tray.speed.brakeLadder.maxCrashRoll,15);
});

test("Nine moves, attached skid, forfeiture and oversized pivot",()=>{
	const d1=driverOf("d1","Driver",{seatedVehicle:"Actor.v1"});
	const coast=bar({state:phase1(),actor:carOf("v1","Car",{speed:30}),user:player,moveDraft:{kind:"bend"}}).tray.move;
	ok(!coast.canCommit&&coast.slots[0].available);
	const car65=carOf("v1","Fast Car",{speed:65,spent:0,maneuvered:false,phase:"enc1:1:3",crew:[seat()]});
	const stateP3={active:true,id:"enc1",turn:1,phase:3,participants:["Actor.v1"],rules:classic};

	// 65 mph P3 (1.5" allowance): 0.5" straight first warns maneuver forfeiture!
	const warnCtx=bar({
		state:stateP3,user:gm,...crewed(car65,d1),
		activeTraySection:"move",trayOpen:true,moveDraft:{kind:"straight",distance:0.5}
	});
	equal(warnCtx.tray.move.slots.length,9);
	equal(warnCtx.tray.move.allowsAttachedSkid,false);
	ok(warnCtx.tray.move.warnings.some(w=>w.code==="forfeit-maneuver"));

	const bent=carOf("v1","Fast Car",{speed:65,spent:1,maneuvered:true,phase:"enc1:1:3",crew:[seat()]});
	const align=()=>bar({state:stateP3,user:player,...crewed(bent,d1),moveDraft:{kind:"evenOut"}}).tray.move.canCommit;
	ok(!align());
	Object.assign(bent.system.turnState,{maneuverPhase:"enc1:1:3",maneuverToken:"t"});
	ok(align());
	bent.system.turnState.evenedOut="enc1:1:3";
	ok(!align());
	const okCtx=bar({
		state:stateP3,user:player,...crewed(bent,d1),
		activeTraySection:"move",trayOpen:true,moveDraft:{kind:"straight",distance:0.5}
	});
	equal(okCtx.tray.move.warnings.some(w=>w.code==="forfeit-maneuver"),false);

	const skidCtx=bar({
		state:stateP3,user:player,...crewed(car65,d1),
		activeTraySection:"move",trayOpen:true,moveDraft:{kind:"bend",distance:1,skid:1}
	});
	equal(skidCtx.tray.move.allowsAttachedSkid,true);
	equal(skidCtx.tray.move.skidOptions.length,4);
	match(skidCtx.tray.move.skidOptions[3].aimSummary,/barred/);
	ok(skidCtx.tray.move.warnings.some(w=>w.code==="controlled-skid"));

	const dSlow=driverOf("ds1","Compact Driver",{seatedVehicle:"Actor.v2"});
	const slowCar=carOf("v2","Compact",{body:"midsize",speed:2.5,crew:[seat("ds1")]});
	const compact=bar({
		state:phase1("Actor.v2"),
		user:player,...crewed(slowCar,dSlow),
		activeTraySection:"move",trayOpen:true,moveDraft:{kind:"pivot"}
	});
	const carPivot=compact.tray.move.slots.find(s=>s.id==="pivot");
	equal(carPivot.disabled,true);
	equal(compact.tray.move.canCommit,false);
	match(carPivot.disabledReason,/oversized/i);

	const dBus=driverOf("d2","Bus Driver",{seatedVehicle:"Actor.b1"});
	const slowBus=carOf("b1","Bus 40",{body:"bus40",speed:2.5,crew:[seat("d2")]});
	const bus=bar({
		state:phase1("Actor.b1"),
		user:player,...crewed(slowBus,dBus),
		activeTraySection:"move",trayOpen:true,moveDraft:{kind:"pivot"}
	});
	const busPivot=bus.tray.move.slots.find(s=>s.id==="pivot");
	equal(busPivot.disabled,false);
	equal(bus.tray.move.canCommit,true);
});

test("the Fire tray's arc control is a native toggle with its readout, for the vehicle's owner or the GM only (#955)",()=>{
	const car=carOf("v1","Laser Car",{speed:0,crew:[seat()]});
	const weapons=[{id:"w1",name:"Prow laser",mount:"front"},{id:"w2",name:"Tail laser",mount:"rear"}];
	const fire=opts=>bar({state:phase1(),user:player,isVehicleOwner:true,actor:car,participants:[car],weapons,trayOpen:true,...opts}).tray.fire;
	const firingArc={weaponId:"w2",ready:true,text:"Preview only. Tail laser, rear.",overlay:{}};
	equal(fire().weapons.map(w=>[w.canShowArc,w.arcPressed,w.arcText].join()).join("|"),"true,false,|true,false,");
	for(const viewer of [{},{user:gm,isVehicleOwner:false}])
		equal(fire({firingArc,...viewer}).weapons.map(w=>[w.arcPressed,w.arcText].join()).join("|"),"false,|true,Preview only. Tail laser, rear.");
	const refused=fire({isVehicleOwner:false,firingArc});
	equal(refused.concealmentNotice,"Only this vehicle's owner and the GM can see its exact weapons.");
	ok(!/Prow|Tail|"w1"|"w2"/.test(JSON.stringify(refused)));
	const button=HBS.match(/<button[^>]*data-action="barToggleFiringArc"[\s\S]*?<\/button>/)[0];
	for(const part of ['type="button"','data-keyboard-focus="true"','aria-pressed="{{#if arcPressed}}true{{else}}false{{/if}}"',"{{localize 'BA.TacticalBar.FiringArc'}}"])ok(button.includes(part),part);
	const {FiringArc,FiringArcFor}=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8")).BA.TacticalBar;
	ok(FiringArcFor.startsWith(FiringArc),"the spoken name begins with the visible one");
	ok(HBS.includes("data-firing-arc-readout>{{arcText}}</p>"));
});

test("Fire cards, salvo and override revalidation",()=>{
	const d1=driverOf("d1","Gunner",{seatedVehicle:"Actor.v1"});
	const car=carOf("v1","Rocket Car",{speed:30,spent:1,crew:[seat()]});
	const items=[{id:"w1",type:"weapon",name:"Variable Rocket Pod",system:{mount:"front",durability:{value:1},ammunition:{value:6,max:6},variablePod:true,kind:"projectile"}}];
	const salvo=new SalvoComposer({initialPrimary:{targetUuid:"Actor.t1",targetType:"body",side:"front",salvo:2}});
	salvo.addGroup({targetUuid:"Actor.t2",count:2});
	const ledger=new OverrideLedger();
	ledger.open({scope:{command:"attack",tokenUuid:"Token.1"},mapDefaults:{modifier:0}});
	ledger.setOverride("modifier",-2,{reason:"Smoke"});
	ledger.updateMapDefaults({modifier:-1});

	const fire=opts=>bar({
		state:phase1(),
		user:player,isVehicleOwner:true,actor:car,items,actors:[d1,car],participants:[car],
		targetSnapshot:{uuid:"Actor.t1",name:"Bandit",range:6.5,inArc:true,facing:"front"},
		activeTraySection:"fire",trayOpen:true,...opts
	});
	const ctx=fire({salvoComposer:salvo,overrideLedger:ledger,targets:[{uuid:"Actor.t1",name:"Bandit"}]});
	equal(ctx.tray.fire.available,true);
	equal(ctx.tray.fire.weapons.length,1);
	ok(ctx.tray.fire.weapons[0].disabled);
	const ready=opts=>fire(opts).tray.fire.weapons[0].available;
	equal(ctx.tray.fire.weapons[0].ammoLabel,"6/6");
	const gun=patch=>fire({items:[{type:"weapon",system:{...items[0].system,...patch}}]}).tray.fire.weapons[0];
	const ammunition={value:0,max:6};
	for(const patch of [{ammunition},{location:"cargo"},{durability:{value:0}}])ok(gun(patch).disabledReason);
	const loaded=gun({ammunition,magazines:[{id:"m",ammunition:{value:4,max:6}}]});
	ok(loaded.available);
	equal(loaded.ammoLabel,"4/6");
	const groups=[3,2,1].map(count=>({count}));
	equal(fire({salvo:{enabled:true,groups}}).tray.fire.salvo.groups.map(g=>g.penaltyLabel).join(),"0,-3,-5");
	ok(ready({salvoComposer:salvo}));
	ok(!ready({salvo:{enabled:true,valid:false}}));
	ok(!ready({targetSnapshot:{inArc:false}}));
	const off={targetSnapshot:{inArc:false}};
	ok(!ready({...off,weapons:[{}]}));
	ok(ready({...off,weapons:[{inArc:true}]}));
	ok(renderBar(ctx).includes("Bandit (body front)"));
	ok(renderBar(ctx).includes("Counter out of view (body"));
	const jumping=fire({jumpInfo:{offered:true},activeTraySection:"on-foot",allActionsOpen:true});
	const html=renderBar(jumping);
	ok(html.includes('data-verb="jumpFromVehicle"'));
	ok(html.includes('data-action="barJumpFromVehicle"'));
	equal(ctx.tray.fire.salvo.enabled,true);
	equal(ctx.tray.fire.salvo.groups.length,2);
	equal(ctx.tray.fire.salvo.groups[1].offset,2);
	equal(ctx.tray.fire.salvo.totalRockets,4);
	salvo.setAsPrimary(salvo.secondaries[0].groupId,{confirmed:true});
	const promoted=()=>fire({salvoComposer:salvo});
	ok(promoted().tray.fire.weapons[0].disabled);
	match(renderBar(promoted()),/barSalvoConfirmAim/);
	salvo.setPrimaryAim();
	ok(promoted().tray.fire.weapons[0].available);
	equal(ctx.tray.fire.overrides.dirtyRevalidationRequired,true);
	equal(ctx.tray.fire.overrides.notice,MAP_CHANGED_REVALIDATING_NOTICE);
});

test("Relative compass and low-speed jump",()=>{
	const ped=driverOf("d1","Runner",{onFoot:true});
	const ctx=bar({
		state:phase1("Actor.d1"),
		user:player,actor:ped,actors:[ped],participants:[ped],
		jumpInfo:{offered:true,side:"left",landingSquare:'X 2.125", Y 3.375"',injuryDice:0},
		returnVehicle:{uuid:"Actor.v1",name:"Road Buggy"},
		activeTraySection:"on-foot",trayOpen:true
	});
	const blocked=bar({actor:ped,user:player,state:{active:true,id:"e",turn:1,phase:1,participants:[ped.uuid]},gateEntry:{status:"pending"}});
	ok(blocked.tray.onFoot.compass[4].disabled);
	equal(ctx.tray.onFoot.compass.length,9);
	equal(ctx.tray.onFoot.usesRelativeStepsOnly,true);
	for(const cell of ctx.tray.onFoot.compass) {
		ok(cell.dx>=-1&&cell.dx<=1&&cell.dy>=-1&&cell.dy<=1);
	}
	equal(ctx.tray.onFoot.jump.injuryLabel,"no injury roll");
	equal(ctx.tray.onFoot.returnToVehicle.label,"Return to Road Buggy");
});

test("Collision stages and point snapping",()=>{
	const picker=new KeyboardPointPicker({mode:"exit",x:12.1,y:8.4,side:"left"});
	const ctx=bar({
		state:phase1(),
		user:gm,actor:carOf("v1","Car A"),participants:[carOf("v1","Car A")],
		collision:{
			stage:"gm-resolution",
			geometry:{border:true},
			defenderName:"Riley",
			boundaryDecision:{
				encounterId:"enc1",phase:1,contact:"Actor.v1|Actor.v2",
				tokenAUuid:"Token.A",tokenBUuid:"Token.B",defenderId:"user2",
				geometryRevision:7,selectedType:"t-bone"
			},
			pendingPush:{dueThisPhase:true,isStruckDriver:true,side:"left",type:"t-bone",pivotSaved:true}
		},
		pointPicker:picker,activeTraySection:"collision",trayOpen:true
	});
	equal(ctx.tray.collision.stage,"gm-resolution");
	equal(ctx.tray.collision.serializedPayload.type,"t-bone");
	equal(ctx.tray.collision.serializedPayload.sideA,"auto");
	equal(ctx.tray.collision.serializedPayload.sideB,"auto");
	match(ctx.tray.collision.boundaryDecision.attribution,/t-bone.*Riley/);
	equal(ctx.tray.collision.pendingPush.canChoose,false);
	equal(ctx.tray.collision.pendingPush.statusText,"Pivot saved — awaiting rammer movement");
	deepEqual(ctx.tray.collision.pendingPush.options.map(o=>o.value),["frontLeft","rearLeft"]);
	equal(ctx.tray.collision.pointPicker.x,12.125);
	equal(ctx.tray.collision.pointPicker.y,8.375);
});

test("Phase-end recovery matrix and phase 5 warning",()=>{
	const car=carOf("v1","Car",{speed:30,spent:1,phase:"enc1:1:5"});
	const baseState={active:true,id:"enc1",turn:1,phase:5,participants:["Actor.v1"]};
	baseState.reconcile=[{id:"x",text:"Apply damage"}];
	const pending=[{},{}];
	const hits=gmQueue=>bar({state:{...baseState,pending,resolvedHits:5},user:gm,actor:car,participants:[car],gmQueue}).tray.gmQueue.pendingHits;
	const queue=hits();
	equal(queue[0].key,"enc1:5");
	equal(queue[1].key,"");
	const reversed=hits({pendingHits:[...pending].reverse()});
	equal(reversed[0].key,"");
	equal(reversed[1].key,"enc1:5");
	equal(reversed[1].label,"Queued hit 1");
	pending.splice(0,2,{actorUuid:"Actor.v1",amount:4,side:"front"},{actorUuid:"Actor.gone",amount:2});
	equal(hits().map(h=>h.label).join("; "),"Queued hit 1 on Car: 4 damage, front; Queued hit 2 2 damage");
	equal(hits({pendingHits:[pending[1]]})[0].key,"");
	for(const status of ["fresh","use","debrisStarted","fireDone","discarded","fireStarted","damaged","discarding"]) {
		const blocked=["fireStarted","damaged","discarding"].includes(status);
		const ctx=bar({
			state:baseState,user:gm,actor:car,participants:[car],
			phaseDebrisStatusValue:status,activeTraySection:"gm-queue",trayOpen:true
		});
		equal(ctx.tray.gmQueue.showConfirmPhaseEnd,status==="fireStarted");
		equal(ctx.tray.gmQueue.showDiscardAndRerun,blocked);
		equal(ctx.tray.gmQueue.hasPhase5Warning,blocked);
		if(blocked)equal(ctx.tray.gmQueue.phase5Warning,PHASE5_DISCARD_WARNING);
		equal(ctx.tray.gmQueue.reconcileNotes[0].label,"Apply damage");
		equal(ctx.tray.gmQueue.canAdvance,!blocked,status);
		equal(ctx.tray.gmQueue.autoAdvance,false);
	}

	const unreadable=bar({
		state:baseState,user:gm,actor:car,participants:[car],
		phaseDebrisStatusValue:"damaged",phaseDebrisUnreadable:true,activeTraySection:"gm-queue",trayOpen:true
	});
	equal(unreadable.tray.gmQueue.unreadableDetails,true);
	ok(unreadable.tray.gmQueue.manualVerificationChecklist.length>=2);
});

test("Remote operator banner, sender and refusals",()=>{
	const op=driverOf("op1","Remote Ace",{onFoot:false,seatedVehicle:"Actor.sender1"});
	const sender=carOf("sender1","Command Van",{crew:[{actorId:"op1",role:"gunner"}]});
	const drone=carOf("drone1","RC Drone",{
		speed:30,crew:[],guidance:{senderId:"sender1",operatorId:"op1"}
	});
	const state=phase1("Actor.sender1","Actor.drone1");
	const ctx=bar({
		state,user:player,actor:drone,actors:[op,sender,drone],participants:[sender,drone],
		isVehicleOwner:true,isSenderOwner:true,
		jumpInfo:{offered:true,side:"left"},allActionsOpen:true,activeTraySection:"on-foot",trayOpen:true
	});
	equal(ctx.operator.isRemoteOperated,true);
	equal(ctx.operator.physicalOccupants.length,0);
	equal(ctx.operator.operatorBanner,"Remote operator — aboard Command Van");
	equal(ctx.operator.focusSenderTarget,"Actor.sender1");
	equal(ctx.operator.receiverPhysicalControlsAllowed,false);

	ok(!renderBar(ctx).includes('data-action="barJumpFromVehicle"'));
	equal(ctx.tray.onFoot.jump.disabled,true);
	equal(ctx.tray.onFoot.jump.disabledReason,REMOTE_OPERATOR_PHYSICAL_REFUSAL);
	for(const actionId of ["takeControl","switchDriver","programAutopilot"]) {
		const verb=ctx.row2.overflowVerbs.find(v=>v.id===actionId);
		ok(verb);
		equal(verb.disabled,true);
		equal(verb.disabledReason,REMOTE_GUIDANCE_CONTROL_REFUSAL);
	}
});

test("Dock collapse and camera recovery breakpoints",()=>{
	const car=carOf("v1","Car",{speed:30});
	const state=phase1();

	const normalCam=bar({
		state,user:player,actor:car,participants:[car],trayOpen:true,
		layoutInput:{
			viewportWidthPx:320,viewportHeightPx:256,rootPx:16,
			cameraDock:camera()
		}
	});
	equal(normalCam.isDocked,true);
	equal(normalCam.collapsedDockBar,true);
	equal(normalCam.panelOpen,true);
	equal(normalCam.spaceRecovery.insufficientSpace,true);
	equal(normalCam.spaceRecovery.canMinimizeCameraDock,true);
	equal(normalCam.spaceRecovery.canCollapsePanel,true);

	const minCam=bar({
		state,user:player,actor:car,participants:[car],panelOpen:true,
		layoutInput:{
			viewportWidthPx:320,viewportHeightPx:256,rootPx:32,
			cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:true,rect:{left:0,top:176,right:320,bottom:256,width:320,height:80}}
		}
	});
	equal(minCam.spaceRecovery.insufficientSpace,true);
	equal(minCam.spaceRecovery.canMinimizeCameraDock,false);
	equal(minCam.spaceRecovery.canCollapsePanel,true);

	const shortWide=bar({
		state,user:player,actor:car,participants:[car],panelOpen:true,
		layoutInput:{viewportWidthPx:1366,viewportHeightPx:650,rootPx:16}
	});
	equal(shortWide.isDocked,true);
	equal(shortWide.isCompact,true);
	equal(shortWide.collapsedDockBar,false);
	equal(shortWide.spaceRecovery.insufficientSpace,false);
});

test("Hidden movers are redacted only for players",()=>{
	const ambush=carOf("secret99","Shadow Ambush Car",{speed:60,hidden:true});
	const patrol=carOf("v1","Player Sedan",{speed:30});
	const state=phase1("Actor.secret99","Actor.v1");

	const playerCtx=bar({
		state,user:player,actor:patrol,candidates:[ambush],participants:[ambush,patrol],trayOpen:true
	});
	equal(playerCtx.showHiddenNotice,true);
	equal(playerCtx.hiddenNotice,HIDDEN_MOVER_NOTICE);
	const serialized=JSON.stringify(playerCtx);
	equal(serialized.includes("Shadow Ambush Car"),false,"Hidden name must not leak to player VM");
	equal(serialized.includes("secret99"),false,"Hidden UUID must not leak to player VM");

	const gmCtx=bar({
		state,user:gm,actor:patrol,participants:[ambush,patrol],trayOpen:true
	});
	equal(gmCtx.showHiddenNotice,false);
	equal(gmCtx.hiddenNotice,"");
});

test("VM license, exports and global isolation",()=>{
	const header=VM.split("\n",5);
	ok(header.some(line=>line.includes("SPDX-License-Identifier: GPL-3.0-only")));
	doesNotMatch(VM,/^\s*export\s*\{/m,"No barrel export { }");
	doesNotMatch(VM,/^\s*export\s*\*/m,"No export *");
	doesNotMatch(VM,/^\s*export\s+default\b/m,"No export default");
	const code=VM.replace(/\/\/[^\n]*/g,"").replace(/\/\*[\s\S]*?\*\//g,"");
	for(const forbidden of [/\bgame\./,/\bui\./,/\bcanvas\./,/\bfoundry\./,/\bHooks\./,/\bdocument\./,/\bwindow\./,/\bglobalThis\./]) {
		doesNotMatch(code,forbidden);
	}
	equal(BAR_ACTION_PREFIX,"bar");
	deepEqual(BAR_RESERVED_ACTIONS,["close","tab","toggleControls"]);
	equal(TACTICAL_BAR_APP_ID,"ba-tactical-bar");
	equal(TACTICAL_BAR_ROOT_ATTR,"data-ba-app-root");
	equal(TACTICAL_BAR_TEMPLATE,"systems/ballistic-asphalt/templates/tactical-bar.hbs");
	equal(MOVE_SLOT_DEFS.length,9);
	equal(ON_FOOT_COMPASS_CELLS.length,9);
	equal(COLLISION_STAGES.length,4);
});

test("Template actions, focus, announcer and accessible names",()=>{
	const header=HBS.split("\n",5);
	ok(header.some(line=>line.includes("SPDX-License-Identifier: GPL-3.0-only")));

	doesNotMatch(HBS,/<\s*output\b/i,"Zero <output> elements allowed");

	const announcers=[...HBS.matchAll(/<[^>]*data-sheet-announcer[^>]*>/g)];
	equal(announcers.length,1,"Exactly 1 data-sheet-announcer");
	match(announcers[0][0],/role="status"/);
	match(announcers[0][0],/aria-live="polite"/);
	match(announcers[0][0],/aria-atomic="true"/);

	ok(HBS.includes("data-ba-dock-panel"));
	ok(HBS.includes("data-drawer-slot"));

	for(const match of HBS.matchAll(/data-action="([^"]+)"/g)) {
		const val=match[1];
		if(val.includes("{{"))continue;
		ok(val.startsWith(BAR_ACTION_PREFIX));
		equal(BAR_RESERVED_ACTIONS.includes(val),false);
	}

	for(const tagMatch of HBS.matchAll(/<(button|summary)\b([^>]*)>/gi)) {
		match(tagMatch[2],/data-keyboard-focus="true"/);
	}

	for(const svgMatch of HBS.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi)) {
		match(svgMatch[0],/aria-hidden="true"/);
		match(svgMatch[0],/focusable="false"/);
		doesNotMatch(svgMatch[0],/currentColor|#[0-9a-f]{3,6}\b|<script|\son[a-z]+=/i);
	}

	for(const btnMatch of HBS.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
		const [,attrs,inner]=btnMatch;
		const ariaMatch=/aria-label="([^"]+)"/.exec(attrs);
		if(!ariaMatch||ariaMatch[1].includes("{{"))continue;
		const visibleText=inner.replace(/<[^>]+>/g,"").replace(/\{\{[^}]+\}\}/g,"").replace(/\s+/g," ").trim();
		if(visibleText) {
			ok(
				ariaMatch[1].toLowerCase().includes(visibleText.toLowerCase()),
				`WCAG 2.5.3 Label-in-Name violation: aria-label="${ariaMatch[1]}" must include visible "${visibleText}"`
			);
		}
	}
});

test("Token styles, drawer, elevation and forced colors",()=>{
	const stripped=CSS.replace(/\/\*[\s\S]*?\*\//g,"");
	doesNotMatch(stripped,/#[0-9a-f]{3,8}\b/i,"Zero hardcoded hex colors in styles/tactical-bar.css");
	doesNotMatch(stripped,/!important\b/i,"Zero !important in styles/tactical-bar.css");
	doesNotMatch(stripped,/\bcurrentColor\b/i,"Zero currentColor in styles/tactical-bar.css");
	ok(CSS.includes(".ballistic-asphalt.ba-participant-drawer"),"Preserves .ba-participant-drawer");
	ok(CSS.includes(".ballistic-asphalt .ba-drawer-part"),"Preserves .ba-drawer-part");
	ok(CSS.includes(".ballistic-asphalt .ba-elevation-inset"),"Preserves .ba-elevation-inset");
	ok(FORCED_CSS.includes("@media (forced-colors: active)"));
	doesNotMatch(FORCED_CSS,/!important\b/i);
	doesNotMatch(FORCED_CSS,/\bcurrentColor\b/i);
});

test("Render launcher with occupancy conflict",()=>{
	const driver=driverOf("d1","Sam",{onFoot:false,seatedVehicle:""});
	const carA=carOf("v1","Car A",{crew:[seat()]});
	const carB=carOf("v2","Car B",{crew:[seat()]});
	const ctx=bar({
		state:{active:false},user:gm,scene:null,
		candidates:[carA,carB],actors:[driver,carA,carB],
		launcher:{legacyConflicts:["Legacy conflict"]}
	});
	const html=renderBar(ctx);
	equal(parseRootElements(html),1);
	ok(html.includes(NO_SCENE_VIEWED_LABEL));
	ok(html.includes('data-action="barViewScene"'));
	ok(html.includes('data-action="barOpenConflictDiagnostic"'));
	ok(html.includes('data-action="barOpenLegacyReconciliation"'));
	ok(html.includes('data-action="barStartEncounter"'));
	equal((html.match(/data-sheet-announcer/g)??[]).length,1);
});

test("Deluxe 1985 offers its set maneuvers, no attached skid and no sideways stop",()=>{
	const car=carOf("v1","Car",{speed:30,phase:"enc1:1:3",crew:[seat()]}),state={...phase1(),phase:3,rules:rulesOf("deluxe-1985")};
	const move=draft=>bar({state,user:player,...crewed(car,driverOf("d1","Driver",{seatedVehicle:"Actor.v1"})),
		activeTraySection:"move",trayOpen:true,moveDraft:draft});
	const bend=move({kind:"bend",angle:90,skid:1});
	equal(bend.tray.move.allowsAttachedSkid,false);
	equal(bend.tray.move.inputs.step.options.map(o=>o.value).join(),"-45,-90,45,90");
	equal(bend.tray.move.inputs.step.options.find(o=>o.selected).label,"90° right (D6)");
	ok(!bend.tray.move.inputs.fields.some(f=>f.field==="angle"));
	const html=renderBar(bend);
	ok(html.includes('<select data-field="angle"')&&!html.includes("data-attached-skid"));
	// An amount left from another maneuver falls back to the nearest one offered.
	equal(move({kind:"swerve",angle:-90}).tray.move.inputs.step.options.find(o=>o.selected).value,"-15");
	equal(move({kind:"special"}).tray.move.inputs.specials.map(o=>o.value).join(),"bootlegger");
	equal(move({kind:"straight"}).tray.move.inputs.step,null);
});

test("A refused entry stays in its field, and an ordinary contact offers the GM its resolution",()=>{
	const car=carOf("v1","Car",{crew:[seat()]}),crew=crewed(car,driverOf("d1","Driver",{seatedVehicle:"Actor.v1"}));
	const speed=invalidFields=>bar({state:phase1(),user:player,...crew,activeTraySection:"speed",trayOpen:true,
		invalidFields,fieldErrors:{speed:{value:"fast",error:"Enter a valid number."}}}).tray.speed;
	equal(speed(new Set(["speed"])).entry,"fast");
	equal(speed(new Set()).entry,"30");
	const contact={contact:"k",tokenAUuid:"a",tokenBUuid:"b",geometryRevision:"r1"};
	const collision=(user,extra={})=>bar({state:phase1(),user,...crew,collision:contact,activeTraySection:"collision",trayOpen:true,...extra});
	ok(renderBar(collision(gm)).includes('data-action="barResolveCollision"'));
	ok(!renderBar(collision(player)).includes('data-action="barResolveCollision"'));
	ok(renderBar(collision(player)).includes("The GM resolves this contact."));
	const answered={rammerConfirmed:true,rammerContact:rammerContact({contactKey:"k",tokenAUuid:"a",tokenBUuid:"b",geometryRevision:"r1"})};
	equal(collision(gm,answered).tray.collision.rammerChecked,true);
	equal(collision(gm,{...answered,collision:{...contact,geometryRevision:"r2"}}).tray.collision.rammerChecked,false);
	const verbs=c=>collision(player,{collision:c}).row2.verbs.map(v=>v.id);
	equal(verbs(contact)[0],"collision");
	// A targeted counter that is only nearby is no contact.
	const apart={...contact,touching:false},far=renderBar(collision(gm,{collision:apart}));
	ok(far.includes("These counters are not touching."));
	ok(!far.includes('data-action="barResolveCollision"'));
	ok(!verbs(apart).includes("collision"));
	ok(renderBar(collision(gm,{collision:{...contact,derived:{type:"head-on",faceA:"front",faceB:"front"}}})).includes("Head-on, front against front"));
});

test("The badge says why the last command was refused, and drops an old phase's outcome",()=>{
	const car=carOf("v1","Car",{speed:30,crew:[seat()]}),crew=crewed(car,driverOf("d1","Driver",{seatedVehicle:"Actor.v1"})),state=phase1();
	const at=`${state.id}:${state.turn}:${state.phase}`;
	const show=gateEntry=>bar({state,user:player,...crew,activeTraySection:"move",trayOpen:true,gateEntry:{key:"Actor.v1",action:"move",actorUuid:"Actor.v1",phase:at,...gateEntry}});
	const refused=show({status:"failed",refusal:"Movement contacts Foe <b>"});
	equal(refused.row1.gateBadge.statusLabel,"Refused");
	ok(renderBar(refused).includes("Refused: Movement contacts Foe"));
	const stale=show({status:"failed",refusal:"Too late",phase:"e:0:5"});
	equal(stale.row1.gateBadge.refusal,"");
	equal(stale.row1.gateBadge.statusLabel,"Move");
	// "Done" beside a move still owed would read as a finished move.
	equal(show({status:"complete"}).row1.gateBadge.statusLabel,"Move");
	equal(show({status:"pending",phase:"e:0:5"}).row1.gateBadge.statusLabel,"Waiting for GM");
});

test("Someone on foot can open the step tray to choose a pace, and has a pip for every phase of the ruleset",()=>{
	const walker=driverOf("d1","Walker",{onFoot:true});walker.system.pedestrian={pace:"stationary"};
	const foot=(extra={},ruleset="deluxe-1985")=>bar({state:{...phase1(),participants:["Actor.d1"],rules:{...phase1().rules,ruleset}},user:player,actor:{...walker,runningLimit:12.5},participants:[walker],isVehicleOwner:true,
		activeTraySection:"on-foot",trayOpen:true,...extra});
	const still=foot();
	equal(still.row2.verbs.find(v=>v.id==="step").available,true);
	equal(still.tray.onFoot.pace.pace,"stationary");
	equal(still.tray.onFoot.pace.running,null);
	equal(still.row1.phasePips.pips.length,10);
	equal(foot({},"classic-2014").row1.phasePips.pips.length,5);
	const run=foot({paceDraft:{pace:"run"}});
	equal(run.tray.onFoot.pace.running.value,"12.5");
	ok(renderBar(run).includes('data-action="barSetPace"'));
});

test("The launcher warns about a vehicle that was never built",()=>{
	const launch=built=>bar({user:gm,scene:{id:"s",name:"Arena"},candidates:[carOf("v1","Kit",{built})]}).launcher;
	ok(launch(false).warnings.some(w=>w.kind==="unbuilt"));
	ok(!launch(true).warnings.some(w=>w.kind==="unbuilt"));
});

test("Render desktop disclosure, badge, tabs and names",()=>{
	const d1=driverOf("d1","Driver One",{seatedVehicle:"Actor.v1"});
	// Speed 40 mph -> schedule [1, 1, 1, 0, 1], so Phase 2 owes 1" movement ("T3·P2 · M")
	const car=carOf("v1","Patrol Coupe",{speed:40,phase:"enc1:3:2",crew:[seat()]});
	const state={active:true,id:"enc1",turn:3,phase:2,scene:"s1",participants:["Actor.v1"],rules:classic};
	const ctx=bar({
		state,user:gm,...crewed(car,d1),
		gmMenuOpen:true,drawerOpen:true,drawerId:DEFAULT_DRAWER_ID,trayOpen:true,activeTraySection:"move",
		moveDraft:{kind:"bend",distance:1,skid:0.5}
	});
	const html=renderBar(ctx);
	equal(parseRootElements(html),1);
	match(html,/id="[^"]+-gm"><button[^>]+>GM Queue/);
	ok(html.includes('data-action="barToggleOrder"'));
	ok(html.includes('aria-expanded="true"'));
	ok(html.includes(`aria-controls="${DEFAULT_DRAWER_ID}"`));
	ok(html.includes("T3·P2 · M"));
	ok(html.includes('data-attached-skid'));
	ok(html.includes('data-action="barSelectSkid"'));
	ok(html.includes('role="tablist"'));
	ok(html.includes('role="tab"'));
	equal((html.match(/data-sheet-announcer/g)??[]).length,1);
	for(const btn of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
		const aria=/aria-label="([^"]+)"/.exec(btn[1]);
		if(!aria)continue;
		const visible=btn[2].replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim();
		if(visible)ok(aria[1].toLowerCase().includes(visible.toLowerCase()));
	}
});

test("Render collapsed dock, drawer, recovery and hidden notice",()=>{
	const hiddenFoe=carOf("hidden1","Secret Raider",{speed:60,hidden:true});
	const patrol=carOf("v1","Patrol Car",{speed:30});
	const state=phase1("Actor.hidden1","Actor.v1");
	const ctx=bar({
		state,user:player,actor:patrol,participants:[hiddenFoe,patrol],
		activePanel:"drawer",
		layoutInput:{
			viewportWidthPx:320,viewportHeightPx:256,rootPx:16,
			cameraDock:camera()
		}
	});
	const html=renderBar(ctx);
	equal(parseRootElements(html),1);
	ok(html.includes("data-ba-dock-panel"));
	ok(ctx.row1.orderButton.expanded);
	equal(ctx.row1.orderButton.controlsId,DEFAULT_DRAWER_ID);
	ok(html.includes("data-drawer-slot"));
	ok(html.includes("data-ba-dock-bar"));
	ok(html.includes("data-ba-dock-restore"));
	ok(html.includes('data-action="barMinimizeCameraDock"'));
	ok(html.includes('data-action="barCollapseDockPanel"'));
	equal((html.match(new RegExp(HIDDEN_MOVER_NOTICE.replace(".","\\."),"g"))??[]).length,1,"Single neutral hidden-mover notice");
	equal(html.includes("Secret Raider"),false,"Zero hidden actor name leakage in rendered HTML");
	equal((html.match(/data-sheet-announcer/g)??[]).length,1);
});

test("Collapsed panel retains navigation, boundary authority and launcher diagnostics",()=>{
	const driver=driverOf("d","Ann",{seatedVehicle:"Actor.v"});
	const car=carOf("v","Car",{speed:30,crew:[seat("d")],armorStock:[{refit:"r",remainingPoints:5}]});
	const dock={panelOpen:true,layoutInput:{viewportWidthPx:320,viewportHeightPx:256,rootPx:16}};
	const render=input=>renderBar(bar({...dock,...input}));
	doesNotMatch(render({user:player}),/data-ba-dock|Encounter Launcher/);
	const launcher=render({user:gm,candidates:[car],actors:[driver,car]});
	match(launcher,/under Campaign service on the vehicle.s sheet.*data-action="barOpenPaidArmor"/);
	match(launcher,/barStartEncounter[^>]* disabled/);
	car.system.service.armorStock=[{remainingPoints:5},{refit:"r",remainingPoints:0}];
	ok(!render({user:gm,candidates:[car],actors:[driver,car]}).includes("data-launcher-refusals"));
	for(const isDefender of [false,true]){
		const html=render({state:{active:true,id:"e",turn:1,phase:1,participants:[car.uuid]},
			user:player,...crewed(car,driver),activeTraySection:"collision",collision:{stage:"boundary",isDefender}});
		equal(parseRootElements(html),1);
		const panel=html.split("data-ba-dock-bar")[0];
		for(const action of ["barToggleOrder","barSelectCrew","barOpenTraySection"])ok(panel.includes(action),action);
		equal(panel.includes("barSelectBoundaryType"),isDefender);
	}
});

test("Even-out buttons show which step is chosen on each axis",()=>{
	const car=carOf("v1","Car",{speed:30,crew:[seat()]}),crew=crewed(car,driverOf("d1","Driver",{seatedVehicle:"Actor.v1"}));
	const {tray}=bar({state:phase1(),user:player,...crew,moveDraft:{kind:"evenOut",evenOutX:1}});
	equal(tray.move.evenOutAxes.filter(a=>a.selected).map(a=>a.label).join(),"X +1,Y 0");
	equal(tray.move.evenOutAxes.length,6);
});

test("the counter list stays while a vehicle without a counter is one of the choices (#950)",()=>{
	const car=carOf("v1","Car"),base={state:phase1("Actor.v1","Actor.v2"),user:player,actor:car,actors:[car],participants:[car]};
	const picker=actingChoices=>bar({...base,actingChoices}).row1.counterPicker;
	const bare=id=>({value:`Actor.${id}`,actorUuid:`Actor.${id}`,label:id}),drawn=id=>({value:`Scene.s.Token.${id}`,tokenUuid:`Scene.s.Token.${id}`,label:id});
	const both=picker([bare("v1"),bare("v2")]);
	equal(both.show,true);equal(both.chosen,true);
	deepEqual(both.options.map(row=>row.selected),[true,false]);
	equal(picker([bare("v1")]).show,false,"one choice needs no list");
	equal(picker([drawn("v1"),drawn("v2")]).show,false,"counters on the map are chosen there");
	const none=bar({...base,actor:null,actingChoices:[drawn("v1"),drawn("v2")]}).row1.counterPicker;
	equal(none.show,true);equal(none.chosen,false);ok(none.options.every(row=>!row.selected));
	match(HBS,/\{\{#if selected\}\} selected\{\{\/if\}\}/);
});

test("GM tools render in the active tray and controlled vehicle launcher only",()=>{
	const departure={uuid:"Actor.v",name:"Car",items:[],units:[],transfers:[],canWeigh:true};
	const inactive={state:{active:false},user:gm,hasActiveGM:true,scene:{id:"s"},departure};
	match(renderBar(bar(inactive)),/Record departure mass/);
	doesNotMatch(renderBar(bar({...inactive,user:player})),/Record departure mass/);
	const active={...inactive,state:{id:"e",active:true,phase:1,turn:1,participants:[]},trayOpen:true,activeTraySection:"gm-queue"};
	match(renderBar(bar(active)),/Apply firing weather/);
	doesNotMatch(renderBar(bar(active)),/Record departure mass/);
});
