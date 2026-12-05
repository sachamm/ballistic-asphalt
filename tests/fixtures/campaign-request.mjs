// SPDX-License-Identifier: GPL-3.0-only
// Prepared protocol/data-policy expectations; no new rule-source outcomes.
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const CAMPAIGN_REQUEST=freeze({version:1,action:"mechanicStage",id:"mechanic-request-a",worldId:"ba-p0-lab",namespaceId:"original-campaign-namespace-a",storageUserUuid:"User.QRSTUVWXYZabcd34",actorUuid:"Actor.ABCDEFGHIJKLMN12",calendarId:"original-calendar-a",expectedStoreRevision:0,payload:{periodId:"mechanic-work-a",expectedStateRevision:0,expectedWorkRevision:1}});
export const CAMPAIGN_REQUEST_SUBJECT="aBlwivwKw60eagRF";
export const CAMPAIGN_REQUEST_BINDING=freeze({version:1,kind:"bound-campaign-request-candidate",requesterId:CAMPAIGN_REQUEST_SUBJECT,request:CAMPAIGN_REQUEST});
export const CAMPAIGN_REQUEST_TEXT='{"version":1,"kind":"bound-campaign-request-candidate","requesterId":"aBlwivwKw60eagRF","request":{"version":1,"action":"mechanicStage","id":"mechanic-request-a","worldId":"ba-p0-lab","namespaceId":"original-campaign-namespace-a","storageUserUuid":"User.QRSTUVWXYZabcd34","actorUuid":"Actor.ABCDEFGHIJKLMN12","calendarId":"original-calendar-a","expectedStoreRevision":0,"payload":{"periodId":"mechanic-work-a","expectedStateRevision":0,"expectedWorkRevision":1}}}';
export const CAMPAIGN_REQUEST_KEY='["ba-p0-lab","original-campaign-namespace-a","aBlwivwKw60eagRF","mechanic-request-a"]';
export const CAMPAIGN_REQUEST_DIGEST_PREFIX="ballistic-asphalt/campaign-request/v1\n";
export const CAMPAIGN_REQUEST_LIMIT=4096;
export const CAMPAIGN_REQUEST_CASES=freeze([
  {case:"valid-declared-binding",expected:"admitted"},
  {case:"null-prototype-own-data",expected:"admitted"},
  {case:"reordered-object-own-keys",expected:"same-canonical"},
  {case:"deep-frozen-detached-output",expected:"immutable"},
  {case:"maximum-identifiers-and-safe-revisions",expected:"admitted"},
  {case:"matching-retained-binding",expected:"matched"},
  {case:"different-subject-distinct-scope-key",expected:"different-key"},
  {case:"storage-relocation-keeps-logical-key",expected:"same-key"},
  {case:"namespace-is-only-declared-not-continuity-proof",expected:"admitted"},
  {case:"same-specific-record-different-subject",expected:"campaign-request-reuse"},
  {case:"same-id-different-actor",expected:"campaign-request-reuse"},
  {case:"same-id-different-calendar",expected:"campaign-request-reuse"},
  {case:"same-id-different-period",expected:"campaign-request-reuse"},
  {case:"same-id-different-store-revision",expected:"campaign-request-reuse"},
  {case:"same-id-different-state-revision",expected:"campaign-request-reuse"},
  {case:"same-id-different-work-revision",expected:"campaign-request-reuse"},
  {case:"same-id-different-world",expected:"campaign-request-reuse"},
  {case:"same-id-different-namespace",expected:"campaign-request-reuse"},
  {case:"same-id-different-storage-user",expected:"campaign-request-reuse"},
  {case:"incoming-claimed-requester",expected:"campaign-request-data"},
  {case:"incoming-claimed-author",expected:"campaign-request-data"},
  {case:"incoming-claimed-user-id",expected:"campaign-request-data"},
  {case:"incoming-extra-payload-field",expected:"campaign-request-data"},
  {case:"incoming-symbol-field",expected:"campaign-request-data"},
  {case:"incoming-accessor-field",expected:"campaign-request-data"},
  {case:"incoming-inherited-shape",expected:"campaign-request-data"},
  {case:"incoming-array-shape",expected:"campaign-request-data"},
  {case:"missing-required-field",expected:"campaign-request-data"},
  {case:"unknown-request-version",expected:"campaign-request-version"},
  {case:"unknown-command-action",expected:"campaign-request-version"},
  {case:"unknown-bound-version",expected:"campaign-request-version"},
  {case:"unknown-bound-kind",expected:"campaign-request-version"},
  {case:"invalid-subject-id",expected:"campaign-request-identity"},
  {case:"invalid-complete-user-uuid",expected:"campaign-request-identity"},
  {case:"invalid-complete-actor-uuid",expected:"campaign-request-identity"},
  {case:"invalid-context-token",expected:"campaign-request-identity"},
  {case:"overlong-context-token",expected:"campaign-request-identity"},
  {case:"overlong-action-id",expected:"campaign-request-identity"},
  {case:"overlong-period-id",expected:"campaign-request-identity"},
  {case:"subject-coercion-not-invoked",expected:"campaign-request-identity"},
  {case:"malformed-revision-on-known-id",expected:"campaign-request-number"},
  {case:"malformed-retained-side-on-known-id",expected:"campaign-request-data"},
  {case:"malformed-incoming-side-on-known-id",expected:"campaign-request-data"},
  {case:"declared-binding-is-not-authentication",expected:"admitted"},
  {case:"raw-duplicate-key",expected:"campaign-request-canonical"},
  {case:"raw-reordered-key",expected:"campaign-request-canonical"},
  {case:"raw-escaped-key-alias",expected:"campaign-request-canonical"},
  {case:"raw-whitespace",expected:"campaign-request-canonical"},
  {case:"raw-malformed",expected:"campaign-request-text"},
  {case:"raw-over-limit",expected:"campaign-request-text"},
  {case:"digest-identical-canonical-bytes",expected:"same-digest"},
  {case:"digest-includes-subject-and-all-revisions",expected:"different-digest"},
  {case:"digest-includes-every-variable-request-field",expected:"different-digest"},
  {case:"digest-held-caller-mutation",expected:"original-digest"},
  {case:"digest-native-unavailable",expected:"campaign-request-digest"},
  {case:"digest-native-rejected",expected:"rejected"},
  {case:"digest-native-invalid-result",expected:"campaign-request-digest"}
]);

