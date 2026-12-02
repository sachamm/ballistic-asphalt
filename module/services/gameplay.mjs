import { movementSchedule, nextPhase, changeSpeed, maneuverDifficulty, consumeMovement } from "../rules/movement.mjs";
import { controlCheck, crashResult, damageHazard, recoverHandling, reflexBonus } from "../rules/handling.mjs";
import { movementPreview, counterCorners, overlaps, inArc, targetBearing } from "../rules/geometry.mjs";
import { attackModifiers, effectiveTargetSpeed, attackResult, spendShot, penetrateArmor, damageLayers, fireEndTurn } from "../rules/combat.mjs";
import { construction, FACINGS } from "../rules/construction.mjs";
import { collisionResult } from "../rules/collision.mjs";
import { finite, choice } from "../rules/validation.mjs";
import { PRESETS } from "../data/equipment.mjs";

const ID = "ballistic-asphalt";
const clone = value => foundry.utils.deepClone(value);
export const encounter = () => clone(game.settings.get(ID,"encounter"));
export const phaseKey = state => `${state.id}:${state.turn}:${state.phase}`;
const turnKey = state => `${state.id}:${state.turn}`;
const escape = value => foundry.utils.escapeHTML(String(value));
const primaryGM = () => game.users.activeGM?.id === game.user.id;
let commands = Promise.resolve();

export function designFor(actor) {
  const crew = actor.system.crew;
  return construction({ ...actor.system.design, crew: crew.filter(member => member.role !== "passenger").length || 1,
    gunners: crew.filter(member => member.role === "gunner").length,
    passengers: crew.filter(member => member.role === "passenger").length,
    armor: Object.fromEntries(FACINGS.map(face => [face,actor.system.armor[face].max])),
    metal: Object.fromEntries(FACINGS.map(face => [face,actor.system.armor[face].metalMax])),
    items: actor.items.contents.filter(item => item.system.kind !== "plant").map(item => item.toObject())
  });
}

function owned(actor, user) {
  if (!actor || !actor.testUserPermission(user,"OWNER")) throw new Error("You must own this vehicle.");
  if (actor.type !== "vehicle") throw new Error("This action requires a vehicle.");
}
function requireGM(user) { if (!user.isGM) throw new Error("Only the GM can perform this action."); }
function requireEncounter(actor, state) {
  if (!state.active || !state.participants.includes(actor.uuid)) throw new Error("Start an encounter including this vehicle first.");
  if (actor.system.destroyed) throw new Error("This vehicle is destroyed.");
}
function crewActor(actor, id, role) {
  const member = actor.system.crew.find(member => id ? member.actorId === id : member.role === role);
  const person = member ? game.actors.get(member.actorId) : undefined;
  if (!person || person.type !== "driver") throw new Error("Assign an appropriate crew member first.");
  if (person.system.health.value < 2) throw new Error("This crew member cannot act.");
  return person;
}
const skillOf = (person,key) => person.system[key] - (person.system.health.value === 2 ? 2 : 0);
const localState = (actor,state) => actor.system.turnState.phase === phaseKey(state) ? clone(actor.system.turnState) : {
  ...clone(actor.system.turnState),phase: phaseKey(state),spent: 0,maneuvered: false,maneuver: 0
};
async function roll(formula) {
  if (!/^(?:\d{1,3}d6(?:[+-]\d{1,3})?|\d{1,4})$/.test(formula)) throw new Error("Use a whole number or an Nd6 formula with an optional integer modifier.");
  const result = await new Roll(formula).evaluate();
  return { total: Math.max(0,result.total), dice: result.dice.flatMap(term => term.results.filter(result => result.active).map(result => result.result)) };
}
async function randomIndex(length) {
  if (length <= 1) return 0;
  const result = await new Roll(`1d${finite(length,"Location count",{min:2,max:100,integer:true})}`).evaluate();
  return result.total-1;
}
const saveEncounter = state => game.settings.set(ID,"encounter",state);
const facing = (source,target) => {
  const angle = targetBearing(source,target);
  return angle < 45 || angle > 315 ? "front" : angle < 135 ? "right" : angle < 225 ? "rear" : "left";
};

export async function requestAction(action, actorUuid, payload = {}) {
  if (!game.users.activeGM) throw new Error("An active GM is required to resolve shared gameplay actions.");
  return ChatMessage.create({
    content: `<p class="ba-command">${escape(action)}: awaiting GM resolution</p>`,
    flags: {[ID]: {command: {action,actorUuid,payload},status: "pending"}}
  });
}

