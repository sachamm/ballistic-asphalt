// SPDX-License-Identifier: GPL-3.0-only
// Prepared orchestration policy over already independently checked full texts.
import {ELIGIBLE_WRITER_INITIAL,ELIGIBLE_WRITER_PENDING,ELIGIBLE_WRITER_SETTLED,ELIGIBLE_WRITER_PENDING_TEXT,ELIGIBLE_WRITER_SETTLED_TEXT,ELIGIBLE_WRITER_REQUEST,ELIGIBLE_WRITER_SUBJECT,ELIGIBLE_WRITER_BINDING,ELIGIBLE_WRITER_DIGEST} from "./campaign-eligible-writer.mjs";
export const COORDINATOR_INITIAL=ELIGIBLE_WRITER_INITIAL;
export const COORDINATOR_PENDING=ELIGIBLE_WRITER_PENDING;
export const COORDINATOR_SETTLED=ELIGIBLE_WRITER_SETTLED;
export const COORDINATOR_PENDING_TEXT=ELIGIBLE_WRITER_PENDING_TEXT;
export const COORDINATOR_SETTLED_TEXT=ELIGIBLE_WRITER_SETTLED_TEXT;
export const COORDINATOR_REQUEST=ELIGIBLE_WRITER_REQUEST;
export const COORDINATOR_SUBJECT=ELIGIBLE_WRITER_SUBJECT;
export const COORDINATOR_BINDING=ELIGIBLE_WRITER_BINDING;
export const COORDINATOR_DIGEST=ELIGIBLE_WRITER_DIGEST;
export const COMMAND_COORDINATOR_CASES=Object.freeze([
 {case:"healthy-original-owner-two-writes",calls:2,saved:"settled",admission:"open"},
 {case:"matching-pending-one-write",calls:1,saved:"settled",admission:"open"},
 {case:"matching-settled-zero-writes",calls:0,saved:"settled",admission:"open"},
 {case:"factory-same-writer-same-wrapper",calls:0,saved:"initial",admission:"open"},
 {case:"factory-counterfeit-selection",calls:0,saved:"initial",expected:"command-selection-token"},
 {case:"closed-factory-cannot-reopen",calls:0,saved:"initial",admission:"closed"},
 {case:"external-writer-stales-wrapper",calls:1,saved:"pending",admission:"closed"},
 {case:"malformed-request-no-write",calls:0,saved:"initial",admission:"open"},
 {case:"retained-request-reuse-no-write",calls:0,saved:"settled",admission:"open"},
 {case:"unknown-subject-no-write",calls:0,saved:"initial",admission:"open"},
 {case:"nonowner-subject-no-write",calls:0,saved:"initial",admission:"open"},
 {case:"initial-crypto-falsy-rejection",calls:0,saved:"initial",admission:"open"},
 {case:"initial-falsy-rejection-with-stale-selection",calls:0,saved:"initial",admission:"closed"},
 {case:"pending-noop-commit-prehash-falsy-rejection",calls:0,saved:"pending",admission:"closed"},
 {case:"drain-during-settled-noop-commit-prehash",calls:0,saved:"settled",admission:"closed"},
 {case:"old-selection-alias-retrieves-same-wrapper",calls:2,saved:"settled",admission:"open"},
 {case:"caller-mutation-during-admission",calls:2,saved:"settled",admission:"open"},
 {case:"busy-during-admission",calls:2,saved:"settled",admission:"open"},
 {case:"busy-during-prepare-native",calls:2,saved:"settled",admission:"open"},
 {case:"busy-during-commit-prehash",calls:2,saved:"settled",admission:"open"},
 {case:"drain-during-admission",calls:0,saved:"initial",admission:"closed"},
 {case:"reentrant-drain-during-admission",calls:0,saved:"initial",admission:"closed"},
 {case:"drain-during-prepare-native",calls:1,saved:"pending",admission:"closed"},
 {case:"drain-during-prepare-posthash",calls:1,saved:"pending",admission:"closed"},
 {case:"drain-during-commit-prehash",calls:1,saved:"pending",admission:"closed"},
 {case:"drain-during-commit-native",calls:2,saved:"settled",admission:"closed",result:"settled"},
 {case:"drain-during-commit-posthash",calls:2,saved:"settled",admission:"closed",result:"settled"},
 {case:"prepare-canceled",calls:1,saved:"initial",admission:"closed",uncertain:"write-1"},
 {case:"prepare-applied-rejected",calls:1,saved:"pending",admission:"closed",uncertain:"write-1"},
 {case:"prepare-wrong-reference",calls:1,saved:"pending",admission:"closed",uncertain:"write-1"},
 {case:"prepare-posthash-falsy-rejection",calls:1,saved:"pending",admission:"closed",uncertain:"write-1"},
 {case:"commit-canceled",calls:2,saved:"pending",admission:"closed",uncertain:"write-2"},
 {case:"commit-applied-rejected",calls:2,saved:"settled",admission:"closed",uncertain:"write-2"},
 {case:"commit-wrong-reference",calls:2,saved:"settled",admission:"closed",uncertain:"write-2"},
 {case:"commit-prehash-falsy-rejection",calls:1,saved:"pending",admission:"closed"},
 {case:"commit-posthash-falsy-rejection",calls:2,saved:"settled",admission:"closed",uncertain:"write-2"},
 {case:"permission-loss-after-prepare-write",calls:1,saved:"pending",admission:"closed",uncertain:"write-1"},
 {case:"subject-replaced-after-prepare-write",calls:1,saved:"pending",admission:"closed",uncertain:"write-1"},
 {case:"selection-stale-during-admission",calls:0,saved:"initial",admission:"closed"}
 ,{case:"subject-role-stale-during-initial-admission",calls:0,saved:"initial",admission:"open"}
 ,{case:"subject-reference-stale-during-initial-admission",calls:0,saved:"initial",admission:"open"}
].map(Object.freeze));
export const COORDINATOR_CONSTRUCTION_CASES=Object.freeze([
 {case:"new-wrapper-rejects-stale-original-writer-alias",expected:"command-writer-selection"},
 {case:"new-wrapper-rejects-equivalent-reread-token",expected:"command-writer-selection"},
 {case:"new-wrapper-accepts-exact-advanced-writer-token",expected:"settled"},
 {case:"selection-assertion-rejects-counterfeit-writer-without-inspection",expected:"command-writer-selection"}
].map(Object.freeze));
