// SPDX-License-Identifier: GPL-3.0-only
// The vehicle designer's live totals (issue #38): the figures and the problems follow the fields as they are edited,
// before anything is saved, and each problem names and leads to the field that can put it right. Also the keys that
// work the equipment search. It imports nothing, so the rendered-sheet check runs this same code in a browser.

// The fields that can clear a problem, best first. One that is fixed after the first build is passed over. A problem
// not listed here comes from a fitted part.
const DESIGN="system.design.",EQUIPMENT="equipment",CREW="crew";
const CAUSES=[
  // What Original (Deluxe 1985) leaves out.
  [/\bbody "[^"]*" is not available/i,["body"]],
  [/^Power plant "[^"]*" is not available/,["plant"]],
  [/^Armor type "[^"]*" is not available/,["armorType"]],
  [/^Truck tire "[^"]*" is not available/,["tire"]],
  [/^Tire specification is not available/,["tire"]],
  [/^A six-wheel chassis is allowed only/,["wheels","body"]],
  [/^Budget exceeded/,["budget"]],
  [/^Insufficient power/,["plant",EQUIPMENT]],
  [/^The power plant does not match/,["plant"]],
  [/^High-output cells/,["highOutputCells","plant"]],
  [/^Wheel count|^This body cannot use six wheels|^This chassis requires six wheels/,["wheels","body"]],
  [/^Cycle frames require a standard chassis/,["chassis"]],
  [/^A racing body comes with its own suspension/,["suspension"]],
  [/^A racing body cannot be streamlined/,["streamlined"]],
  [/^A racing body cannot take a lightweight frame/,["lightFrame"]],
  [/^Radial and off-road/,["radial","offroad"]],
  [/racing slick/i,["slick"]],
  [/plastic-core/i,["tire"]],
  [/^Fit one carburetor|^Fit only one turbocharger|^A supercharger needs|^The combined turbocharger/,["engineMods"]],
  [/^Maximum chassis load/,["chassis","body",EQUIPMENT]],
  [/^Interior space/,["body",EQUIPMENT]],
  [/^Allocate one driver|^This racing body seats/,[CREW]],
  [/^Cycles use front and rear armor/,["armor",EQUIPMENT]],
  [/^Bumper spikes need armor|^A brushcutter needs front armor/,["armor",EQUIPMENT]]
];
const CYCLE_FACES=["left","right","top","underbody"];

const usable=input=>Boolean(input)&&!input.disabled&&!input.closest("fieldset[disabled]");
const textOf=label=>[...label?.childNodes??[]].filter(node=>node.nodeType===3||node.nodeName==="SPAN").map(node=>node.textContent).join(" ").replace(/\s+/g," ").trim();

// A field's own name, with the side it is for when it is an armor field: every side has the same labels.
export function designFieldLabel(control) {
  const label=textOf(control.closest("label"))||"this field",armored=/^system\.(armor|sidecarArmor|bedBoxArmor)\./.exec(control.name??"");
  if(!armored)return label;
  const side=textOf(control.closest("fieldset")?.querySelector("legend"));
  const prefix=armored[1]==="sidecarArmor"?"Sidecar ":armored[1]==="bedBoxArmor"&&!/^Armored box\b/i.test(side)?"Armored box ":"";
  return `${prefix}${side?`${side}: `:""}${label}`;
}

