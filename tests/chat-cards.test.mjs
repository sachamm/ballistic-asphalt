// SPDX-License-Identifier: GPL-3.0-only
// The chat cards every posting site builds through one pure builder (issue #818; docs/planning/ui-ux-plan.md, 4.5).
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CARD_CATEGORIES,CARD_VARIANTS,WORKSHOP_CARD_ACTIONS,cardVariant,cardTiming,refusalText,escapeCardText,pendingCard,resultCard,refusalCard,provenanceMarkup,workshopChangesCard,fightSummaryCard} from "../module/services/chat-cards.mjs";
import {reasonedError,amendError} from "../module/services/gm-notice.mjs";
import {closeInterruptedCommands,INTERRUPTED_TEXT} from "../module/services/stranded-commands.mjs";

const article=(variant,category,rest)=>`<article class="ballistic-asphalt ba-result ba-card ba-card--${variant}"><h3><span class="ba-card__kicker">Ballistic Asphalt</span> · ${category}</h3>${rest}</article>`;

test("a waiting request is one command paragraph in a pending card",()=>{
  assert.equal(pendingCard("personalAttack"),'<div class="ballistic-asphalt ba-card ba-card--pending"><p class="ba-command">personalAttack: awaiting GM resolution</p></div>');
  assert.equal(pendingCard("<b>"),'<div class="ballistic-asphalt ba-card ba-card--pending"><p class="ba-command">&lt;b&gt;: awaiting GM resolution</p></div>');
});

test("a finished report has the exact article shape for each of the five kinds",()=>{
  assert.deepEqual(CARD_VARIANTS,["move","attack","phase","collision","service"]);
  for(const [action,variant,category] of [["move","move","Movement"],["attack","attack","Attack"],["next","phase","Phase"],["collision","collision","Collision"],["purchaseWeapon","service","Service"]]) {
    assert.equal(cardVariant(action),variant);assert.equal(CARD_CATEGORIES[variant],category);
    assert.equal(resultCard("Done.",{action}),article(variant,category,'<p class="ba-card__summary">Done.</p>'));
  }
  // A command nobody has sorted, or no command at all, is a service report.
  for(const action of ["someLaterCommand","",undefined,null,"constructor","toString"])assert.equal(cardVariant(action),"service");
  assert.equal(resultCard("Done."),article("service","Service",'<p class="ba-card__summary">Done.</p>'));
  // Every sorted action belongs to exactly one kind.
  for(const action of ["speed","holdMovement","crash","hazard"])assert.equal(cardVariant(action),"move");
  for(const action of ["personalAttack","meleeAttack","fireRockets","throwGrenade","areaSweep"])assert.equal(cardVariant(action),"attack");
  for(const action of ["start","end","confirmPhaseEnd","discardPendingHit"])assert.equal(cardVariant(action),"phase");
  for(const action of ["obstacleCollision","rubbleCollision","fallImpact"])assert.equal(cardVariant(action),"collision");
});

test("a plain report is shown whole: a string as one summary, a list as one summary paragraph per line",()=>{
  const report="Car fires at Rival: 2d6 = 7 against 9 (miss). Details: none. Turn 3, phase 2.";
  // Nothing is read out of the wording: the whole string is the summary, with no details section and no footer.
  assert.equal(resultCard(report,{action:"attack"}),article("attack","Attack",`<p class="ba-card__summary">${report}</p>`));
  assert.equal(resultCard(["First plant dried out.","Second plant dried out."],{variant:"service"}),article("service","Service",'<p class="ba-card__summary">First plant dried out.</p><p class="ba-card__summary">Second plant dried out.</p>'));
  assert.equal(resultCard(["Only line.","",null].filter(line=>line!==null)),article("service","Service",'<p class="ba-card__summary">Only line.</p>'));
  // A value that is not a report still makes a well-formed card.
  for(const [value,text] of [[undefined,"undefined"],[null,"null"],[7,"7"],[{note:"no summary"},"[object Object]"]])assert.equal(resultCard(value),article("service","Service",`<p class="ba-card__summary">${text}</p>`));
  assert.equal(resultCard([]),article("service","Service",'<p class="ba-card__summary"></p>'));
});

