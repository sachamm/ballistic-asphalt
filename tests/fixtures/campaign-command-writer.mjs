// SPDX-License-Identifier: GPL-3.0-only
// Prepared native writer/advancement policy; no new game-rule outcomes.
import {USER_WRITER_CASES,USER_WRITE_ADVANCEMENT_CASES,USER_WRITER_HEALTHY} from "./campaign-user-writer.mjs";
import {COMMAND_SELECTION_INITIAL,COMMAND_SELECTION_PENDING,COMMAND_SELECTION_INITIAL_TEXT,COMMAND_SELECTION_PENDING_TEXT} from "./campaign-command-selection.mjs";
import {USER_STORE_SETTLED} from "./campaign-user-store.mjs";
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const COMMAND_WRITER_BINDING=COMMAND_SELECTION_PENDING.requests[0].binding;
export const COMMAND_WRITER_DIGEST=COMMAND_SELECTION_PENDING.requests[0].digest;
export const COMMAND_WRITER_INITIAL=COMMAND_SELECTION_INITIAL;
export const COMMAND_WRITER_PENDING=COMMAND_SELECTION_PENDING;
export const COMMAND_WRITER_SETTLED=freeze({...COMMAND_SELECTION_PENDING,store:{...USER_STORE_SETTLED,storageUserUuid:COMMAND_SELECTION_PENDING.store.storageUserUuid}});
export const COMMAND_WRITER_INITIAL_TEXT=COMMAND_SELECTION_INITIAL_TEXT;
export const COMMAND_WRITER_PENDING_TEXT=COMMAND_SELECTION_PENDING_TEXT;
export const COMMAND_WRITER_HEALTHY=freeze({...USER_WRITER_HEALTHY,originalStoreRevision:0,retainedDigest:COMMAND_WRITER_DIGEST});
export const COMMAND_WRITER_LIMITS=freeze({localWrites:1024,localSessions:16,naturalV2ChangingWrites:128});
const remap=s=>s.replace("user-writer-","command-writer-").replace("user-selection-","command-selection-").replace("original-intent","original-request");
export const COMMAND_WRITER_CASES=freeze([
 ...USER_WRITER_CASES.map(c=>({...c,case:c.case==="pure-invalid-intent"?"pure-invalid-request":c.case,expected:remap(c.expected)})),
 {case:"original-request-unchanged-across-two-writes",expected:"acknowledged"},
 {case:"changed-original-root-after-prepare",nativeCalls:0,expected:"campaign-request-reuse"},
 {case:"changed-original-requester-after-prepare",nativeCalls:0,expected:"campaign-request-reuse"},
 {case:"stale-during-retained-pre-write-hash",nativeCalls:0,expected:"closed"},
 {case:"stale-during-new-request-hash",nativeCalls:0,expected:"closed"},
 {case:"stale-matching-noop-during-hash",nativeCalls:0,expected:"closed"},
 {case:"drain-during-pre-write-hash",nativeCalls:0,expected:"closed"},
 {case:"drain-during-noop-hash",nativeCalls:0,expected:"closed"},
 {case:"concurrent-operation-during-pre-write-hash",additionalNativeCalls:0,expected:"command-writer-busy"},
 {case:"pre-write-crypto-unavailable",nativeCalls:0,expected:"open"},
 {case:"pre-write-crypto-rejected",nativeCalls:0,expected:"open"},
 {case:"drain-waits-post-write-hash",nativeCalls:1,expected:"pending"},
 {case:"post-write-crypto-unavailable",nativeCalls:1,expected:"uncertain"},
 {case:"post-write-crypto-rejected",nativeCalls:1,expected:"uncertain"},
 {case:"ownership-changed-during-post-write-hash",nativeCalls:1,expected:"uncertain"},
 {case:"expected-text-changed-during-post-write-hash",nativeCalls:1,expected:"uncertain"},
 {case:"held-caller-binding-mutation-before-write",nativeCalls:1,expected:"original-request"},
 {case:"v1-token-cannot-construct-v2-writer",nativeCalls:0,expected:"command-selection-token"},
 {case:"caller-supplied-after-state-refused",nativeCalls:0,expected:"campaign-request-data"},
 {case:"caller-supplied-commit-guard-refused",nativeCalls:0,expected:"campaign-request-data"},
 {case:"stale-during-encoding-hash",nativeCalls:0,expected:"closed"},
 {case:"drain-during-encoding-hash",nativeCalls:0,expected:"closed"},
 {case:"new-genuine-same-scope-token-cannot-refresh-session",expected:"same"},
 {case:"same-physical-user-v1-v2-sessions-independent",expected:"independent"},
 {case:"v2-token-cannot-construct-v1-writer",nativeCalls:0,expected:"user-selection-token"}
]);
export const COMMAND_WRITE_ADVANCEMENT_CASES=freeze([
 ...USER_WRITE_ADVANCEMENT_CASES.map(c=>({...c,expected:remap(c.expected)})),
 {case:"bad-new-retained-digest",expected:"command-store-digest"},
 {case:"ownership-changed-during-advancement-hash",expected:"command-selection-stale"},
 {case:"expected-text-changed-during-advancement-hash",expected:"command-selection-stale"},
 {case:"replacement-user-during-advancement-hash",expected:"command-selection-stale"},
 {case:"restored-native-change-before-advancement-recapture",expected:"advanced"},
 {case:"crypto-failure-during-advancement",expected:"rejected"}
]);

