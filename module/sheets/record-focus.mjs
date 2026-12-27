// SPDX-License-Identifier: GPL-3.0-only

// Use command identity, including every action discriminator, rather than row
// position or displayed text. Reordering inventory must not move keyboard focus.
export function assignRecordFocusIds(root,applicationId) {
  for(const target of root.querySelectorAll("[data-input],[data-action],[data-focus-key],[data-magazine-select],.ba-banner")) {
    // Foundry's keyboard manager otherwise treats summaries/regions as canvas
    // focus, allowing Space to pause the world instead of opening a disclosure.
    if(target.dataset.focusKey||target.matches(".ba-banner"))target.dataset.keyboardFocus="true";
    if(target.id)continue;
    if(target.dataset.input){target.id=`${applicationId}-action-${target.dataset.input}`;continue;}
    let key;
    if(target.dataset.action)key=["action",Object.entries(target.dataset).filter(([name])=>name!=="focusKey").sort(([a],[b])=>a.localeCompare(b))];
    else if(target.dataset.focusKey)key=["disclosure",target.dataset.focusKey];
    else if(target.matches("[data-magazine-select]")) {
      const item=target.closest("li")?.querySelector("[data-item-id]")?.dataset.itemId;
      if(!item)continue;
      key=["magazine",item];
    } else key=["record-status"];
    target.id=`${applicationId}-focus-${encodeURIComponent(JSON.stringify(key))}`;
  }
}

export function restoreRecordFocus(root,pending) {
  if(!pending?.selector)return;
  const active=root.ownerDocument.activeElement;
  // A user who focused another connected control during asynchronous rendering
  // keeps that choice. The core's own restored replacement is still eligible.
  if(active&&active!==root.ownerDocument.body&&active!==pending.expected&&active.isConnected)return;
  let target=root.querySelector(pending.selector);
  // Native fieldset disabling applies to form controls, not disclosure summaries.
  const unavailable=element=>!element||element.matches(":disabled");
  const fallback=unavailable(target);
  if(fallback)target=root.querySelector("[data-record-conflicts] button:not(:disabled)")
    ??[...root.querySelectorAll("[name]")].find(input=>input.name===pending.field&&!unavailable(input))
    ??root.querySelector(".ba-banner");
  if(!target)return;
  let revealed=false;
  for(let ancestor=target.parentElement;ancestor&&ancestor!==root;ancestor=ancestor.parentElement)if(ancestor.tagName==="DETAILS"&&!ancestor.open&&!(target.tagName==="SUMMARY"&&target.parentElement===ancestor)){ancestor.open=true;revealed=true;}
  if(target.matches(".ba-banner"))target.tabIndex=-1;
  target.focus({preventScroll:true});
  if(fallback||revealed)target.scrollIntoView({block:"nearest"});
}

// A disclosure is remembered by its own summary's stable key, so a reworded or translated heading, or a nested
// disclosure's summary, never changes which sections are open. The visible text is the fallback for one with no key.
export function disclosureKey(details) {
  const summary=details?.querySelector?.(":scope > summary");
  return summary?.dataset?.focusKey||summary?.textContent?.trim();
}
