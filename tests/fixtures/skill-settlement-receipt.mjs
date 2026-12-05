// SPDX-License-Identifier: GPL-3.0-only
// Pre-wrapper literal encoding expectations. Synthetic notes storage is policy,
// not a campaign schema or new source-rule outcome.
export const SKILL_RECEIPT_ORACLE=Object.freeze({
  id:"skill-receipt-a",
  targetUuid:"Actor.ABCDEFGHIJKLMN12",
  path:"system.notes",
  before:'{"kind":"point-advancement-persistence-probe","skill":"handgunner","state":{"availableMonths":12,"fundsDollars":"1500.25","general":10,"level":-1,"specific":4,"training":{"id":"completed-training-a","money":"outstanding","months":3,"points":"outstanding","skill":"handgunner","status":"completed"}},"targetUuid":"Actor.ABCDEFGHIJKLMN12","version":1}',
  after:'{"kind":"point-advancement-persistence-probe","skill":"handgunner","state":{"availableMonths":12,"fundsDollars":"500.25","general":4,"level":0,"specific":0,"training":{"id":"completed-training-a","money":"settled","months":3,"points":"settled","skill":"handgunner","status":"consumed"}},"targetUuid":"Actor.ABCDEFGHIJKLMN12","version":1}',
  receipt:"skill-receipt-a:0"
});
