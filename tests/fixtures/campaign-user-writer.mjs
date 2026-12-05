// SPDX-License-Identifier: GPL-3.0-only
// Preimplementation local writer-policy expectations, not game-rule outcomes.
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const USER_WRITER_HEALTHY=freeze({prepare:{nativeCalls:1,storeRevision:1,fundsDollars:"0.25",pending:1,receipts:0},commit:{nativeCalls:2,storeRevision:2,fundsDollars:"6000.25",pending:0,receipts:1},localIds:["write-1","write-2"]});
export const USER_WRITER_LIMITS=freeze({localWrites:1024,localSessions:16,naturalV1ChangingWrites:128});
export const USER_WRITER_CASES=freeze([
  {case:"healthy-prepare-commit",expected:"acknowledged"},
  {case:"matching-pending-prepare",nativeCalls:0,expected:"pending"},
  {case:"matching-settled-prepare",nativeCalls:0,expected:"settled"},
  {case:"matching-settled-commit",nativeCalls:0,expected:"settled"},
  {case:"pure-invalid-intent",nativeCalls:0,expected:"open"},
  {case:"stale-before-invocation",nativeCalls:0,expected:"closed"},
  {case:"stale-matching-noop",nativeCalls:0,expected:"closed"},
  {case:"concurrent-operation-while-pending",additionalNativeCalls:0,expected:"user-writer-busy"},
  {case:"native-undefined-return",nativeCalls:1,expected:"uncertain"},
  {case:"native-wrong-document-return",nativeCalls:1,expected:"uncertain"},
  {case:"native-wrong-reference-same-uuid",nativeCalls:1,expected:"uncertain"},
  {case:"native-synchronous-throw",nativeCalls:1,expected:"uncertain"},
  {case:"native-promise-rejection",nativeCalls:1,expected:"uncertain"},
  {case:"applied-then-rejected",nativeCalls:1,expected:"uncertain"},
  {case:"acknowledged-unexpected-text",nativeCalls:1,expected:"uncertain"},
  {case:"post-write-ownership-change",nativeCalls:1,expected:"uncertain"},
  {case:"registered-before-reentrant-drain",nativeCalls:1,expected:"pending"},
  {case:"drain-waits-returned-promise",expected:"pending"},
  {case:"drain-remains-closed-after-success",expected:"closed-acknowledged"},
  {case:"reentrant-second-operation",additionalNativeCalls:0,expected:"user-writer-busy"},
  {case:"drain-refuses-new-operation",additionalNativeCalls:0,expected:"user-writer-closed"},
  {case:"inspection-does-not-reopen",additionalNativeCalls:0,expected:"closed"},
  {case:"uncertain-matching-retry-refused",additionalNativeCalls:0,expected:"user-writer-closed"},
  {case:"same-scope-factory-same-session",expected:"same"},
  {case:"original-token-reacquire-after-advance",expected:"same"},
  {case:"counterfeit-token-public-same-scope",expected:"user-selection-token"},
  {case:"closed-scope-factory-no-reset",expected:"same-closed"},
  {case:"same-user-different-namespace-open",expected:"user-writer-alias"},
  {case:"same-user-different-namespace-pending",expected:"user-writer-alias"},
  {case:"same-user-different-namespace-closed",expected:"user-writer-alias"},
  {case:"same-user-different-world",expected:"user-writer-alias"},
  {case:"ledger-limit-before-registration",nativeCalls:0,expected:"local-drain-limit",localAdmission:"open",uncertain:0},
  {case:"held-caller-operation-mutation",nativeCalls:1,expected:"original-intent"},
  {case:"local-session-registry-at-capacity",count:16,expected:"admitted"},
  {case:"local-session-registry-over-capacity",count:17,expected:"user-writer-capacity"}
]);
export const USER_WRITE_ADVANCEMENT_CASES=freeze([
  {case:"expected-text-other-dependencies-unchanged",expected:"advanced"},
  {case:"old-selection-unchanged-after-advance",expected:"stale-old"},
  {case:"different-expected-text",expected:"user-selection-stale"},
  {case:"changed-ownership-with-expected-text",expected:"user-selection-stale"},
  {case:"replaced-native-user-with-expected-text",expected:"user-selection-stale"},
  {case:"counterfeit-token",expected:"user-selection-token"},
  {case:"helper-has-no-write-causation-proof",expected:"advanced"}
]);
