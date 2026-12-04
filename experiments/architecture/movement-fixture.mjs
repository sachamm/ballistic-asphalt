// SPDX-License-Identifier: GPL-3.0-only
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