// Independent Node crypto literals frozen before implementation.
export const CAMPAIGN_REQUEST_DIGEST="sha256-v1:d2f6121ff447866ce56db5d1babfccbd9f18be56ac0516fa436eaed1190df530";
export const CAMPAIGN_REQUEST_DIGEST_VARIANTS=freeze([
  {
    "field": "requesterId",
    "value": "NU5wyoRbnaYVDABp",
    "digest": "sha256-v1:4b5cf1127352f384adfd0e9a89efda2aa915a9ff00f159658412b0c7d5b6a713"
  },
  {
    "field": "id",
    "value": "mechanic-request-b",
    "digest": "sha256-v1:51220633cf4743a4fe6fdc8f5c994b0880496f136c7f847e3c8b1e38d1b7bad5"
  },
  {
    "field": "worldId",
    "value": "another-world",
    "digest": "sha256-v1:de48e1b14dcb70bf68686e7a1a0bf68d8ef6a6597baa75899fbab0145fdf189e"
  },
  {
    "field": "namespaceId",
    "value": "another-namespace",
    "digest": "sha256-v1:3cea4060d42db42cfdab5eda5d1d5d0cbf1903573e6fb285dcc8faabba0da333"
  },
  {
    "field": "storageUserUuid",
    "value": "User.NU5wyoRbnaYVDABp",
    "digest": "sha256-v1:761651f8c21de98acc499ee842e6c3c625637e1aae670d216846e6055db90062"
  },
  {
    "field": "actorUuid",
    "value": "Actor.QRSTUVWXYZabcd34",
    "digest": "sha256-v1:3fa47cf9bde858e96369fd6f05b408f1e9a1d28bce9291aee21b76f085688f82"
  },
  {
    "field": "calendarId",
    "value": "another-calendar",
    "digest": "sha256-v1:b9350224043d67ae9c28a9fb84e5b130175d41f987ac8743fa014e249c8ebb2b"
  },
  {
    "field": "expectedStoreRevision",
    "value": 1,
    "digest": "sha256-v1:88c164793b99fb63b590c1e78703ffa0991832213710851cbf1d58d74de568ce"
  },
  {
    "field": "periodId",
    "value": "mechanic-work-b",
    "digest": "sha256-v1:722d47bf6e93c8ab6cbec562a78f037d8be9535b696019264b14ee1414388dc7"
  },
  {
    "field": "expectedStateRevision",
    "value": 1,
    "digest": "sha256-v1:8c83979a81701b4c3ec2c864aa5333e68e5aef9206cfdf3256eb725310a1656e"
  },
  {
    "field": "expectedWorkRevision",
    "value": 2,
    "digest": "sha256-v1:5741a85087ecb83413efe1c2668426a56640a8c2b0c7ae738a679f26d34b255e"
  }
]);
