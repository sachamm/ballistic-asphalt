// SPDX-License-Identifier: GPL-3.0-only
import {jumpTakeoff} from "../../module/rules/airborne.mjs";

// Original, deterministic public-information geometry; no campaign data.
export function movementFixture({vehicles=12,hazards=100}={}) {
  return {
    snapshot:{speed:60,body:"midsize",phase:1,stamp:0,local:{spent:0,maneuvered:false,turnStartSpeed:60},geometry:{pose:{x:10,y:20,rotation:0},length:1,width:0.5},conditions:{surface:"paved",weather:"dry",bank:"flat"},items:[],driverAvailable:true,
      participants:Array.from({length:vehicles-1},(_,index)=>({name:`Counter ${index+2}`,speed:0,remaining:0,onFoot:false})),
      obstacles:Array.from({length:vehicles-1},(_,index)=>({name:`Counter ${index+2}`,pose:{x:2+(index%6)*2,y:30+Math.floor(index/6)*2,rotation:index*30%360},length:1,width:0.5})),
      zones:Array.from({length:hazards},(_,index)=>({kind:["oil","smoke","spikes","burningOil"][index%4],pose:{x:1+(index%10)*2,y:1+Math.floor(index/10)*2,rotation:0},length:0.5,width:0.5}))},
    payload:{kind:"bend",angle:15,distance:1}
  };
}

// Region rectangles are in scene pixels at 100 pixels per tabletop inch.
// Keep scenario names outside the inputs so baseline digests stay comparable.
function region(terrain,x,y,width,height) {
  return {id:terrain.kind,terrain,shapes:[{type:"rectangle",x,y,width,height}]};
}

export function movementScenarioFixtures() {
  const terrain=movementFixture(),water=movementFixture(),rubble=movementFixture();
  const jump=movementFixture(),searchlight=movementFixture();
  for(const {snapshot} of [terrain,water,rubble,jump])snapshot.geometry.scale=100;

  terrain.snapshot.terrainRegions=[
    region({kind:"paved"},900,1800,100,300),
    region({kind:"offroad"},1000,1800,100,300),
    region({kind:"banked",direction:270},950,1950,100,100)
  ];
  // The rightmost corners reach x=1111.60 and 1050.88 px respectively.
  water.payload.angle=60;
  water.snapshot.terrainRegions=[region({kind:"water",depthFeet:1},1113,1800,50,250)];
  rubble.snapshot.terrainRegions=[region({kind:"rubble"},1052,1800,50,250)];

  jump.payload={kind:"straight",distance:1};
  jump.snapshot.local.airborne=jumpTakeoff({speed:jump.snapshot.speed,angle:30,at:{turn:1,phase:1}});
  jump.snapshot.terrainRegions=[region({kind:"rubble"},950,1850,100,60)];
  jump.snapshot.zones[0].pose={x:10,y:19,rotation:0};
  // The arc clears this counter even where their footprints overlap.
  jump.snapshot.obstacles[0].pose={x:10,y:18.4,rotation:0};

  searchlight.snapshot.driverBlinded=true;
  return {terrain,water,rubble,jump,searchlight};
}
