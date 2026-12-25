// SPDX-License-Identifier: GPL-3.0-only
// Synthetic contexts for the system's other windows: an item's record sheet,
// the three tool windows and the chat cards the system posts. Like
// fixtures.mjs, everything here is invented for layout and style checks; no
// rule is evaluated and nothing is evidence of game behavior.
const id=key=>`fw-${String(key).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}`;
const LONG="This explanation is deliberately long so that wrapping, clipping and reflow are exercised at narrow widths and at high zoom without any horizontal scrolling.";
const LONG_ID="Actor.syntheticIdentifier0123456789.Item.anotherSyntheticIdentifier0123456789";
const options=(...labels)=>labels.map((label,index)=>({value:`v${index}`,label,selected:index===0}));
const RECORD_SHEET="sheet ballistic-asphalt record-sheet";

// An item's sheet is the record-sheet template with no actor panels.
const item=({editable=true,...extra}={})=>({
  editable,gm:true,name:"Synthetic component with a fairly long name",profileLabel:"Classic profile (synthetic)",notes:"Synthetic notes.\nSecond line.",rulesReference:"Synthetic reference",
  groups:[
    {label:"Statistics",fields:[{label:"Cost ($)",name:"system.cost",type:"number",value:1000,min:0,step:1},{label:"Weight (lb)",name:"system.weight",type:"number",value:150,min:0,step:1},{label:"Spaces with a long label",name:"system.spaces",type:"number",value:1,min:0,step:1},{label:"Locked during an encounter",name:"system.locked",type:"number",value:1,min:0,step:1,locked:true}]},
    {label:"Durability",fields:[{label:"Damage points",name:"system.durability.value",type:"number",value:3,min:0,step:1},{label:"Maximum",name:"system.durability.max",type:"number",value:3,min:0,step:1}]},
    {label:"Details",fields:[{label:"Damage",name:"system.damage",type:"text",value:"1d6"},{label:"Automatic",name:"system.automatic",type:"checkbox",value:true}]}
  ],
  ...extra
});

const review=()=>({
  recordLabel:"Synthetic campaign record",worldId:"synthetic-world",storageUserUuid:`User.${LONG_ID}`,namespaceId:"synthetic-namespace",supported:true,revision:7,commandHistory:true,hasText:true,truncated:true,jsonDownload:true,
  rawPreview:`{"synthetic":true,"text":"${LONG}"}`,
  requests:[
    {number:1,pending:true,requesterName:"Synthetic requester",digest:"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",binding:{requesterId:"User.synthetic",request:{id:"request-1",action:"settleWork",version:1,worldId:"synthetic-world",namespaceId:"synthetic-namespace",storageUserUuid:`User.${LONG_ID}`,actorUuid:`Actor.${LONG_ID}`,calendarId:"calendar-1",expectedStoreRevision:6,payload:{expectedStateRevision:3,expectedWorkRevision:2,periodId:"period-1"}}}},
    {number:2,pending:false,digest:"fedcba9876543210",binding:{requesterId:"User.synthetic",request:{id:"request-2",action:"settleWork",version:1,worldId:"synthetic-world",namespaceId:"synthetic-namespace",storageUserUuid:"User.synthetic",actorUuid:"Actor.synthetic",calendarId:"calendar-1",expectedStoreRevision:5,payload:{expectedStateRevision:2,expectedWorkRevision:1,periodId:"period-0"}}}}
  ],
  entries:[{
    name:"Synthetic character",actorUuid:`Actor.${LONG_ID}`,relationshipText:LONG,calendarId:"calendar-1",
    state:{resources:{fundsDollars:12500,general:3,availableMonths:2,prestige:1,clock:{turn:4,phase:2}}},
    pending:{intent:{id:"action-1",periodId:"period-1"}},
    skills:[{label:"Driver",level:1,points:2},{label:"Mechanic",untrained:true,points:0}],
    work:{periods:[{id:"period-1",years:1,site:"Synthetic garage",work:"Mechanic",status:"declared",income:6000,levelAward:1,expenses:1500,interval:{start:"2040-01",end:"2040-12"}}]},
    receipts:[{intent:{id:"action-0",periodId:"period-0"},plan:{before:{fundsDollars:6500,level:0},after:{fundsDollars:12500,level:1}}}]
  }]
});

const terrain=({pending=false}={})=>({
  ids:Object.fromEntries(["heading","saved","ignored","kind","problem","depthFeet","widthFeet","hasRamp","immovable","dp","wall","angle","direction","steep","bankHint","status","error"].map(key=>[key,id(`terrain-${key}`)])),
  regionName:"Synthetic region with a long name",pending,status:"Saved.",error:"The terrain tag could not be saved. Try again.",
  view:{saved:"Saved terrain: a ditch 10 feet wide with a ramp.",ignored:`One saved value was ignored. ${LONG}`,problem:"Enter a width of 0 feet or more.",
    options:options("No terrain","Water","Ditch","Loose obstacle","Fixed obstacle","Ramp","Curb","Crash barrier","Banked turn"),
    show:{water:true,ditch:true,obstacle:true,fixedObstacle:true,ramp:true,curb:true,crashBarrier:true,banked:true},
    values:{depthFeet:2,widthFeet:10,hasRamp:true,immovable:false,dp:80,wallOptions:options("Not a wall","Low wall","Heavy wall"),angle:30,direction:90,steep:true}}
});

