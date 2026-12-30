// SPDX-License-Identifier: GPL-3.0-only
// Keyboard behavior of a tab list whose tabs are activated by hand (WAI-ARIA APG): the arrow keys, Home and End move the
// focus only; Enter and Space press the focused tab, a button, as usual. Shared by every window with tabs.
export const enabled = el => el && !el.disabled && !el.matches(":disabled") && !el.closest('[hidden], [inert], [aria-disabled="true"]');

export function focus(el) {
  if (!enabled(el)) return false;
  el.focus({preventScroll: true});
  if (el.ownerDocument.activeElement !== el) return false;
  if (el.matches('[role="tab"]')) {
    for (const tab of el.closest('[role="tablist"]').querySelectorAll('[role="tab"]')) {
      tab.tabIndex = tab === el ? 0 : -1;
    }
  }
  el.scrollIntoView?.({block: "nearest", inline: "nearest"});
  return true;
}

// `tab` is the focused tab. Up and Down belong to the page unless the list is stacked.
export function navigateTabs(event, tab) {
  const list = tab.closest('[role="tablist"]');
  if (!list) return;
  const tabs = [...list.querySelectorAll('[role="tab"]')].filter(enabled);
  const vertical = list.getAttribute("aria-orientation") === "vertical";
  const rtl = list.ownerDocument.defaultView.getComputedStyle(list).direction === "rtl";
  const step = vertical ? {ArrowUp: -1, ArrowDown: 1} : {ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1};
  const index = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
    : (tabs.indexOf(tab) + step[event.key] + tabs.length) % tabs.length;
  if (!tabs[index]) return;
  event.preventDefault();
  event.stopPropagation();
  focus(tabs[index]);
}