test("a structured report adds a details section and, on an attack card, a timing footer",()=>{
  const details='<details><summary data-keyboard-focus="true">Details</summary><p>To hit 7.</p><p>Range -1.</p></details>';
  assert.equal(resultCard({summary:"Car fires at Rival: a miss.",details:["To hit 7.","Range -1."],timing:"Turn 3, phase 2"},{action:"attack"}),
    article("attack","Attack",`<p class="ba-card__summary">Car fires at Rival: a miss.</p>${details}<footer class="ba-card__timing">Turn 3, phase 2</footer>`));
  // The report's own variant wins over the action's, and an unknown one is ignored.
  assert.match(resultCard({summary:"Hit a wall.",variant:"collision"},{action:"move"}),/ba-card--collision"><h3><span class="ba-card__kicker">Ballistic Asphalt<\/span> · Collision<\/h3>/);
  assert.match(resultCard({summary:"Moved.",variant:"nonsense"},{action:"move"}),/ba-card--move"/);
  assert.match(resultCard("Moved.",{action:"move",variant:"nonsense"}),/ba-card--move"/);
  // The caller's timing is the fallback for a report without its own; only an attack card shows either.
  assert.match(resultCard("A miss.",{action:"attack",timing:"Turn 1, phase 5"}),/<p class="ba-card__summary">A miss\.<\/p><footer class="ba-card__timing">Turn 1, phase 5<\/footer><\/article>$/);
  assert.doesNotMatch(resultCard("A miss.",{action:"attack"}),/<footer/);
  for(const action of ["move","next","collision","purchaseWeapon"])assert.doesNotMatch(resultCard({summary:"Done.",timing:"Turn 1, phase 5"},{action,timing:"Turn 1, phase 5"}),/<footer|Turn 1/);
  // No details section without details; a single detail may be a string.
  assert.doesNotMatch(resultCard({summary:"Done.",details:[]}),/<details/);
  assert.match(resultCard({summary:"Done.",details:"One note."}),/<details><summary data-keyboard-focus="true">Details<\/summary><p>One note\.<\/p><\/details>/);
  assert.equal(cardTiming({active:true,turn:3,phase:2}),"Turn 3, phase 2");
  for(const state of [null,undefined,{},{active:false,turn:3,phase:2},{active:true,turn:"3",phase:2},{active:true,turn:3}])assert.equal(cardTiming(state),"");
});

test("a refusal and an interrupted request keep the message as a direct child paragraph of the card",()=>{
  assert.equal(refusalCard("The phase has changed."),'<div class="ballistic-asphalt ba-card ba-card--error"><p class="ba-error">The phase has changed.</p></div>');
  assert.equal(refusalCard("Stopped.",{interrupted:true}),'<div class="ballistic-asphalt ba-card ba-card--interrupted"><p class="ba-error">Stopped.</p></div>');
  for(const card of [refusalCard("x"),refusalCard("x",{interrupted:true})])assert.match(card,/^<div class="ballistic-asphalt [^"]*"><p class="ba-error">[^<]*<\/p><\/div>$/);
});

test("every text is escaped, by the builder's own escaper or the host's",()=>{
  const hostile=`<img src=x onerror="alert('x')">&`;
  assert.equal(escapeCardText(hostile),"&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;");
  for(const card of [pendingCard(hostile),refusalCard(hostile),refusalCard(hostile,{interrupted:true}),resultCard(hostile),resultCard([hostile,hostile]),resultCard({summary:hostile,details:[hostile],timing:hostile},{action:"attack"}),resultCard("x",{action:"attack",timing:hostile})]) {
    assert.doesNotMatch(card,/<img|onerror="|'x'/);assert.ok(card.includes("&lt;img"));
  }
  const escape=text=>`[${text}]`;
  assert.equal(pendingCard("go",{escape}),'<div class="ballistic-asphalt ba-card ba-card--pending"><p class="ba-command">[go]: awaiting GM resolution</p></div>');
  assert.equal(refusalCard("no",{escape}),'<div class="ballistic-asphalt ba-card ba-card--error"><p class="ba-error">[no]</p></div>');
  assert.equal(resultCard({summary:"s",details:["d"],timing:"t"},{action:"attack",escape}),article("attack","Attack",'<p class="ba-card__summary">[s]</p><details><summary data-keyboard-focus="true">Details</summary><p>[d]</p></details><footer class="ba-card__timing">[t]</footer>'));
  // A missing escaper falls back to the builder's own.
  assert.equal(refusalCard("<",{escape:undefined}),'<div class="ballistic-asphalt ba-card ba-card--error"><p class="ba-error">&lt;</p></div>');
});

test("a failed command's card shows its public text, never the reason kept for the GM",()=>{
  const secret="Token.hiddenWalker could not be read: permission denied for Hidden Walker";
  const reasoned=reasonedError(new Error(secret),reason=>`The move stopped (${reason}).`);
  assert.match(reasoned.message,/Hidden Walker/);
  assert.equal(refusalText(reasoned),"The move stopped (the GM has the reason).");
  const amended=amendError(new Error(secret),text=>`Car: ${text}`,"The action stopped (the GM has the reason).");
  assert.equal(refusalText(amended),"Car: The action stopped (the GM has the reason).");
  for(const failure of [reasoned,amended]){const card=refusalCard(refusalText(failure));assert.doesNotMatch(card,/Hidden Walker|hiddenWalker|permission denied/);assert.doesNotMatch(card,/<details/);}
  // An ordinary refusal shows its own message; something that is not an error is shown as text.
  assert.equal(refusalText(new Error("Choose a target.")),"Choose a target.");assert.equal(refusalText("plain"),"plain");assert.equal(refusalText(undefined),"undefined");
  // The builder reads only what it is handed: an error object given as a report leaks nothing it carries.
  assert.doesNotMatch(resultCard(Object.assign(new Error("public"),{cause:new Error(secret),reconcileNotes:[secret]})),/Hidden Walker/);
  assert.doesNotMatch(resultCard({summary:"Done.",reconcileNotes:[secret],reason:secret,cause:secret}),/Hidden Walker|<details/);
});

test("all six posting sites build their cards here and write no card markup of their own",async()=>{
  const read=name=>readFileSync(new URL(`../module/services/${name}`,import.meta.url),"utf8"),count=(source,text)=>source.split(text).length-1;
  const gameplay=read("gameplay.mjs"),stranded=read("stranded-commands.mjs");
  // requestAction; requestGmQueryReport (report or refusal); the command hook (report or refusal); drying out; drowning after a move.
  assert.equal(count(gameplay,"pendingCard("),1);assert.equal(count(gameplay,"resultCard("),4);assert.equal(count(gameplay,"refusalCard("),2);
  assert.equal(count(stranded,"refusalCard("),1);
  for(const source of [gameplay,stranded])assert.doesNotMatch(source,/class="ba-(?:result|command|error|card)|<article|<details/);
  assert.match(gameplay,/\.\.\.\(action==="scanRadar"\?\{whisper:\[game\.user\.id\]\}:\{\}\),\s*content:refusalMessage!==null\?refusalCard\(refusalMessage,\{escape\}\):resultCard\(outcome\.report,\{action,timing,escape\}\)/);
  // The interrupted-request scan writes the interrupted card, through the escaper it is given or the builder's own.
  const flags={status:"running",resolver:"gm",command:{action:"attack"}},updates=[];
  const message={id:"m1",getFlag:(scope,key)=>flags[key],update:async changes=>{updates.push(changes);return message;}};
  assert.deepEqual(await closeInterruptedCommands([message],{me:"gm",finished:new Set()}),{stopped:["m1"],unsaved:[]});
  assert.equal(updates[0].content,refusalCard(INTERRUPTED_TEXT("attack"),{interrupted:true}));
  assert.match(updates[0].content,/^<div class="ballistic-asphalt ba-card ba-card--interrupted"><p class="ba-error">attack: the GM&#39;s client stopped/);
});

test("workshopChangesCard renders clean-room final changes for all three Workshop actions with escaping and zero private diagnostics",()=>{
  assert.deepEqual(Object.keys(WORKSHOP_CARD_ACTIONS),["workshopSave","workshopResetBuild","installCataloguePreset"]);
  const card=workshopChangesCard({
    action:"workshopSave",
    actor:"Pat",
    vehicle:"Roadster",
    changes:["Front armor 20 → 25","Added laser (front)"],
    totals:{weight:3200,maxWeight:3600,cost:6500,spaces:12,maxSpaces:13,handlingClass:3,topSpeed:100,acceleration:5},
    readiness:"Ready for encounter",
    reason:"GM-only write failure",
    cause:new Error("secret stack"),
    reconcileNotes:["Hidden Walker"],
    gmNotice:"internal diagnostic"
  });
  assert.match(card,/^<article class="ballistic-asphalt ba-result ba-card ba-card--service ba-card--workshop" data-workshop-action="workshopSave">/);
  assert.match(card,/Workshop changes saved for Roadster by Pat\./);
  assert.match(card,/<li>Front armor 20 → 25<\/li><li>Added laser \(front\)<\/li>/);
  assert.match(card,/Weight 3200\/3600 lb · Cost \$6500 · Spaces 12\/13 · HC 3 · Top 100 mph · Accel 5 mph/);
  assert.match(card,/<footer class="ba-card__readiness">Ready for encounter<\/footer><\/article>$/);
  assert.doesNotMatch(card,/GM-only|secret stack|Hidden Walker|internal diagnostic/);

  for(const [action,heading] of [["workshopResetBuild","Build reset"],["installCataloguePreset","Equipment installed"]]) {
    const built=workshopChangesCard({action,actor:"Alex",vehicle:"Sedan",changes:"Reset build records.",totals:"3000 lb · $5000"});
    assert.match(built,new RegExp(`data-workshop-action="${action}"`));
    assert.match(built,new RegExp(`${heading} for Sedan by Alex\\.`));
    assert.match(built,/3000 lb · \$5000/);
  }
  const hostile=`<script>alert("x")</script>&'`;
  const escaped=workshopChangesCard({action:"unknown",actor:hostile,vehicle:hostile,changes:[hostile],totals:hostile,readiness:hostile});
  assert.doesNotMatch(escaped,/<script>|alert\("x"\)/);
  assert.match(escaped,/data-workshop-action="workshopSave"/);
  assert.ok(escaped.includes("&lt;script&gt;"));
});

test("fightSummaryCard builds a non-intrusive escaped GM summary link without leaking diagnostics",()=>{
  const card=fightSummaryCard({fightId:"duel-1",scene:"Practice Arena",reason:"hidden gm note",reconcileNotes:["secret"]});
  assert.match(card,/^<article class="ballistic-asphalt ba-result ba-card ba-card--phase ba-card--fight-summary">/);
  assert.match(card,/Fight ended on Practice Arena\. Awards are ready for GM review\./);
  assert.match(card,/<form class="ba-card__actions" data-fight-awards-form><button type="submit" class="ba-fight-awards-link" data-action="openFightAwards" data-fight-id="duel-1">View fight awards \(GM\)<\/button><\/form>/);
  assert.doesNotMatch(card,/hidden gm note|secret/);

  const hostile=`" onclick="alert(1)"><img src=x>`;
  const escaped=fightSummaryCard({fightId:hostile,scene:hostile});
  assert.doesNotMatch(escaped,/<img|onclick="/);
  assert.ok(escaped.includes("&quot;"));
  assert.match(fightSummaryCard("duel-2"),/Fight ended\. Awards are ready for GM review\./);
});

test("resultCard renders HTML-escaped override provenance lists when present and omits them when empty or absent",()=>{
  // Absent, null, empty array, or entries without mapValue/usedValue omit the provenance list completely.
  for(const empty of [undefined,null,[],{},{reason:"no override"},{gmNotice:"secret"}]) {
    assert.equal(provenanceMarkup(empty),"");
    assert.doesNotMatch(resultCard("Done.",{action:"collision",provenance:empty}),/ba-card__provenance|<dl/);
    assert.doesNotMatch(resultCard({summary:"Done.",provenance:empty},{action:"collision"}),/ba-card__provenance|<dl/);
  }

  // Structured report provenance field renders the exact <dl class="ba-card__provenance"> shape before the attack timing footer.
  const structuredCard=resultCard({
    summary:"Roadster fires at Coupe: hit.",
    details:["Base to-hit 7."],
    timing:"Turn 2, phase 3",
    provenance:[{mapValue:"0",usedValue:"-2",reason:"Smoke cleared between counters",gmNotice:"GM-only note",cause:new Error("secret stack"),reconcileNotes:["Hidden Walker"]}]
  },{action:"attack"});
  assert.equal(
    structuredCard,
    article(
      "attack",
      "Attack",
      '<p class="ba-card__summary">Roadster fires at Coupe: hit.</p>'
      +'<details><summary data-keyboard-focus="true">Details</summary><p>Base to-hit 7.</p></details>'
      +'<dl class="ba-card__provenance"><dt>Map said</dt><dd>0</dd><dt>Used</dt><dd>-2</dd><dt>Reason</dt><dd>Smoke cleared between counters</dd></dl>'
      +'<footer class="ba-card__timing">Turn 2, phase 3</footer>'
    )
  );
  assert.doesNotMatch(structuredCard,/GM-only note|secret stack|Hidden Walker/);

  // Option provenance works on plain reports too, supports multiple entries, and falls back to "Not stated" when reason is omitted.
  const optionCard=resultCard("Collision resolved.",{
    action:"collision",
    provenance:[
      {mapValue:"T-bone",usedValue:"Sideswipe",reason:"Defender chose sideswipe on arc border"},
      {mapValue:"front",usedValue:"left"}
    ]
  });
  assert.equal(
    optionCard,
    article(
      "collision",
      "Collision",
      '<p class="ba-card__summary">Collision resolved.</p>'
      +'<dl class="ba-card__provenance"><dt>Map said</dt><dd>T-bone</dd><dt>Used</dt><dd>Sideswipe</dd><dt>Reason</dt><dd>Defender chose sideswipe on arc border</dd></dl>'
      +'<dl class="ba-card__provenance"><dt>Map said</dt><dd>front</dd><dt>Used</dt><dd>left</dd><dt>Reason</dt><dd>Not stated</dd></dl>'
    )
  );

  // Hostile markup in provenance fields is escaped by both default and custom escapers; non-primitive objects are dropped.
  const hostile=`<img src=x onerror="alert('x')">&`;
  const escapedCard=resultCard("Adjusted.",{
    action:"move",
    provenance:{mapValue:hostile,usedValue:hostile,reason:hostile}
  });
  assert.doesNotMatch(escapedCard,/<img|onerror="|'x'/);
  assert.ok(escapedCard.includes("&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;"));
  const customEscaped=resultCard("Adjusted.",{
    action:"move",
    provenance:{mapValue:"0",usedValue:"+1",reason:"Banked"},
    escape:text=>`[${text}]`
  });
  assert.equal(
    customEscaped,
    article(
      "move",
      "Movement",
      '<p class="ba-card__summary">[Adjusted.]</p>'
      +'<dl class="ba-card__provenance"><dt>Map said</dt><dd>[0]</dd><dt>Used</dt><dd>[+1]</dd><dt>Reason</dt><dd>[Banked]</dd></dl>'
    )
  );
  // Nested Error object and function values in provenance fields must never leak source or messages.
  const objectReason=resultCard("Adjusted.",{
    action:"move",
    provenance:{mapValue:"0",usedValue:"+1",reason:new Error("private GM failure")}
  });
  assert.doesNotMatch(objectReason,/private GM failure/);
  assert.match(objectReason,/<dt>Reason<\/dt><dd>Not stated<\/dd>/);
  const fnValue=resultCard("Adjusted.",{
    action:"move",
    provenance:{mapValue:()=>"secret",usedValue:()=>"secret",reason:()=>"secret"}
  });
  assert.doesNotMatch(fnValue,/secret|ba-card__provenance|<dl/);

  // Refusal cards keep .ballistic-asphalt > p.ba-error unchanged.
  assert.match(refusalCard("Override refused."),/^<div class="ballistic-asphalt ba-card ba-card--error"><p class="ba-error">Override refused\.<\/p><\/div>$/);
});