// The three shapes of chat message the system writes (services/gameplay.mjs),
// inside a stand-in for the chat log. Foundry's own message markup is not reproduced.
const card=(content,author)=>`<li class="chat-message message" data-host><header class="message-header" data-host><h4 class="message-sender" data-host>${author}</h4></header><div class="message-content" data-host>${content}</div></li>`;
const chat=()=>`<ol class="chat-log" data-audit-root data-host style="list-style:none;margin:0;padding:0.5rem;">${[
  card(`<article class="ba-result"><h3>Ballistic Asphalt</h3><p>Synthetic car fires at Opponent: 2d6 = 7 against 9 (miss). ${LONG}</p></article>`,"Synthetic GM"),
  card(`<article class="ba-result"><h3>Ballistic Asphalt</h3><p>First line of a phase report.</p><p>Second line: Actor.${LONG_ID}</p></article>`,"Synthetic GM"),
  card(`<div class="ballistic-asphalt"><p class="ba-error">The phase has changed; refresh before advancing. ${LONG}</p></div>`,"Synthetic player"),
  card(`<p class="ba-command">personalAttack: awaiting GM resolution</p>`,"Synthetic player")
].join("")}</ol>`;

export const WINDOWS={
  "item sheet: weapon (GM)":{template:"record-sheet.hbs",classes:RECORD_SHEET,form:true,width:560,context:()=>item({burstReference:"Burst effect: 1-inch radius, half damage to vehicles.",hardwareStatus:"raised",bodyPriced:true,bodyPrice:{cost:1200,weight:150}})},
  "item sheet: aerodynamic part, locked in an encounter":{template:"record-sheet.hbs",classes:RECORD_SHEET,form:true,width:560,context:()=>item({encounterActive:true,aerodynamicItem:true,aeroMaterials:options("Plastic","Fireproof"),aeroMetal:true,bodyPriced:true,guardNeedsConfiguration:true,turretElevation:"Turret elevation: raised by 1 foot."})},
  "item sheet: worn armor (observer, read-only)":{template:"record-sheet.hbs",classes:RECORD_SHEET,form:true,width:560,context:()=>item({editable:false,gm:false,wornArmorItem:true,personalFullLoad:true})},
  "campaign record review":{template:"campaign-review.hbs",classes:"ballistic-asphalt campaign-review",form:true,width:720,context:()=>({
    ids:Object.fromEntries(["kind","kindHelp","kindError","storage","storageError","namespace","namespaceHelp","namespaceError","result","raw","downloadHelp"].map(key=>[key,id(`review-${key}`)])),
    errors:{recordKind:"Choose a record kind.",storageUserUuid:"Choose a GM storage account.",namespaceId:`Enter a declared identifier. ${LONG}`},invalidKind:true,
    recordKinds:[{id:"campaign",label:"Campaign record"},{id:"calendar",label:"Calendar record"}],choices:[{uuid:"User.synthetic",label:"Synthetic GM storage account with a long name"}],choice:{namespaceId:"synthetic-namespace"},hasOutcome:true,review:review()})},
  "campaign record review: nothing to show":{template:"campaign-review.hbs",classes:"ballistic-asphalt campaign-review",form:true,width:720,context:()=>({
    ids:Object.fromEntries(["kind","kindHelp","kindError","storage","storageError","namespace","namespaceHelp","namespaceError","result","raw","downloadHelp"].map(key=>[key,id(`review-${key}`)])),
    errors:{},recordKinds:[{id:"campaign",label:"Campaign record",selected:true}],choices:[],choice:{namespaceId:""},hasOutcome:true,review:{recordLabel:"Synthetic campaign record",worldId:"synthetic-world",storageUserUuid:"User.synthetic",namespaceId:"synthetic-namespace",supported:false,hasText:true,rawPreview:"not json",jsonDownload:false}})},
  "practice setup":{template:"practice-setup.hbs",classes:"ballistic-asphalt",form:false,width:440,context:()=>({practice:{pending:false,locked:false,status:"Practice scene and records created.",error:`The practice records could not be created. ${LONG}`}})},
  "practice setup: working":{template:"practice-setup.hbs",classes:"ballistic-asphalt",form:false,width:440,context:()=>({practice:{pending:true,locked:true,status:"Creating the practice scene and records.",error:""}})},
  "terrain for a region":{template:"terrain-region-config.hbs",classes:"ballistic-asphalt",form:true,width:420,context:()=>terrain()},
  "terrain for a region: saving":{template:"terrain-region-config.hbs",classes:"ballistic-asphalt",form:true,width:420,context:()=>terrain({pending:true})},
  // The chat log belongs to Foundry, which sizes and scrolls it; the stand-in does the same.
  "chat cards":{html:chat,classes:"sidebar-tab chat",form:false,hostSized:true,width:300,title:"Synthetic chat log"}
};