export function registerGameplay() {
  game.settings.register(ID,"encounter",{scope: "world",config: false,type: Object,default: {active: false,id: "",turn: 1,phase: 1,participants: [],pending: []},onChange: () => {
    for (const actor of game.actors) for (const app of Object.values(actor.apps)) if (app.rendered) app.render({force: true});
  }});
  Hooks.on("createChatMessage", message => {
    if (!primaryGM() || message.getFlag(ID,"status") !== "pending" || !message.getFlag(ID,"command")) return;
    commands = commands.then(async () => {
      if (message.getFlag(ID,"status") !== "pending") return;
      await message.setFlag(ID,"status","running");
      try {
        const result = await execute(message.getFlag(ID,"command"),message.user);
        await message.update({content: `<article class="ba-result"><h3>Ballistic Asphalt</h3><p>${escape(result)}</p></article>`,[`flags.${ID}.status`]: "complete"});
      } catch (error) {
        await message.update({content: `<p class="ba-error">${escape(error.message)}</p>`,[`flags.${ID}.status`]: "failed"});
        ui.notifications.error(error.message);
      }
    }).catch(error => console.error("Ballistic Asphalt command processing",error));
  });
}

async function tokenFor(actor, uuid, user) {
  const token = uuid ? await fromUuid(uuid) : actor.getActiveTokens(false,true)[0];
  if (!token || token.documentName !== "Token" || token.actor?.uuid !== actor.uuid || !token.testUserPermission(user,"OWNER")) throw new Error("Select this vehicle's owned scene token first.");
  return token;
}
function tokenPose(token) {
  const grid = token.parent.grid;
  const scale = grid.size * 15 / grid.distance;
  if (!Number.isFinite(scale) || scale <= 0) throw new Error("Use a scene grid with a positive distance measured in feet.");
  return { scale, length: token.height * grid.size / scale,width: token.width * grid.size / scale,
    pose: {x: (token.x + token.width * grid.size/2)/scale,y: (token.y + token.height * grid.size/2)/scale,rotation: token.rotation} };
}
async function updatePose(token, pose, scale) {
  await token.update({x: pose.x * scale - token.width * token.parent.grid.size/2,y: pose.y * scale - token.height * token.parent.grid.size/2,rotation: pose.rotation},{animate: false});
}

export async function previewMove(actor, payload, user = game.user) {
  owned(actor,user);
  const token = await tokenFor(actor,payload.tokenUuid,user);
  const {scale,length,width,pose} = tokenPose(token);
  const result = movementPreview(pose,{...payload,length,width,reverse: actor.system.speed < 0});
  if (canvas.scene?.id !== token.parent.id) throw new Error("View the token's scene to preview movement.");
  clearPreview();
  const graphic = new PIXI.Graphics();
  graphic.lineStyle(3,0xf0ac52,0.95);
  graphic.beginFill(0xf0ac52,0.15);
  graphic.drawPolygon(counterCorners(result,length,width).flatMap(point => [point.x*scale,point.y*scale]));
  graphic.endFill();
  canvas.controls.addChild(graphic);
  game.ballisticAsphalt.preview = graphic;
  return result;
}
export function clearPreview() { game.ballisticAsphalt?.preview?.destroy(); if (game.ballisticAsphalt) game.ballisticAsphalt.preview = null; }

async function applyControl(actor, difficulty, table, state, travelHeading) {
  const check = controlCheck({speed: actor.system.speed,handling: actor.system.handling,difficulty,roll: (await roll("1d6")).total});
  const update = {"system.handling": check.handling};
  let summary = `handling ${check.handling}; ${check.target === 0 ? "no control roll required" : `control target ${check.target}, ${check.success ? "retained" : "lost"}`}`;
  if (!check.success) {
    const driver = crewActor(actor,null,"driver");
    let crash = crashResult({table,dice: (await roll("2d6")).total,speed: actor.system.speed,difficulty,skill: skillOf(driver,"driving")});
    if (crash.followup === true) {
      const followup = crashResult({table: 1,dice: (await roll("2d6")).total,speed: actor.system.speed,difficulty,skill: skillOf(driver,"driving")});
      crash = {...followup,fishtail: crash.angle};
    }
    const old = actor.system.turnState.crash;
    if (!old || crash.total >= old.total) update["system.turnState.crash"] = {...crash,travelHeading: travelHeading ?? 0,direction: (await roll("1d6")).total <= 3 ? -1 : 1,remaining: crash.kind === "vault" ? (await roll("1d6")).total : 0};
    summary += `; next movement: ${crash.kind}`;
  }
  await actor.update(update);
  return summary;
}