// The control to send someone to for this problem, or null when none can be edited here.
export function designErrorControl(root,message) {
  const named=name=>[...root.querySelectorAll("[name]")].find(input=>input.name===name);
  const causes=CAUSES.find(([pattern])=>pattern.test(message))?.[1]??[EQUIPMENT];
  for(const cause of causes) {
    if(cause===EQUIPMENT) {
      const control=[...root.querySelectorAll(".record-equipment :is(button,select,input)")].find(usable);
      if(control)return {control,label:"Equipment"};
    } else if(cause===CREW) {
      const control=root.querySelector('[data-input="person"]');
      if(usable(control))return {control,label:"Crew"};
    } else if(cause==="armor") {
      // Bumper spikes and a brush blade need armor on an end that has none; a cycle has armor on a side it cannot use.
      const bare=/^Bumper|^A brush/.test(message),faces=!bare?CYCLE_FACES:/^Bumper/.test(message)?["front","rear"]:["front"];
      const sides=faces.map(face=>["max","metalMax"].map(layer=>named(`system.armor.${face}.${layer}`)).filter(usable));
      const control=bare?sides.find(inputs=>inputs.length&&inputs.every(input=>!(Number(input.value)>0)))?.[0]:sides.flat().find(input=>Number(input.value)>0);
      if(control)return {control,label:designFieldLabel(control)};
    } else {
      const control=named(DESIGN+cause);
      if(usable(control))return {control,label:designFieldLabel(control)};
    }
  }
  return null;
}

const destinations=new WeakMap(),shown=new WeakMap();
// Moves to the field a problem's button names, opening the section it is in.
export function goToDesignCause(button) {
  const control=destinations.get(button);
  if(!control?.isConnected)return;
  for(let node=control.parentElement;node;node=node.parentElement)if(node.nodeName==="DETAILS")node.open=true;
  control.focus();control.scrollIntoView({block:"nearest"});
}

export const designStatus=errors=>errors.length?`${errors.length} design problem${errors.length===1?"":"s"}.`:"No design problems.";

// The browser's reasons a typed number cannot be used. A saved-edit conflict is a reason of its own and is not one.
const NOT_A_NUMBER_HERE=["badInput","rangeUnderflow","rangeOverflow","stepMismatch","valueMissing"];
export const unreadableProblems=controls=>new Map(controls.map(control=>{const label=designFieldLabel(control);return [`Enter a valid number for ${label}; the totals use the saved one.`,{control,label}];}));

// The design and armor as the fields read now, saved or not. Fixed fields are left out: the record has them.
export function designDraft(root) {
  const design={},armor={},sidecarArmor={},bedBoxArmor={},unreadable=[];
  for(const input of root.querySelectorAll("[name]")) {
    if(!usable(input))continue;
    const armored=/^system\.(armor|sidecarArmor|bedBoxArmor)\.(\w+)\.(max|metalMax)$/.exec(input.name);
    if(!armored&&!input.name.startsWith(DESIGN))continue;
    if(input.type==="number"&&(input.value===""||NOT_A_NUMBER_HERE.some(flag=>input.validity[flag]))){unreadable.push(input);continue;}
    const value=input.type==="checkbox"?input.checked:input.multiple?[...input.selectedOptions].map(option=>option.value):input.type==="number"?Number(input.value):input.value;
    if(armored){const section=armored[1]==="armor"?armor:armored[1]==="sidecarArmor"?sidecarArmor:bedBoxArmor;(section[armored[2]]??={})[armored[3]]=value;}
    else if(input.name.startsWith(DESIGN+"rearTires."))(design.rearTires??={})[input.name.slice((DESIGN+"rearTires.").length)]=value;
    else design[input.name.slice(DESIGN.length)]=value;
  }
  return {design,armor,sidecarArmor,bedBoxArmor,unreadable};
}

const FIGURES={
  load:stats=>`${stats.weight} / ${stats.maxLoad} lb`,cost:stats=>`$${stats.cost}`,spaces:stats=>`${stats.usedSpaces} / ${stats.spaces} spaces`,
  acceleration:stats=>`${stats.acceleration} mph acceleration`,topSpeed:stats=>`${stats.topSpeed} mph maximum`,handling:stats=>`HC ${stats.handlingClass}`
};

