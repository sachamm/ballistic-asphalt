// SPDX-License-Identifier: GPL-3.0-only
// A start/finish line and lap count for a race (issue #28; Sacha's ruling of December 25, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import {newRace,lineCrossing,raceStep,raceStandings,lapsDone,ordinal} from "../module/rules/race-laps.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,RegionDocument} from "./support/gameplay-fixture.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {raceView,raceLineChoices} from "../module/services/race-laps.mjs";

// A line across a track ten inches wide: the area runs from y 4.8 to 5.2, so the line is at y 5. The race runs north.
const band=[{x:0,y:4.8},{x:10,y:4.8},{x:10,y:5.2},{x:0,y:5.2}];
const race=(laps=2,heading=0)=>newRace({scene:"scene",region:"r1",name:"Line",points:band,heading,laps});

test("a counter crosses the line when its path passes the middle of the area",()=>{
  const r=race();
  assert.equal(lineCrossing(r,{x:5,y:6},{x:5,y:4.5}),1);
  assert.equal(lineCrossing(r,{x:5,y:4.5},{x:5,y:6}),-1);
  // Moving inside the area without reaching its middle, or past it outside the track, is no crossing.
  assert.equal(lineCrossing(r,{x:5,y:5.2},{x:5,y:5.05}),0);
  assert.equal(lineCrossing(r,{x:12,y:6},{x:12,y:4.5}),0);
  assert.equal(lineCrossing(r,{x:5,y:6},{x:5,y:5.5}),0);
  // A diagonal path counts by where it meets the line.
  assert.equal(lineCrossing(r,{x:9,y:6},{x:11,y:4}),1);
  assert.equal(lineCrossing(r,{x:9.5,y:6},{x:11.5,y:4}),0);
  // The other way round the track.
  assert.equal(lineCrossing(race(2,180),{x:5,y:4.5},{x:5,y:6}),1);
});

test("a race record refuses a bad lap total, direction or line",()=>{
  assert.throws(()=>race(0),/Laps/);assert.throws(()=>race(1.5),/Laps/);assert.throws(()=>race(2,NaN),/Racing direction/);
  assert.throws(()=>newRace({scene:"scene",region:"",points:band,heading:0,laps:2}),/Region/);
  assert.throws(()=>newRace({scene:"scene",region:"r",points:band.slice(0,2),heading:0,laps:2}),/area/);
  assert.equal(race(2,-90).heading,270);
});

const at=(x,y,key="a",name="Ace")=>({key,name,x,y});
function run(start,steps) {
  let current=start;const said=[];
  steps.forEach((positions,index)=>{const result=raceStep(current,positions,{turn:1,phase:index+1});current=result.race;said.push(result.reports);});
  return {race:current,said};
}

test("the first crossing starts lap one, each later one completes a lap, and the last finishes",()=>{
  const lap=[[at(5,4.5)],[at(12,4.5)],[at(12,8)],[at(5,8)]];
  const {race:end,said}=run(race(2),[[at(5,6)],...lap,...lap,[at(5,4.5)]]);
  assert.deepEqual(said.flat(),["Ace starts lap 1 of 2","Ace completes lap 1 and starts lap 2 of 2, the final lap","Ace finishes 1st"]);
  const entry=end.entries[0];
  assert.equal(lapsDone(entry),2);assert.equal(entry.place,1);assert.deepEqual([entry.turn,entry.phase],[1,10]);
  // A finisher's later crossings count for nothing.
  assert.deepEqual(run(end,[...lap,[at(5,4.5)]]).said.flat(),[]);
});

test("backing over the line and driving on again gains nothing",()=>{
  const {race:end,said}=run(race(3),[[at(5,6)],[at(5,4.5)],[at(5,6)],[at(5,4.5)],[at(5,6)],[at(5,4.5)]]);
  assert.deepEqual(said.flat(),["Ace starts lap 1 of 3","Ace crosses the line the wrong way","Ace starts lap 1 of 3","Ace crosses the line the wrong way","Ace starts lap 1 of 3"]);
  assert.equal(lapsDone(end.entries[0]),0);
  // Starting beyond the line and backing over it first earns no lap either.
  const back=run(race(3),[[at(5,4.5)],[at(5,6)],[at(5,4.5)]]);
  assert.equal(back.race.entries[0].crossings,0);assert.deepEqual(back.said.flat(),["Ace crosses the line the wrong way"]);
});