async function damageVehicle(actor, hit, state) {
  if (hit.tire !== undefined) {
    const index=finite(hit.tire,"Tire index",{min:0,max:actor.system.tires.length-1,integer:true});
    const tires=actor.system.tires.map(tire=>({...tire.toObject?.()??tire}));
    const amount=finite(hit.amount,"Tire damage",{min:0,integer:true});
    const was=tires[index].value;tires[index].value=Math.max(0,was-amount);
    const lost=was>0&&tires[index].value===0;
    await actor.update({"system.tires":tires,...(lost?{"system.handling":-6,"system.handlingClass":actor.system.handlingClass-3}:{})});
    return `${actor.name}: tire ${index+1} took ${amount} damage.`;
  }
  const side = choice(hit.side,FACINGS,"damage facing");
  const amount = finite(hit.amount,"Damage",{min: 0,integer: true});
  const data = actor.system;
  const armor = penetrateArmor({amount,plastic: data.armor[side].value,metal: data.armor[side].metal,laser: hit.laser,reflective: data.design.armorType.startsWith("reflective"),collision: hit.collision,dice: hit.dice ?? [],burst: hit.burst});
  const itemComponent = item => ({id: `item:${item.id}`,value: item.system.durability.value});
  const installed = actor.items.contents.filter(item => item.system.location !== "cargo");
  const weapons = mount => installed.filter(item => item.type === "weapon" && item.system.mount === mount).map(itemComponent);
  const crew = data.crew.map(member => game.actors.get(member.actorId)).filter(Boolean).map(person => ({id: `crew:${person.id}`,value: person.system.health.value + person.system.bodyArmor.value}));
  const plants = installed.filter(item => item.system.kind === "plant").map(itemComponent);
  const cargo = actor.items.contents.filter(item => item.system.location === "cargo").map(itemComponent);
  const internals = [plants,crew,cargo].filter(group => group.length);
  const opposite = {front:"rear",rear:"front",left:"right",right:"left",top:"underbody",underbody:"top"}[side];
  const farArmor = {id: `armor:${opposite}`,value: data.armor[opposite].value};
  const center = ["front","rear"].includes(side) ? (side === "front" ? internals : [...internals].reverse()) : [internals.flat()];
  const layers = hit.turret ? [weapons("turret")] : [weapons(side),...center,weapons(opposite),[farArmor]];
  const selections = [];
  for (const layer of layers) selections.push(await randomIndex(layer.length));
  const result = damageLayers(armor.remaining,layers,{collision: hit.collision,selections});
  const update = {[`system.armor.${side}.value`]: armor.plastic,[`system.armor.${side}.metal`]: armor.metal};
  const itemUpdates = [];
  for (const change of result.changes) {
    const [kind,id] = change.id.split(":");
    if (kind === "item") itemUpdates.push({_id:id,"system.durability.value":change.value});
    if (kind === "armor") update[`system.armor.${id}.value`] = change.value;
    if (kind === "crew") {
      const person = game.actors.get(id), loss = person.system.health.value + person.system.bodyArmor.value - change.value;
      const armorLoss = Math.min(person.system.bodyArmor.value,loss);
      await person.update({"system.bodyArmor.value":person.system.bodyArmor.value-armorLoss,"system.health.value":Math.max(0,person.system.health.value-(loss-armorLoss))});
    }
  }
  if (hit.fireModifier && (!data.design.armorType.toLowerCase().includes("fireproof") || armor.remaining > 0)) {
    const effects = [...(data.turnState.fireEffects ?? []),{modifier:hit.fireModifier,expires:state.turn+(hit.burnDuration ?? 0)}];
    update["system.turnState.fireEffects"] = effects;
  }
  await actor.update(update);
  if (itemUpdates.length) await actor.updateEmbeddedDocuments("Item",itemUpdates);
  const hazard = hit.collision ? 0 : damageHazard(amount);
  const driver = data.crew.find(member => member.role === "driver");
  if (hazard && driver && game.actors.get(driver.actorId)?.system.health.value >= 2) await applyControl(actor,hazard,2,state,hit.travelHeading);
  return `${actor.name}: ${amount} damage to ${side}; armor absorbed ${armor.absorbed}; ${armor.remaining} penetrated`;
}