// Shows these figures and problems. `keepInvalid` says which fields are marked wrong for another reason too.
export function showDesignTotals(root,id,stats,{keepInvalid=()=>false}={}) {
  const list=root.querySelector("[data-design-errors]"),status=root.querySelector("[data-design-status]");
  if(!list||!status)return;
  const dom=root.ownerDocument,own=`${id}-design-error-`,errors=[...new Set(stats.errors)];
  for(const [key,text] of Object.entries(FIGURES)){const figure=root.querySelector(`[data-total="${key}"]`);if(figure&&figure.textContent!==text(stats))figure.textContent=text(stats);}
  // Leaving a field reports its change again, just as someone reaches for a button here: a list that would come out the
  // same is left alone, so that button is still there to press.
  const causes=errors.map(message=>stats.causes?.get(message)??designErrorControl(root,message)),before=shown.get(list);
  if(before&&before.errors.length===errors.length&&errors.every((message,index)=>before.errors[index]===message&&before.controls[index]===causes[index]?.control))return;
  shown.set(list,{errors,controls:causes.map(cause=>cause?.control)});
  for(const input of root.querySelectorAll("[data-design-invalid]")) {
    const others=(input.getAttribute("aria-describedby")??"").split(/\s+/).filter(token=>token&&!token.startsWith(own));
    if(others.length)input.setAttribute("aria-describedby",others.join(" "));else input.removeAttribute("aria-describedby");
    if(!keepInvalid(input))input.removeAttribute("aria-invalid");
    delete input.dataset.designInvalid;
  }
  // A button being used keeps its place and focus while the list is redrawn.
  const focused=list.contains(dom.activeElement)?dom.activeElement.id:"";
  list.replaceChildren(...errors.map((message,index)=>{
    const row=dom.createElement("li"),text=dom.createElement("p"),cause=causes[index];
    text.id=own+index;text.className="ba-danger";text.textContent=message;row.append(text);
    if(cause) {
      const {control,label}=cause,button=dom.createElement("button");
      button.type="button";button.id=`${own}go-${index}`;button.textContent=`Go to ${label}`;button.setAttribute("aria-describedby",text.id);
      button.dataset.action="goToDesignField";destinations.set(button,control);
      row.append(button);
      if(control.name) {
        control.setAttribute("aria-describedby",[control.getAttribute("aria-describedby"),text.id].filter(Boolean).join(" "));
        control.setAttribute("aria-invalid","true");control.dataset.designInvalid="true";
      }
    }
    return row;
  }));
  list.hidden=!errors.length;
  if(focused)[...list.querySelectorAll("button")].find(button=>button.id===focused)?.focus();
  // A live region speaks when its text changes, so the count is written only when it does.
  if(status.textContent!==designStatus(errors))status.textContent=designStatus(errors);
}

// Keeps the totals up with the fields. `calculate` gives the figures for a draft, and throws when it cannot.
export function bindDesignTotals(root,id,calculate,{signal,keepInvalid}={}) {
  if(!root.querySelector("[data-design-errors]"))return;
  let last;
  const refresh=()=>{
    const draft=designDraft(root);let stats;
    try{stats=calculate(draft);last=stats;}
    catch(error){stats={...last,errors:[error.message]};if(!last)return;}
    const causes=unreadableProblems(draft.unreadable);
    showDesignTotals(root,id,{...stats,errors:[...causes.keys(),...stats.errors],causes},{keepInvalid});
  };
  const watched=/^system\.(design|armor|sidecarArmor|bedBoxArmor)\./;
  for(const input of root.querySelectorAll("[name]"))if(watched.test(input.name))for(const type of ["input","change"])input.addEventListener(type,refresh,{signal});
  refresh();
}

// From the search box, Down Arrow or Enter goes to the matching presets, and Escape clears the search. An empty
// search leaves Escape to the window.
export function bindEquipmentKeys({search,select,clear},{signal}={}) {
  search.addEventListener("keydown",event=>{
    if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(["ArrowDown","Enter"].includes(event.key)) {
      event.preventDefault();event.stopPropagation();
      if(select.options.length)select.focus();
    } else if(event.key==="Escape"&&search.value) {
      event.preventDefault();event.stopPropagation();search.value="";clear();
    }
  },{signal});
}