// Complete expected settled text prepared before writer implementation.
export const COMMAND_WRITER_SETTLED_TEXT="{\"version\":2,\"kind\":\"public-campaign-command-store-candidate\",\"store\":{\"version\":1,\"kind\":\"public-campaign-user-store-candidate\",\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"storageUserUuid\":\"User.QRSTUVWXYZabcd34\",\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":2,\"entries\":[{\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"settlement\":{\"version\":1,\"kind\":\"campaign-settlement-candidate\",\"initial\":{\"state\":{\"version\":1,\"kind\":\"campaign-state-candidate\",\"definitionVersion\":1,\"binding\":{\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\"},\"rules\":{\"schemaVersion\":1,\"profileId\":\"legacy-alpha\",\"profileVersion\":1,\"conformance\":\"unverified\",\"equipmentVersion\":0},\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":0,\"resources\":{\"fundsDollars\":\"0.25\",\"general\":10,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"skills\":[{\"key\":\"driving\",\"level\":0},{\"key\":\"gunnery\",\"level\":0},{\"key\":\"cyclist\",\"level\":-1},{\"key\":\"handgunner\",\"level\":-1},{\"key\":\"mechanic\",\"level\":-1},{\"key\":\"running\",\"level\":0},{\"key\":\"climbing\",\"level\":0},{\"key\":\"areaKnowledge\",\"level\":0},{\"key\":\"computerTech\",\"level\":-1},{\"key\":\"fastTalk\",\"level\":-1},{\"key\":\"luck\",\"level\":-1},{\"key\":\"martialArts\",\"level\":-1},{\"key\":\"paramedic\",\"level\":-1},{\"key\":\"security\",\"level\":-1},{\"key\":\"streetwise\",\"level\":-1}],\"skillPoints\":[{\"key\":\"driving\",\"points\":0},{\"key\":\"gunnery\",\"points\":7},{\"key\":\"cyclist\",\"points\":0},{\"key\":\"handgunner\",\"points\":0},{\"key\":\"mechanic\",\"points\":0},{\"key\":\"running\",\"points\":0},{\"key\":\"climbing\",\"points\":0},{\"key\":\"areaKnowledge\",\"points\":0},{\"key\":\"computerTech\",\"points\":0},{\"key\":\"fastTalk\",\"points\":0},{\"key\":\"luck\",\"points\":0},{\"key\":\"martialArts\",\"points\":0},{\"key\":\"paramedic\",\"points\":0},{\"key\":\"security\",\"points\":0},{\"key\":\"streetwise\",\"points\":0}]}},\"work\":{\"version\":1,\"kind\":\"campaign-work-candidate\",\"binding\":{\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\"},\"calendarId\":\"original-calendar-a\",\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":1,\"periods\":[{\"id\":\"mechanic-work-a\",\"kind\":\"mechanic-stage-claim\",\"issuerId\":\"NU5wyoRbnaYVDABp\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"completed\",\"income\":\"outstanding\",\"levelAward\":\"outstanding\",\"expenses\":\"net-unsettled\",\"interval\":{\"start\":10,\"end\":20}}]}},\"receipts\":[{\"intent\":{\"id\":\"mechanic-settlement-a\",\"requesterId\":\"NU5wyoRbnaYVDABp\",\"periodId\":\"mechanic-work-a\",\"expectedStateRevision\":0,\"expectedWorkRevision\":1},\"plan\":{\"version\":1,\"procedureId\":\"character.mechanic-skill\",\"scope\":\"mechanic-full-time-stage-candidate\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"kind\":\"learn\",\"before\":{\"level\":-1,\"fundsDollars\":\"0.25\",\"general\":10,\"specific\":0,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"period\":{\"id\":\"mechanic-work-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"completed\",\"income\":\"outstanding\",\"levelAward\":\"outstanding\",\"expenses\":\"net-unsettled\"}},\"after\":{\"level\":0,\"fundsDollars\":\"6000.25\",\"general\":10,\"specific\":0,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"period\":{\"id\":\"mechanic-work-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"consumed\",\"income\":\"settled\",\"levelAward\":\"settled\",\"expenses\":\"net-settled\"}},\"costs\":{\"general\":0,\"specific\":0,\"ordinaryAcquisitionDollars\":\"0\",\"completedYears\":1},\"income\":{\"annualNetDollars\":\"6000\",\"stageNetDollars\":\"6000\"},\"random\":[]}}],\"pending\":null}}]},\"requests\":[{\"binding\":{\"version\":1,\"kind\":\"bound-campaign-request-candidate\",\"requesterId\":\"NU5wyoRbnaYVDABp\",\"request\":{\"version\":1,\"action\":\"mechanicStage\",\"id\":\"mechanic-settlement-a\",\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"storageUserUuid\":\"User.QRSTUVWXYZabcd34\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"expectedStoreRevision\":0,\"payload\":{\"periodId\":\"mechanic-work-a\",\"expectedStateRevision\":0,\"expectedWorkRevision\":1}}},\"digest\":\"sha256-v1:49978a20e8df1677231dffd1cd9e2f23e827d43c7bcfd697820fe0de85840052\"}]}";