async function buildVehicle(actor,state) {
  if (state.active && state.participants.includes(actor.uuid)) throw new Error("End the encounter before rebuilding or refilling a vehicle.");
  const stats = designFor(actor);
  if (!stats.valid) throw new Error(stats.errors.join(" "));
  const armor = clone(actor.system.armor);
  for (const face of FACINGS) {armor[face].value=armor[face].max;armor[face].metal=armor[face].metalMax;}
  const corners = stats.wheels === 2 ? ["front","rear"] : stats.wheels === 3 ? ["front","rear-left","rear-right"] : ["front-left","front-right","rear-left","rear-right",...(stats.wheels===6 ? ["rear-left","rear-right"] : [])];
  await actor.update({"system.armor":armor,"system.acceleration":stats.acceleration,"system.topSpeed":stats.topSpeed,"system.handlingClass":stats.handlingClass,"system.handling":stats.handlingClass,"system.reflex":0,"system.speed":0,"system.power":{value:stats.powerCapacity,max:stats.powerCapacity},"system.tires":corners.map((corner,i)=>({label:`Tire ${i+1}`,corner,value:stats.tireDP,max:stats.tireDP})),"system.burning":false,"system.destroyed":false,"system.turnState":{}});
  const plant = actor.items.find(item=>item.system.kind==="plant");
  const plantData = {name:"Power unit",type:"component",system:{kind:"plant",location:"frontPlant",weight:0,cost:0,spaces:0,durability:{value:stats.plantDP,max:stats.plantDP}}};
  if (plant) await plant.update(plantData); else await actor.createEmbeddedDocuments("Item",[plantData]);
  const reloads = actor.items.filter(item=>item.type==="weapon").map(item=>({_id:item.id,"system.ammunition.value":item.system.ammunition.max,"system.durability.value":item.system.durability.max,"system.lastFired":"","system.sustained":0}));
  if(reloads.length) await actor.updateEmbeddedDocuments("Item",reloads);
  return `Built and refilled ${actor.name}: ${stats.weight} lb, $${stats.cost}, acceleration ${stats.acceleration}, top speed ${stats.topSpeed} mph`;
}

async function startEncounter(user) {
  requireGM(user);
  if(encounter().active) throw new Error("End the current encounter before starting another.");
  const vehicles = canvas.scene ? canvas.scene.tokens.contents.filter(token=>token.actor?.type==="vehicle").map(token=>token.actor) : game.actors.filter(actor=>actor.type==="vehicle");
  const actors = [...new Map(vehicles.map(actor=>[actor.uuid,actor])).values()].filter(actor=>!actor.system.destroyed);
  if(!actors.length) throw new Error("Place at least one vehicle in the scene.");
  const state = {active:true,id:foundry.utils.randomID(),turn:1,phase:1,participants:actors.map(actor=>actor.uuid),pending:[],movementStarted:false};
  for(const actor of actors) {
    const driver = crewActor(actor,null,"driver");
    const reflex = reflexBonus((await roll("1d6")).total,skillOf(driver,"driving"));
    await actor.update({"system.reflex":reflex,"system.handling":actor.system.handlingClass+reflex,"system.turnState":{phase:phaseKey(state),spent:0,maneuvered:false,lastDirection:Math.sign(actor.system.speed)||1,stoppedTurn:actor.system.speed===0,fireEffects:[]}});
  }
  await saveEncounter(state);
  return `Encounter started with ${actors.length} vehicles. Turn 1, phase 1.`;
}