test("vehicles finishing in the same phase are level, and the next takes the place after them",()=>{
  const two=name=>[at(5,6,"a","Ace"),at(6,6,"b","Bo"),at(7,6,"c",name)];
  const over=[at(5,4.5,"a","Ace"),at(6,4.5,"b","Bo")],round=[[at(12,4.5,"a","Ace"),at(12,4.6,"b","Bo")],[at(12,8,"a","Ace"),at(12,8.1,"b","Bo")],[at(5,8,"a","Ace"),at(6,8,"b","Bo")]];
  const {race:end,said}=run(race(1),[two("Cy"),over,...round,over,[at(7,4.5,"c","Cy")],[at(12,4.5,"c","Cy")],[at(12,8,"c","Cy")],[at(7,8,"c","Cy")],[at(7,4.5,"c","Cy")]]);
  assert.ok(said.flat().includes("Ace and Bo finish level in 1st place in the same phase; the GM separates them"));
  assert.equal(said.flat().at(-1),"Cy finishes 3rd");
  assert.deepEqual(raceStandings(end).map(entry=>[entry.name,entry.label]),[["Ace","finished 1st"],["Bo","finished 1st"],["Cy","finished 3rd"]]);
});

test("the standings name each vehicle's lap",()=>{
  const {race:mid}=run(race(3),[[at(5,6),at(6,6,"b","Bo")],[at(5,4.5),at(6,5.5,"b","Bo")]]);
  assert.deepEqual(raceStandings(mid).map(entry=>[entry.name,entry.label]),[["Ace","lap 1 of 3"],["Bo","not yet over the line"]]);
  assert.deepEqual([1,2,3,4,11,12,13,21,22,103,111].map(ordinal),["1st","2nd","3rd","4th","11th","12th","13th","21st","22nd","103rd","111th"]);
});

function track() {
  resetGameplay();
  const person=driver("Racer"),car=vehicle("Ace",person);game.actors.push(person,car);
  // Counter centre at (1.25, 6): south of the line, heading north.
  const counter=token(car,100,550,0);canvas.scene=scene;
  const line=new RegionDocument();line.name="Start line";line.documentName="Region";
  Object.assign(line.source,{name:"Start line",shapes:[{type:"rectangle",x:0,y:480,width:1000,height:40,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}]});
  scene.regions.push(line);
  return {car,counter,line};
}
const go=async(counter,x,y)=>{counter.x=x;counter.y=y;return command("next");};
const lapRound=async counter=>{await go(counter,1200,400);await go(counter,1200,700);await go(counter,100,700);return go(counter,100,400);};

test("the GM starts a race in an encounter and laps are counted at each phase end",async()=>{
  const {car,counter,line}=track();
  await assert.rejects(command("startRace",null,{regionId:line.id,laps:2,heading:0}),/during an encounter/);
  await command("start");
  await assert.rejects(execute({action:"startRace",payload:{phase:phaseKey(encounter()),regionId:line.id,laps:2,heading:0}},owner),/GM/);
  await assert.rejects(command("startRace",null,{regionId:"nowhere",laps:2,heading:0}),/Choose the Region/);
  await assert.rejects(command("startRace",null,{regionId:line.id,laps:0,heading:0}),/Laps/);
  assert.match(await command("startRace",null,{regionId:line.id,laps:2,heading:0}),/Race started: 2 laps over Start line/);
  // The vehicle is entered where it stands, so a crossing in the race's first phase counts.
  assert.equal(saved.race.laps,2);assert.deepEqual(saved.race.entries.map(entry=>[entry.key,entry.crossings,entry.at]),[[car.uuid,0,{x:1.25,y:6}]]);
  await assert.rejects(command("startRace",null,{regionId:line.id,laps:5,heading:0}),/End the current race/);
  assert.match(await go(counter,100,400),/Ace starts lap 1 of 2/);
  assert.match(await lapRound(counter),/Ace completes lap 1 and starts lap 2 of 2, the final lap/);
  // What the sheets show.
  assert.deepEqual(raceLineChoices(scene),[{value:line.id,label:"Start line"}]);
  const view=raceView(saved,car.uuid);assert.equal(view.lapsText,"2 laps");assert.equal(view.own.label,"lap 2 of 2");assert.equal(raceView(saved,"other").own,null);
  assert.equal(raceView({...saved,active:false},car.uuid),null);
  assert.match(await lapRound(counter),/Ace finishes 1st/);
  assert.equal(saved.race.entries[0].place,1);
  assert.match(await command("endRace"),/Race ended\. Ace: finished 1st\./);
  assert.equal(saved.race,undefined);
  await assert.rejects(command("endRace"),/No race/);
});

test("a new encounter starts without the last one's race",async()=>{
  const {line}=track();
  await command("start");await command("startRace",null,{regionId:line.id,laps:1,heading:0});
  await command("end");await command("start");
  assert.equal(saved.race,undefined);
});
