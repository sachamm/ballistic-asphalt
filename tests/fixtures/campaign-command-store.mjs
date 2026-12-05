// SPDX-License-Identifier: GPL-3.0-only
// Prepared retention-policy expectations; existing stage outcomes remain unchanged.
import {USER_STORE_CONTEXT,USER_STORE_INITIAL,USER_STORE_PENDING,USER_STORE_SETTLED} from "./campaign-user-store.mjs";
import {SETTLEMENT_INTENT_FIXTURE} from "./campaign-settlement.mjs";
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const COMMAND_STORE_CONTEXT=USER_STORE_CONTEXT;
export const COMMAND_STORE_BINDING=freeze({version:1,kind:"bound-campaign-request-candidate",requesterId:"NU5wyoRbnaYVDABp",request:{version:1,action:"mechanicStage",id:"mechanic-settlement-a",worldId:"ba-p0-lab",namespaceId:"original-campaign-namespace-a",storageUserUuid:"User.NU5wyoRbnaYVDABp",actorUuid:"Actor.ABCDEFGHIJKLMN12",calendarId:"original-calendar-a",expectedStoreRevision:0,payload:{periodId:"mechanic-work-a",expectedStateRevision:0,expectedWorkRevision:1}}});
export const COMMAND_STORE_DIGEST="sha256-v1:76fd7fb7542d85ffb6b39df873c6c789a205d30c527722a89660386e6353272f";
export const COMMAND_STORE_INITIAL=freeze({version:2,kind:"public-campaign-command-store-candidate",store:USER_STORE_INITIAL,requests:[]});
export const COMMAND_STORE_PENDING=freeze({...COMMAND_STORE_INITIAL,store:USER_STORE_PENDING,requests:[{binding:COMMAND_STORE_BINDING,digest:COMMAND_STORE_DIGEST}]});
export const COMMAND_STORE_SETTLED=freeze({...COMMAND_STORE_PENDING,store:USER_STORE_SETTLED});
export const COMMAND_STORE_CASES=freeze([
 {case:"fresh-initial-creation",expected:"initial"},
 {case:"prepare-original-request",expected:"prepared"},
 {case:"commit-retains-original-root-precondition",expected:"settled"},
 {case:"pending-retry-original-request",expected:"pending"},
 {case:"settled-prepare-original-request",expected:"settled"},
 {case:"settled-commit-old-valid-guard",expected:"settled"},
 {case:"matching-commit-malformed-guard",expected:"command-store-guard"},
 {case:"pending-commit-stale-current-guard",expected:"command-store-guard"},
 {case:"changed-original-root-precondition",expected:"campaign-request-reuse"},
 {case:"changed-original-requester",expected:"campaign-request-reuse"},
 {case:"changed-original-calendar",expected:"campaign-request-reuse"},
 {case:"changed-original-storage-user",expected:"campaign-request-reuse"},
 {case:"changed-original-payload",expected:"campaign-request-reuse"},
 {case:"unknown-commit",expected:"command-store-request"},
 {case:"stale-new-prepare",expected:"user-store-revision"},
 {case:"new-id-while-pending",expected:"user-store-pending"},
 {case:"new-wrong-actor",expected:"user-store-entry"},
 {case:"new-wrong-calendar",expected:"command-store-binding"},
 {case:"new-wrong-world",expected:"command-store-binding"},
 {case:"new-wrong-namespace",expected:"command-store-binding"},
 {case:"new-wrong-storage-user",expected:"command-store-binding"},
 {case:"missing-request-metadata",expected:"command-store-history"},
 {case:"extra-request-metadata",expected:"command-store-history"},
 {case:"duplicate-request-metadata",expected:"command-store-history"},
 {case:"request-to-intent-mismatch",expected:"command-store-history"},
 {case:"tampered-digest-format",expected:"command-store-digest"},
 {case:"tampered-digest-bytes",expected:"command-store-digest"},
 {case:"tampered-unrelated-plan-before-known",expected:"settlement-plan"},
 {case:"tampered-unrelated-digest-before-known",expected:"command-store-digest"},
 {case:"tampered-root-revision",expected:"command-store-history"},
 {case:"tampered-acceptance-revision",expected:"command-store-history"},
 {case:"reordered-acceptance-sequence",expected:"command-store-history"},
 {case:"pending-is-not-last",expected:"command-store-history"},
 {case:"global-bare-id-across-requesters",expected:"campaign-request-reuse"},
 {case:"version-one-history-not-converted",expected:"command-store-history"},
 {case:"version-one-envelope-refused",expected:"command-store-data"},
 {case:"future-envelope-refused",expected:"command-store-version"},
 {case:"private-nested-mode-refused",expected:"user-store-mode"},
 {case:"nonpaused-nested-status-refused",expected:"user-store-paused"},
 {case:"closed-data-no-accessors",expected:"command-store-data"},
 {case:"dense-request-array-required",expected:"command-store-data"},
 {case:"total-text-exact-commit-headroom",expected:"settled"},
 {case:"total-text-prospective-commit-overflow",expected:"command-store-text"},
 {case:"root-digit-carry-exact-commit-headroom",expected:"settled"},
 {case:"root-digit-carry-prospective-commit-overflow",expected:"command-store-text"},
 {case:"raw-duplicate-version-preserved",expected:"command-store-canonical"},
 {case:"raw-reordered-preserved",expected:"command-store-canonical"},
 {case:"raw-escaped-alias-preserved",expected:"command-store-canonical"},
 {case:"raw-whitespace-preserved",expected:"command-store-canonical"},
 {case:"raw-malformed-preserved",expected:"command-store-text"},
 {case:"raw-oversized-preserved",expected:"command-store-text"},
 {case:"caller-mutation-during-retained-hash",expected:"unchanged"},
 {case:"caller-mutation-during-new-request-hash",expected:"unchanged"},
 {case:"crypto-unavailable",expected:"campaign-request-digest"},
 {case:"crypto-rejected",expected:"rejected"},
 {case:"empty-store-does-not-need-crypto",expected:"initial"},
 {case:"metadata-over-capacity",expected:"command-store-capacity"},
 {case:"structural-data-does-not-verify-valid-shaped-hash",expected:"declared-only"},
 {case:"old-settled-prepare-preserves-other-pending",expected:"settled"},
 {case:"old-settled-commit-preserves-other-pending",expected:"settled"},
 {case:"final-sixty-fourth-pending-commit",expected:"settled"}
]);
export const COMMAND_STORE_TEXT_CASES=freeze([
 {case:"total-exact",pendingLength:262140,committedLength:262144,expected:"settled"},
 {case:"total-overflow",pendingLength:262141,committedLength:262145,expected:"command-store-text"},
 {case:"digit-carry-exact",pendingLength:262139,committedLength:262144,expected:"settled"},
 {case:"digit-carry-overflow",pendingLength:262140,committedLength:262145,expected:"command-store-text"}
]);
// Existing original fixture padding adds only declared source-ineligible history.
export function preparedCommandStoreText(targetLength,base=COMMAND_STORE_PENDING){
 const value=structuredClone(base),padding=[];
 for(let n=1;n<=3;n++){
  const actorUuid=`Actor.Z${String(n).padStart(15,"0")}`,settlement=structuredClone(USER_STORE_INITIAL.entries[0].settlement);
  settlement.initial.state.binding.actorUuid=actorUuid;settlement.initial.work.binding.actorUuid=actorUuid;settlement.initial.work.revision=128;
  settlement.initial.work.periods=Array.from({length:128},(_,i)=>({...settlement.initial.work.periods[0],actorUuid,id:`history-${i}`,fromLevel:9,years:0,site:"u",work:"u",status:"u",income:"u",levelAward:"u",expenses:"u",interval:{start:i*2,end:i*2+1}}));
  const row={actorUuid,calendarId:value.store.entries[0].calendarId,settlement};padding.push(row);value.store.entries.push(row);
 }
 let remaining=targetLength-JSON.stringify(value).length;
 if(!Number.isSafeInteger(targetLength)||remaining<0)throw Error("Unsupported prepared envelope length");
 for(const row of padding)for(const period of row.settlement.initial.work.periods)for(const key of ["site","work","status","income","levelAward","expenses","id"]){const growth=Math.min(remaining,(key==="id"?128:64)-period[key].length);period[key]+="x".repeat(growth);remaining-=growth;}
 if(remaining!==0||JSON.stringify(value).length!==targetLength)throw Error("Prepared envelope padding failed");return freeze(value);
}
// Cross-Actor fixtures below retain the same independently prepared first-stage
// outcome, replacing only each original Actor identity and request identity.
export function preparedCommandStoreHistory(bindings,pendingLast){
 const entries=bindings.map((binding,i)=>{
  const source=i===bindings.length-1&&pendingLast?USER_STORE_PENDING:USER_STORE_SETTLED;
  const entry=JSON.parse(JSON.stringify(source.entries[0]).replaceAll(USER_STORE_INITIAL.entries[0].actorUuid,binding.binding.request.actorUuid));
  const intent={...SETTLEMENT_INTENT_FIXTURE,id:binding.binding.request.id};
  if(entry.settlement.pending)entry.settlement.pending.intent=intent;
  else entry.settlement.receipts[0].intent=intent;
  return entry;
 });
 return freeze({version:2,kind:"public-campaign-command-store-candidate",store:{...USER_STORE_INITIAL,revision:bindings.length*2-(pendingLast?1:0),entries},requests:bindings});
}