async function advancePhase(user,payload) {
  requireGM(user);
  const state = encounter();
  if(!state.active || payload.phase !== phaseKey(state)) throw new Error("The phase has changed; refresh before advancing.");
  const summaries = [];
  while(state.pending.length) {
    const hit = state.pending[0], target = await fromUuid(hit.actorUuid);
    if(target) summaries.push(await damageVehicle(target,hit,state));
    state.pending.shift(); await saveEncounter(state);
  }
  if(state.phase===5) for(const uuid of state.participants) {
    const actor = await fromUuid(uuid); if(!actor)continue;
    const driverMember=actor.system.crew.find(member=>member.role==="driver"),driver=driverMember && game.actors.get(driverMember.actorId);
    const skill=driver?.system.health.value>=2 ? skillOf(driver,"driving") : 0;
    const effects=(actor.system.turnState.fireEffects??[]).filter(effect=>effect.expires>=state.turn);
    const extinguisher=actor.items.find(item=>item.system.kind==="extinguisher"&&item.system.durability.value>0);
    const fire=fireEndTurn({burning:actor.system.burning,ignition:effects.reduce((sum,effect)=>sum+effect.modifier,0),ignitionRoll:(await roll("2d6")).total,extinguisher:extinguisher?.system.capacity??0,extinguisherRoll:(await roll("1d6")).total,explosive:actor.items.some(item=>item.system.explosive&&item.system.ammunition?.value>0),explosionRoll:(await roll("1d6")).total});
    const update={"system.handling":recoverHandling({handling:actor.system.handling,handlingClass:actor.system.handlingClass,skill,reflex:driver?.system.health.value>=2?actor.system.reflex:0}),"system.burning":fire.burning,"system.destroyed":actor.system.destroyed||fire.exploded,"system.turnState.fireEffects":effects.filter(effect=>effect.expires>state.turn),"system.turnState.stoppedTurn":actor.system.speed===0&&(actor.system.turnState.stoppedTurn||state.turn*5+5-(actor.system.turnState.stopStamp??state.turn*5+5)>=5)};
    if (["spin","roll"].includes(actor.system.turnState.crash?.kind)) update["system.speed"]=Math.sign(actor.system.speed)*Math.max(0,Math.abs(actor.system.speed)-20);
    if(fire.damage) {
      for(const face of FACINGS) update[`system.armor.${face}.value`]=Math.max(0,actor.system.armor[face].value-1);
      update["system.tires"]=actor.system.tires.map(tire=>({...tire.toObject?.()??tire,value:Math.max(0,tire.value-1)}));
      await actor.updateEmbeddedDocuments("Item",actor.items.map(item=>({_id:item.id,"system.durability.value":fire.exploded?0:Math.max(0,item.system.durability.value-1)})));
      for(const member of actor.system.crew) {const person=game.actors.get(member.actorId);if(person) await person.update({"system.health.value":fire.exploded?0:Math.max(0,person.system.health.value-(person.system.bodyArmor.value?0:1)),"system.bodyArmor.value":Math.max(0,person.system.bodyArmor.value-1)});}
    }
    const plant=actor.items.find(item=>item.system.kind==="plant");
    if(!driver || driver.system.health.value<2 || !plant || plant.system.durability.value<=0 || actor.system.power.value<=0) update["system.speed"]=Math.sign(actor.system.speed)*Math.max(0,Math.abs(actor.system.speed)-5);
    await actor.update(update);
  }
  Object.assign(state,nextPhase(state),{movementStarted:false});
  await saveEncounter(state);
  return `${summaries.join("; ")}${summaries.length?". ":""}Turn ${state.turn}, phase ${state.phase}.`;
}

