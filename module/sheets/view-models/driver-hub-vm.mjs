// SPDX-License-Identifier: GPL-3.0-only
// What the Driver Hub's tabs, Team & Garage view and read-only gear list show (UI/UX Workbench spec §4.2, §5.3), worked
// out from plain data without Foundry. A viewer who may not inspect a vehicle gets its public exterior only, and a team
// member's row holds their name, place and seat only.
const L="BA.Hub.";
export const HUB_TABS=Object.freeze(["team","gear","health","notes"]);
export const SEAT_ROLES=Object.freeze(["driver","gunner","tripodGunner","passenger","sidecarPassenger"]);
const options=(rows,first)=>[...(first?[{value:"",label:first}]:[]),...rows.map(({id,name})=>({value:id,label:name}))];

export function hubTabs({t,sheetId,tab}) {
  const chosen=HUB_TABS.includes(tab)?tab:"team";
  return {tab:chosen,open:Object.fromEntries(HUB_TABS.map(id=>[id,id===chosen])),
    tabs:HUB_TABS.map(id=>({id,domId:`${sheetId}-tab-${id}`,panelId:`${sheetId}-panel-${id}`,label:t(`${L}Tabs.${id}`),selected:id===chosen,tabIndex:id===chosen?0:-1}))};
}
/** items: [{name, quantity, worn, stored}]. What an observer sees of the loadout. */
export function gearView({t,items,load,capacity}) {
  return {load:t(`${L}Gear.Load`,{load,capacity}),items:items.map(({name,quantity,worn,stored})=>({name,text:[t(`${L}Gear.Count`,{count:quantity}),...(worn?[t(`${L}Gear.Worn`)]:[]),...(stored?[t(`${L}Gear.Stored`)]:[])].join(" · ")}))};
}

function garageCard(vehicle,{t,sheetId,owner,locked,people,parentsOf,placing}) {
  const id=vehicle.id,base={id,uuid:vehicle.uuid,name:vehicle.name,headingId:`${sheetId}-vehicle-${id}`,openId:`${sheetId}-open-${id}`,placeId:`${sheetId}-place-${id}`,
    body:vehicle.body,destroyed:vehicle.destroyed===true};
  if(!vehicle.inspect) {
    const {sidecar,known=[],fittings=[]}=vehicle.exterior??{};
    return {...base,inspect:false,lines:[...(sidecar?[t(`${L}Garage.Sidecar`)]:[]),...(fittings.length?[t(`${L}Garage.Fittings`,{list:fittings.join(", ")})]:[]),...(known.length?[t(`${L}Garage.Seen`,{list:known.join("; ")})]:[])]};
  }
  const seated=vehicle.crew.map(({id:person,name,role})=>({id:person,name,role:t(`${L}Role.${role}`),removeId:`${sheetId}-unseat-${id}-${person}-${role}`,vehicleUuid:vehicle.uuid}));
  const edit=owner&&vehicle.owner&&!locked,parents=edit?parentsOf(vehicle):[],twice=new Set(seated.map(row=>row.id)).size>1;
  return {...base,inspect:true,lines:[t(`${L}Garage.Figures`,{hc:vehicle.handlingClass,top:vehicle.topSpeed})],crew:seated,edit,mayPlace:vehicle.owner&&placing,
    seatsKey:`hub-seats-${id}`,personId:`${sheetId}-person-${id}`,roleId:`${sheetId}-role-${id}`,firstId:`${sheetId}-swap-a-${id}`,secondId:`${sheetId}-swap-b-${id}`,moveId:`${sheetId}-transfer-${id}`,
    people:options(people),roles:SEAT_ROLES.filter(role=>role!=="sidecarPassenger"||vehicle.sidecarSeat).map(value=>({value,label:t(`${L}Role.${value}`)})),
    swap:twice?options(seated):null,parents:parents.length?options(parents):null};
}

/**
 * input: {t, sheetId, driver:{id, uuid, name}, owner, locked, mayCreate, mayPlace, employer:{uuid, name}|null,
 * team:[{id, uuid, name, owner, direct, place:"foot"|"aboard"|"reserved", vehicle}], garage:[...],
 * linkable:{vehicles, drivers}, people, parentsOf(vehicle), repair:{repairs, kept, revision}|null, busy, status, failed}.
 */
export function teamView(input) {
  const {t,sheetId,owner,locked,team,garage}=input,edit=owner&&!locked,placing=input.mayPlace&&!locked;
  const shared={...input,placing};
  const repair=input.repair?{none:!input.repair.repairs.length,rows:input.repair.repairs.map(({text,allowed})=>({text,allowed})),kept:input.repair.kept.map(row=>t(`${L}Repair.Kept`,{person:row.personName,vehicle:row.vehicleName,role:t(`${L}Role.${row.role}`)})),
    revision:input.repair.revision,mayApply:input.repair.repairs.some(row=>row.allowed)}:null;
  return {
    owner,edit,busy:input.busy===true,status:input.status??"",failed:input.failed===true,locked:owner&&locked?t(`${L}Locked`):"",
    employer:input.employer?{...input.employer,label:t(`${L}Team.WorksFor`,{name:input.employer.name})}:null,mayLeave:edit&&Boolean(input.employer),
    mayPlaceSelf:owner&&placing,
    team:team.map(person=>({...person,headingId:`${sheetId}-crew-${person.id}`,openId:`${sheetId}-open-${person.id}`,placeId:`${sheetId}-place-${person.id}`,dismissId:`${sheetId}-dismiss-${person.id}`,
      where:t(`${L}Place.${person.place}`,{vehicle:person.vehicle??""}),via:person.direct?"":t(`${L}Team.Indirect`),
      mayPlace:person.owner&&placing&&person.place!=="aboard",mayDismiss:edit&&person.direct&&person.owner})),
    garage:garage.map(vehicle=>garageCard(vehicle,shared)),
    linkVehicles:edit&&input.linkable.vehicles.length?options(input.linkable.vehicles):null,linkDrivers:edit&&input.linkable.drivers.length?options(input.linkable.drivers):null,
    mayCreate:edit&&input.mayCreate,repair,mayRepair:edit
  };
}