// Complete preimplementation canonical text literals; no future codec is used.
export const COMMAND_STORE_INITIAL_TEXT="{\"version\":2,\"kind\":\"public-campaign-command-store-candidate\",\"store\":{\"version\":1,\"kind\":\"public-campaign-user-store-candidate\",\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"storageUserUuid\":\"User.NU5wyoRbnaYVDABp\",\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":0,\"entries\":[{\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"settlement\":{\"version\":1,\"kind\":\"campaign-settlement-candidate\",\"initial\":{\"state\":{\"version\":1,\"kind\":\"campaign-state-candidate\",\"definitionVersion\":1,\"binding\":{\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\"},\"rules\":{\"schemaVersion\":1,\"profileId\":\"legacy-alpha\",\"profileVersion\":1,\"conformance\":\"unverified\",\"equipmentVersion\":0},\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":0,\"resources\":{\"fundsDollars\":\"0.25\",\"general\":10,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"skills\":[{\"key\":\"driving\",\"level\":0},{\"key\":\"gunnery\",\"level\":0},{\"key\":\"cyclist\",\"level\":-1},{\"key\":\"handgunner\",\"level\":-1},{\"key\":\"mechanic\",\"level\":-1},{\"key\":\"running\",\"level\":0},{\"key\":\"climbing\",\"level\":0},{\"key\":\"areaKnowledge\",\"level\":0},{\"key\":\"computerTech\",\"level\":-1},{\"key\":\"fastTalk\",\"level\":-1},{\"key\":\"luck\",\"level\":-1},{\"key\":\"martialArts\",\"level\":-1},{\"key\":\"paramedic\",\"level\":-1},{\"key\":\"security\",\"level\":-1},{\"key\":\"streetwise\",\"level\":-1}],\"skillPoints\":[{\"key\":\"driving\",\"points\":0},{\"key\":\"gunnery\",\"points\":7},{\"key\":\"cyclist\",\"points\":0},{\"key\":\"handgunner\",\"points\":0},{\"key\":\"mechanic\",\"points\":0},{\"key\":\"running\",\"points\":0},{\"key\":\"climbing\",\"points\":0},{\"key\":\"areaKnowledge\",\"points\":0},{\"key\":\"computerTech\",\"points\":0},{\"key\":\"fastTalk\",\"points\":0},{\"key\":\"luck\",\"points\":0},{\"key\":\"martialArts\",\"points\":0},{\"key\":\"paramedic\",\"points\":0},{\"key\":\"security\",\"points\":0},{\"key\":\"streetwise\",\"points\":0}]}},\"work\":{\"version\":1,\"kind\":\"campaign-work-candidate\",\"binding\":{\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\"},\"calendarId\":\"original-calendar-a\",\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":1,\"periods\":[{\"id\":\"mechanic-work-a\",\"kind\":\"mechanic-stage-claim\",\"issuerId\":\"NU5wyoRbnaYVDABp\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"completed\",\"income\":\"outstanding\",\"levelAward\":\"outstanding\",\"expenses\":\"net-unsettled\",\"interval\":{\"start\":10,\"end\":20}}]}},\"receipts\":[],\"pending\":null}}]},\"requests\":[]}";
export const COMMAND_STORE_PENDING_TEXT="{\"version\":2,\"kind\":\"public-campaign-command-store-candidate\",\"store\":{\"version\":1,\"kind\":\"public-campaign-user-store-candidate\",\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"storageUserUuid\":\"User.NU5wyoRbnaYVDABp\",\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":1,\"entries\":[{\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"settlement\":{\"version\":1,\"kind\":\"campaign-settlement-candidate\",\"initial\":{\"state\":{\"version\":1,\"kind\":\"campaign-state-candidate\",\"definitionVersion\":1,\"binding\":{\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\"},\"rules\":{\"schemaVersion\":1,\"profileId\":\"legacy-alpha\",\"profileVersion\":1,\"conformance\":\"unverified\",\"equipmentVersion\":0},\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":0,\"resources\":{\"fundsDollars\":\"0.25\",\"general\":10,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"skills\":[{\"key\":\"driving\",\"level\":0},{\"key\":\"gunnery\",\"level\":0},{\"key\":\"cyclist\",\"level\":-1},{\"key\":\"handgunner\",\"level\":-1},{\"key\":\"mechanic\",\"level\":-1},{\"key\":\"running\",\"level\":0},{\"key\":\"climbing\",\"level\":0},{\"key\":\"areaKnowledge\",\"level\":0},{\"key\":\"computerTech\",\"level\":-1},{\"key\":\"fastTalk\",\"level\":-1},{\"key\":\"luck\",\"level\":-1},{\"key\":\"martialArts\",\"level\":-1},{\"key\":\"paramedic\",\"level\":-1},{\"key\":\"security\",\"level\":-1},{\"key\":\"streetwise\",\"level\":-1}],\"skillPoints\":[{\"key\":\"driving\",\"points\":0},{\"key\":\"gunnery\",\"points\":7},{\"key\":\"cyclist\",\"points\":0},{\"key\":\"handgunner\",\"points\":0},{\"key\":\"mechanic\",\"points\":0},{\"key\":\"running\",\"points\":0},{\"key\":\"climbing\",\"points\":0},{\"key\":\"areaKnowledge\",\"points\":0},{\"key\":\"computerTech\",\"points\":0},{\"key\":\"fastTalk\",\"points\":0},{\"key\":\"luck\",\"points\":0},{\"key\":\"martialArts\",\"points\":0},{\"key\":\"paramedic\",\"points\":0},{\"key\":\"security\",\"points\":0},{\"key\":\"streetwise\",\"points\":0}]}},\"work\":{\"version\":1,\"kind\":\"campaign-work-candidate\",\"binding\":{\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\"},\"calendarId\":\"original-calendar-a\",\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":1,\"periods\":[{\"id\":\"mechanic-work-a\",\"kind\":\"mechanic-stage-claim\",\"issuerId\":\"NU5wyoRbnaYVDABp\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"completed\",\"income\":\"outstanding\",\"levelAward\":\"outstanding\",\"expenses\":\"net-unsettled\",\"interval\":{\"start\":10,\"end\":20}}]}},\"receipts\":[],\"pending\":{\"intent\":{\"id\":\"mechanic-settlement-a\",\"requesterId\":\"NU5wyoRbnaYVDABp\",\"periodId\":\"mechanic-work-a\",\"expectedStateRevision\":0,\"expectedWorkRevision\":1},\"plan\":{\"version\":1,\"procedureId\":\"character.mechanic-skill\",\"scope\":\"mechanic-full-time-stage-candidate\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"kind\":\"learn\",\"before\":{\"level\":-1,\"fundsDollars\":\"0.25\",\"general\":10,\"specific\":0,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"period\":{\"id\":\"mechanic-work-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"completed\",\"income\":\"outstanding\",\"levelAward\":\"outstanding\",\"expenses\":\"net-unsettled\"}},\"after\":{\"level\":0,\"fundsDollars\":\"6000.25\",\"general\":10,\"specific\":0,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"period\":{\"id\":\"mechanic-work-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"consumed\",\"income\":\"settled\",\"levelAward\":\"settled\",\"expenses\":\"net-settled\"}},\"costs\":{\"general\":0,\"specific\":0,\"ordinaryAcquisitionDollars\":\"0\",\"completedYears\":1},\"income\":{\"annualNetDollars\":\"6000\",\"stageNetDollars\":\"6000\"},\"random\":[]}}}}]},\"requests\":[{\"binding\":{\"version\":1,\"kind\":\"bound-campaign-request-candidate\",\"requesterId\":\"NU5wyoRbnaYVDABp\",\"request\":{\"version\":1,\"action\":\"mechanicStage\",\"id\":\"mechanic-settlement-a\",\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"storageUserUuid\":\"User.NU5wyoRbnaYVDABp\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"expectedStoreRevision\":0,\"payload\":{\"periodId\":\"mechanic-work-a\",\"expectedStateRevision\":0,\"expectedWorkRevision\":1}}},\"digest\":\"sha256-v1:76fd7fb7542d85ffb6b39df873c6c789a205d30c527722a89660386e6353272f\"}]}";
export const COMMAND_STORE_SETTLED_TEXT="{\"version\":2,\"kind\":\"public-campaign-command-store-candidate\",\"store\":{\"version\":1,\"kind\":\"public-campaign-user-store-candidate\",\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"storageUserUuid\":\"User.NU5wyoRbnaYVDABp\",\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":2,\"entries\":[{\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"settlement\":{\"version\":1,\"kind\":\"campaign-settlement-candidate\",\"initial\":{\"state\":{\"version\":1,\"kind\":\"campaign-state-candidate\",\"definitionVersion\":1,\"binding\":{\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\"},\"rules\":{\"schemaVersion\":1,\"profileId\":\"legacy-alpha\",\"profileVersion\":1,\"conformance\":\"unverified\",\"equipmentVersion\":0},\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":0,\"resources\":{\"fundsDollars\":\"0.25\",\"general\":10,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"skills\":[{\"key\":\"driving\",\"level\":0},{\"key\":\"gunnery\",\"level\":0},{\"key\":\"cyclist\",\"level\":-1},{\"key\":\"handgunner\",\"level\":-1},{\"key\":\"mechanic\",\"level\":-1},{\"key\":\"running\",\"level\":0},{\"key\":\"climbing\",\"level\":0},{\"key\":\"areaKnowledge\",\"level\":0},{\"key\":\"computerTech\",\"level\":-1},{\"key\":\"fastTalk\",\"level\":-1},{\"key\":\"luck\",\"level\":-1},{\"key\":\"martialArts\",\"level\":-1},{\"key\":\"paramedic\",\"level\":-1},{\"key\":\"security\",\"level\":-1},{\"key\":\"streetwise\",\"level\":-1}],\"skillPoints\":[{\"key\":\"driving\",\"points\":0},{\"key\":\"gunnery\",\"points\":7},{\"key\":\"cyclist\",\"points\":0},{\"key\":\"handgunner\",\"points\":0},{\"key\":\"mechanic\",\"points\":0},{\"key\":\"running\",\"points\":0},{\"key\":\"climbing\",\"points\":0},{\"key\":\"areaKnowledge\",\"points\":0},{\"key\":\"computerTech\",\"points\":0},{\"key\":\"fastTalk\",\"points\":0},{\"key\":\"luck\",\"points\":0},{\"key\":\"martialArts\",\"points\":0},{\"key\":\"paramedic\",\"points\":0},{\"key\":\"security\",\"points\":0},{\"key\":\"streetwise\",\"points\":0}]}},\"work\":{\"version\":1,\"kind\":\"campaign-work-candidate\",\"binding\":{\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\"},\"calendarId\":\"original-calendar-a\",\"informationMode\":\"public\",\"status\":\"paused\",\"revision\":1,\"periods\":[{\"id\":\"mechanic-work-a\",\"kind\":\"mechanic-stage-claim\",\"issuerId\":\"NU5wyoRbnaYVDABp\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"completed\",\"income\":\"outstanding\",\"levelAward\":\"outstanding\",\"expenses\":\"net-unsettled\",\"interval\":{\"start\":10,\"end\":20}}]}},\"receipts\":[{\"intent\":{\"id\":\"mechanic-settlement-a\",\"requesterId\":\"NU5wyoRbnaYVDABp\",\"periodId\":\"mechanic-work-a\",\"expectedStateRevision\":0,\"expectedWorkRevision\":1},\"plan\":{\"version\":1,\"procedureId\":\"character.mechanic-skill\",\"scope\":\"mechanic-full-time-stage-candidate\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"kind\":\"learn\",\"before\":{\"level\":-1,\"fundsDollars\":\"0.25\",\"general\":10,\"specific\":0,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"period\":{\"id\":\"mechanic-work-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"completed\",\"income\":\"outstanding\",\"levelAward\":\"outstanding\",\"expenses\":\"net-unsettled\"}},\"after\":{\"level\":0,\"fundsDollars\":\"6000.25\",\"general\":10,\"specific\":0,\"availableMonths\":120,\"prestige\":5,\"clock\":{\"turn\":2,\"phase\":3},\"period\":{\"id\":\"mechanic-work-a\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"fromLevel\":-1,\"years\":1,\"site\":\"arena\",\"work\":\"full-time\",\"status\":\"consumed\",\"income\":\"settled\",\"levelAward\":\"settled\",\"expenses\":\"net-settled\"}},\"costs\":{\"general\":0,\"specific\":0,\"ordinaryAcquisitionDollars\":\"0\",\"completedYears\":1},\"income\":{\"annualNetDollars\":\"6000\",\"stageNetDollars\":\"6000\"},\"random\":[]}}],\"pending\":null}}]},\"requests\":[{\"binding\":{\"version\":1,\"kind\":\"bound-campaign-request-candidate\",\"requesterId\":\"NU5wyoRbnaYVDABp\",\"request\":{\"version\":1,\"action\":\"mechanicStage\",\"id\":\"mechanic-settlement-a\",\"worldId\":\"ba-p0-lab\",\"namespaceId\":\"original-campaign-namespace-a\",\"storageUserUuid\":\"User.NU5wyoRbnaYVDABp\",\"actorUuid\":\"Actor.ABCDEFGHIJKLMN12\",\"calendarId\":\"original-calendar-a\",\"expectedStoreRevision\":0,\"payload\":{\"periodId\":\"mechanic-work-a\",\"expectedStateRevision\":0,\"expectedWorkRevision\":1}}},\"digest\":\"sha256-v1:76fd7fb7542d85ffb6b39df873c6c789a205d30c527722a89660386e6353272f\"}]}";
export const COMMAND_STORE_HISTORY_BINDINGS=freeze([
  {
    "binding": {
      "version": 1,
      "kind": "bound-campaign-request-candidate",
      "requesterId": "NU5wyoRbnaYVDABp",
      "request": {
        "version": 1,
        "action": "mechanicStage",
        "id": "mechanic-history-0",
        "worldId": "ba-p0-lab",
        "namespaceId": "original-campaign-namespace-a",
        "storageUserUuid": "User.NU5wyoRbnaYVDABp",
        "actorUuid": "Actor.ABCDEFGHIJKLMN12",
        "calendarId": "original-calendar-a",
        "expectedStoreRevision": 0,
        "payload": {
          "periodId": "mechanic-work-a",
          "expectedStateRevision": 0,
          "expectedWorkRevision": 1
        }
      }
    },
    "digest": "sha256-v1:6e0f38643d7adbc1343269791f028bf8e4a5101c20478daef38b5323e5a83f8c"
  },
  {
    "binding": {
      "version": 1,
      "kind": "bound-campaign-request-candidate",
      "requesterId": "NU5wyoRbnaYVDABp",
      "request": {
        "version": 1,
        "action": "mechanicStage",
        "id": "mechanic-history-1",
        "worldId": "ba-p0-lab",
        "namespaceId": "original-campaign-namespace-a",
        "storageUserUuid": "User.NU5wyoRbnaYVDABp",
        "actorUuid": "Actor.Y000000000000001",
        "calendarId": "original-calendar-a",
        "expectedStoreRevision": 2,
        "payload": {
          "periodId": "mechanic-work-a",
          "expectedStateRevision": 0,
          "expectedWorkRevision": 1
        }
      }
    },
    "digest": "sha256-v1:7c335477f666b1fabf097d2ea11be9327039ddd9089107abd892b771229cab85"
  },
  {
    "binding": {
      "version": 1,
      "kind": "bound-campaign-request-candidate",
      "requesterId": "NU5wyoRbnaYVDABp",
      "request": {
        "version": 1,
        "action": "mechanicStage",
        "id": "mechanic-history-2",
        "worldId": "ba-p0-lab",
        "namespaceId": "original-campaign-namespace-a",
        "storageUserUuid": "User.NU5wyoRbnaYVDABp",
        "actorUuid": "Actor.Y000000000000002",
        "calendarId": "original-calendar-a",
        "expectedStoreRevision": 4,
        "payload": {
          "periodId": "mechanic-work-a",
          "expectedStateRevision": 0,
          "expectedWorkRevision": 1
        }
      }
    },
    "digest": "sha256-v1:cb5ba60a6bcedc91f0586cab3987c87d123f00fe09132d5e816b85f5900b58a9"
  },
  {
    "binding": {
      "version": 1,
      "kind": "bound-campaign-request-candidate",
      "requesterId": "NU5wyoRbnaYVDABp",
      "request": {
        "version": 1,
        "action": "mechanicStage",
        "id": "mechanic-history-3",
        "worldId": "ba-p0-lab",
        "namespaceId": "original-campaign-namespace-a",
        "storageUserUuid": "User.NU5wyoRbnaYVDABp",
        "actorUuid": "Actor.Y000000000000003",
        "calendarId": "original-calendar-a",
        "expectedStoreRevision": 6,
        "payload": {
          "periodId": "mechanic-work-a",
          "expectedStateRevision": 0,
          "expectedWorkRevision": 1
        }
      }
    },
    "digest": "sha256-v1:a255284341f5cb4b4d9ee82b6b27054c8ff7af6b9e7fe02c6c95fc33f3b3bd65"
  },
  {
    "binding": {
      "version": 1,
      "kind": "bound-campaign-request-candidate",
      "requesterId": "NU5wyoRbnaYVDABp",
      "request": {
        "version": 1,
        "action": "mechanicStage",
        "id": "mechanic-history-4",
        "worldId": "ba-p0-lab",
        "namespaceId": "original-campaign-namespace-a",
        "storageUserUuid": "User.NU5wyoRbnaYVDABp",
        "actorUuid": "Actor.Y000000000000004",
        "calendarId": "original-calendar-a",
        "expectedStoreRevision": 8,
        "payload": {
          "periodId": "mechanic-work-a",
          "expectedStateRevision": 0,
          "expectedWorkRevision": 1
        }
      }
    },
    "digest": "sha256-v1:d2c1660d10763d466b260bbfffe1552817368cd749eed9cf6e67ca6843e957d8"
  }
]);
export const COMMAND_STORE_HISTORY_PENDING=preparedCommandStoreHistory(COMMAND_STORE_HISTORY_BINDINGS,true);
export const COMMAND_STORE_HISTORY_SETTLED=preparedCommandStoreHistory(COMMAND_STORE_HISTORY_BINDINGS,false);