export async function execute({action,actorUuid,payload={}},user) {
  if(!primaryGM()) throw new Error("Only the active GM resolves shared commands.");
  if(action==="start") return startEncounter(user);
  if(action==="next") return advancePhase(user,payload);
  if(action==="end") {requireGM(user);const state=encounter();if(state.pending.length)throw new Error("Resolve pending phase damage before ending the encounter.");await saveEncounter({...state,active:false});clearPreview();return "Encounter ended.";}
  const actor=await fromUuid(actorUuid);owned(actor,user);
  const state=encounter();
  if(action==="build") return buildVehicle(actor,state);
  if(action==="preset") {if(state.active)throw new Error("Install equipment between encounters.");const preset=PRESETS[choice(payload.preset,Object.keys(PRESETS),"equipment preset")];await actor.createEmbeddedDocuments("Item",[clone(preset)]);return `${preset.name} installed on ${actor.name}.`;}
  if(action==="crew") {
    if(state.active)throw new Error("Assign crew between encounters.");
    const person=game.actors.get(payload.person);if(!person||person.type!=="driver"||!person.testUserPermission(user,"OBSERVER"))throw new Error("Choose an accessible driver record.");
    const role=choice(payload.role,["driver","gunner","passenger"],"crew role");
    const crew=actor.system.crew.filter(member=>member.actorId!==person.id&&!(role==="driver"&&member.role==="driver")).map(member=>({...member.toObject?.()??member}));
    crew.push({actorId:person.id,role});await actor.update({"system.crew":crew});return `${person.name} assigned as ${role}.`;
  }
  if(action==="removeCrew") {if(state.active)throw new Error("Assign crew between encounters.");await actor.update({"system.crew":actor.system.crew.filter(member=>member.actorId!==payload.person).map(member=>({...member.toObject?.()??member}))});return "Crew assignment removed.";}
  if(action==="damage") {requireGM(user);return damageVehicle(actor,payload,state);}
  requireEncounter(actor,state);
  if(payload.phase!==phaseKey(state)) throw new Error("This action belongs to an earlier phase; refresh and try again.");
  const local=localState(actor,state);
  if(action==="speed") {
    if(state.movementStarted)throw new Error("Change speed before movement starts in this phase.");
    crewActor(actor,null,"driver");
    if(!actor.items.some(item=>item.system.kind==="plant"&&item.system.durability.value>0))throw new Error("The power unit is destroyed or missing.");
    const speed=changeSpeed({speed:actor.system.speed,target:payload.speed,acceleration:actor.system.acceleration,topSpeed:actor.system.topSpeed,changed:local.speedChangedTurn===turnKey(state),stoppedTurn:local.stoppedTurn,previousDirection:local.lastDirection??1});
    let summary="";
    if(speed.difficulty)summary=await applyControl(actor,speed.difficulty,1,state,local.heading);
    await actor.update({"system.speed":speed.speed,"system.turnState.speedChangedTurn":turnKey(state),"system.turnState.lastDirection":Math.sign(speed.speed)||local.lastDirection||1,"system.turnState.stopStamp":speed.speed===0?state.turn*5+state.phase-1:null,"system.turnState.stoppedTurn":false});
    if(speed.tireDamage!=="0")await damageTires(actor,speed.tireDamage);
    return `${actor.name}: speed ${speed.speed} mph. ${summary}`;
  }
  if(action==="hazard") return applyControl(actor,finite(payload.difficulty,"Hazard",{min:0,max:20,integer:true}),2,state,local.heading);
  if(action==="skipMovement") {requireGM(user);await actor.update({"system.turnState":{...local,spent:movementSchedule(actor.system.speed)[state.phase-1]}});return `${actor.name}: remaining movement waived by GM.`;}
  if(action==="move") {
    const token=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(token);
    if(local.crash)throw new Error("Resolve the pending crash before choosing a maneuver.");
    crewActor(actor,null,"driver");
    const difficulty=maneuverDifficulty({...payload,reverse:actor.system.speed<0});
    const spent=consumeMovement({allowance:movementSchedule(actor.system.speed)[state.phase-1],spent:local.spent,maneuvered:local.maneuvered},{distance:payload.distance,kind:payload.kind,speed:actor.system.speed});
    const preview=movementPreview(geometry.pose,{...payload,length:geometry.length,width:geometry.width,reverse:actor.system.speed<0});
    for(const other of token.parent.tokens) if(other.id!==token.id&&other.actor?.type==="vehicle") {
      const target=tokenPose(other);
      if(overlaps(counterCorners(preview,geometry.length,geometry.width),counterCorners(target.pose,target.length,target.width)))throw new Error(`Movement contacts ${other.name}; resolve the collision instead.`);
    }
    await actor.update({"system.turnState":{...local,...spent,heading:geometry.pose.rotation,maneuver:Math.max(local.maneuver??0,difficulty)}});
    await updatePose(token,preview,geometry.scale);
    state.movementStarted=true;await saveEncounter(state);clearPreview();
    const control=difficulty?await applyControl(actor,difficulty,1,state,geometry.pose.rotation):"";
    return `${actor.name}: moved ${payload.distance} inches; ${spent.spent}/${spent.allowance} this phase. ${control}`;
  }
  if(action==="crash") return resolveCrash(actor,payload,state,user);
  if(action==="attack") return fireWeapon(actor,payload,state,user);
  if(action==="collision") return collide(actor,payload,state,user);
  throw new Error(`Unknown action: ${action}`);
}

async function damageTires(actor,formula) {
  const tires=[];for(const tire of actor.system.tires)tires.push({...tire.toObject?.()??tire,value:Math.max(0,tire.value-(await roll(formula)).total)});
  const lost=tires.filter((tire,i)=>tire.value===0&&actor.system.tires[i].value>0).length;
  await actor.update({"system.tires":tires,...(lost?{"system.handling":-6,"system.handlingClass":actor.system.handlingClass-2*lost}:{})});
}

async function resolveCrash(actor,payload,state,user) {
  const token=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(token),local=localState(actor,state),crash=local.crash;
  if(!crash)throw new Error("No crash is pending.");
  const allowance=movementSchedule(actor.system.speed)[state.phase-1],distance=Math.min(1,allowance-local.spent);
  if(distance<=0)throw new Error("The crash resolves in the next phase with movement.");
  const travel={...geometry.pose,rotation:crash.travelHeading};
  let result=movementPreview(travel,{distance});result.rotation=geometry.pose.rotation;
  if(crash.kind==="fishtail") result=movementPreview(geometry.pose,{kind:"pivot",distance:0,angle:crash.angle*crash.direction,length:geometry.length,width:geometry.width});
  if(crash.kind==="skid") {
    const skid=Math.min(crash.distance,distance),first=movementPreview(travel,{distance:skid});
    first.rotation=geometry.pose.rotation;result=movementPreview(first,{distance:distance-skid});
  }
  if(["spin","roll","vault"].includes(crash.kind))result.rotation=(geometry.pose.rotation+(crash.kind==="vault"?180:90)*crash.direction+360)%360;
  await updatePose(token,result,geometry.scale);
  let next=null;
  if(crash.kind==="skid"&&crash.followup)next={...crash,distance:crash.followup,followup:0,deceleration:0,tireDamage:"0"};
  if(crash.kind==="spin"||crash.kind==="roll")next={...crash};
  if(crash.kind==="vault"&&crash.remaining>distance)next={...crash,remaining:crash.remaining-distance};
  if(crash.tireDamage&&crash.tireDamage!=="0"&&!crash.started)await damageTires(actor,crash.tireDamage);
  if(crash.damage)await damageVehicle(actor,{side:["right","top","left","underbody"][(local.rollSide??0)%4],amount:(await roll(crash.damage)).total,collision:true},state);
  const speed=Math.sign(actor.system.speed)*Math.max(0,Math.abs(actor.system.speed)-(crash.kind==="skid"?crash.deceleration:0));
  await actor.update({"system.speed":speed,"system.turnState":{...clone(actor.system.turnState),phase:phaseKey(state),spent:local.spent+(crash.kind==="fishtail"?0:distance),crash:next?{...next,started:true}:null,rollSide:(local.rollSide??0)+(crash.kind==="roll"?1:0),firePenalty:crash.firePenalty}});
  return `${actor.name}: resolved ${crash.kind}.`;
}

async function fireWeapon(actor,payload,state,user) {
  const weapon=actor.items.get(payload.itemId);if(!weapon||weapon.type!=="weapon")throw new Error("Choose an installed weapon.");
  const gunner=crewActor(actor,payload.person,"driver"),data=weapon.system,local=localState(actor,state);
  const energy=data.kind==="laser";
  spendShot({ammunition:energy?Math.floor(actor.system.power.value/Math.max(1,data.energyCost)):data.ammunition.value,lastFired:data.lastFired,crewLastFired:gunner.system.lastFired,turnKey:turnKey(state),automatic:data.automatic,durability:data.durability.value});
  if(local.firePenalty===null)throw new Error("The crash prevents aimed fire this turn.");
  if(["mine","spikes","oil","smoke","paint"].includes(data.kind))return dropWeapon(actor,weapon,gunner,payload,state,user);
  const source=await tokenFor(actor,payload.tokenUuid,user),target=await fromUuid(payload.targetUuid);
  if(!target||target.documentName!=="Token"||target.actor?.type!=="vehicle"||target.parent.id!==source.parent.id||target.id===source.id)throw new Error("Target another vehicle in the same scene.");
  const first=tokenPose(source).pose,second=tokenPose(target).pose;
  const range=Math.hypot(second.x-first.x,second.y-first.y);
  const arc=inArc(first,second,data.mount);
  if(!arc)throw new Error("The target is outside the weapon's firing arc.");
  const origin=source.object?.center, destination=target.object?.center;
  if(origin&&destination&&CONFIG.Canvas.polygonBackends.sight.testCollision(origin,destination,{type:"sight",mode:"any"}))throw new Error("A wall blocks the line of fire.");
  const side=choice(payload.side??facing(second,first),FACINGS,"target facing");
  if(["top","underbody"].includes(side)&&payload.targetType!=="turret")throw new Error("Use the GM damage tool for attacks from above, mines, or overturned targets.");
  const sideBearing=({front:0,right:90,rear:180,left:270})[side];
  const visible=sideBearing!==undefined&&Math.abs(((targetBearing(second,first)-sideBearing+540)%360)-180)<=90;
  if(!visible&&payload.targetType!=="turret")throw new Error("The requested armor facing is hidden from this attacker.");
  const offFacing=!inArc(second,first,side)&&payload.targetType!=="turret"?-2:0;
  const firerArc=facing(second,first),targetArc=facing(first,second);
  const relative=effectiveTargetSpeed({firerSpeed:Math.abs(actor.system.speed),targetSpeed:Math.abs(target.actor.system.speed),firerInTargetArc:["left","right"].includes(firerArc)?"side":firerArc,targetInFirerArc:["left","right"].includes(targetArc)?"side":targetArc,approaching:Math.abs((source.rotation-target.rotation+360)%360)>90});
  const modifiers=attackModifiers({range,firerSpeed:Math.abs(actor.system.speed),targetSpeed:Math.abs(target.actor.system.speed),effectiveSpeed:relative,skill:skillOf(gunner,"gunnery"),computer:gunner.system.computer,maneuver:local.maneuver??0,sustained:data.lastTarget===target.uuid?data.sustained:0,target:payload.targetType??"body",other:finite(payload.modifier??0,"Other modifier",{min:-30,max:30})+(local.firePenalty??0)+offFacing});
  const attack=attackResult({dice:(await roll("2d6")).total,toHit:data.toHit,modifiers,inArc:arc,range,maxRange:data.maxRange});
  await weapon.update({"system.ammunition.value":energy?data.ammunition.value:data.ammunition.value-1,"system.lastFired":turnKey(state),"system.lastTarget":target.uuid,"system.sustained":Math.min(2,(data.lastTarget===target.uuid?data.sustained:0)+1)});
  if(energy)await actor.update({"system.power.value":actor.system.power.value-data.energyCost});
  if(!data.automatic)await gunner.update({"system.lastFired":turnKey(state)});
  let damage=0;
  if(attack.hit) {
    const result=await roll(data.damage);damage=result.total;
    const tire=payload.targetType==="tire"?finite(payload.tire??0,"Target tire",{min:0,max:target.actor.system.tires.length-1,integer:true}):undefined;
    state.pending.push({actorUuid:target.actor.uuid,side:payload.targetType==="turret"?"top":side,tire,turret:payload.targetType==="turret",amount:damage,dice:result.dice,laser:energy,burst:data.burst,fireModifier:data.fireModifier,burnDuration:data.burnDuration,travelHeading:target.rotation});
    await saveEncounter(state);
  }
  return `${actor.name}, ${weapon.name} → ${target.name}: 2d6 ${attack.dice}, modifiers ${JSON.stringify(modifiers)}, total ${attack.total} vs ${attack.required}; ${attack.hit?`${damage} damage queued for phase end`:"miss"}.`;
}

async function collide(actor,payload,state,user) {
  requireGM(user);
  const source=await tokenFor(actor,payload.tokenUuid,user),target=await fromUuid(payload.targetUuid);
  if(!target?.actor||target.actor.type!=="vehicle"||target.parent.id!==source.parent.id||target.id===source.id)throw new Error("Choose another vehicle in this scene.");
  const input={type:payload.type,speedA:Math.abs(actor.system.speed),speedB:Math.abs(target.actor.system.speed),weightA:designFor(actor).weight,weightB:designFor(target.actor).weight,opposite:payload.opposite,ramplateA:actor.items.some(item=>item.system.kind==="ramplate"&&item.system.durability.value>0),ramplateB:target.actor.items.some(item=>item.system.kind==="ramplate"&&item.system.durability.value>0)};
  const initial=collisionResult(input),damage=await roll(initial.dice.count?`${initial.dice.count}d6${initial.dice.modifier?initial.dice.modifier>0?`+${initial.dice.modifier}`:initial.dice.modifier:""}`:"0");
  const result=collisionResult({...input,damageRoll:damage.total});
  await damageVehicle(actor,{side:payload.sideA??"front",amount:result.damageA,collision:true},state);
  await damageVehicle(target.actor,{side:payload.sideB??"front",amount:result.damageB,collision:true},state);
  await applyControl(actor,result.hazardA,2,state,source.rotation);await applyControl(target.actor,result.hazardB,2,state,target.rotation);
  await actor.update({"system.speed":Math.sign(actor.system.speed||1)*result.speedA});await target.actor.update({"system.speed":Math.sign(target.actor.system.speed||1)*result.speedB});
  return `${payload.type}: ${result.speed} mph impact; ${result.damageA}/${result.damageB} damage, final speeds ${result.speedA}/${result.speedB} mph. Position counters at contact and conform them to the collision result.`;
}

async function dropWeapon(actor,weapon,gunner,payload,state,user) {
  const token=await tokenFor(actor,payload.tokenUuid,user),{scale,pose}=tokenPose(token),kind=weapon.system.kind;
  const center=movementPreview(pose,{distance:0.75,reverse:true});
  const ttl={smoke:60,paint:1,oil:0,mine:0,spikes:0}[kind];
  await token.parent.createEmbeddedDocuments("Drawing",[{x:center.x*scale-scale/2,y:center.y*scale-scale/4,rotation:token.rotation,shape:{type:"r",width:scale,height:scale/2},fillType:1,fillColor:{smoke:"#737b89",paint:"#c9a34b",oil:"#292535",mine:"#c34843",spikes:"#b9c0c7"}[kind],fillAlpha:0.4,strokeWidth:2,flags:{[ID]:{hazard:{kind,created:state.turn,expires:ttl?state.turn+ttl:0,checked:[]}}}}]);
  await weapon.update({"system.ammunition.value":weapon.system.ammunition.value-1,"system.lastFired":turnKey(state)});
  if(!weapon.system.automatic)await gunner.update({"system.lastFired":turnKey(state)});
  return `${actor.name}: placed ${kind} marker; ammunition ${weapon.system.ammunition.value}.`;
}
