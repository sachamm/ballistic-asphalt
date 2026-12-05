// SPDX-License-Identifier: GPL-3.0-only
// Transport-only literal pinned with separate Node createHash before candidate code.
export const COMMAND_INTENT_ORACLE={
  "kind": "independently pinned transport arithmetic fixture; not a game-rule/authentication oracle",
  "candidateDidNotExist": true,
  "method": "Node createHash SHA-256 over manually written canonical JSON text before candidate code",
  "canonicalText": "{\"command\":{\"action\":\"move\",\"context\":{\"actorUuid\":\"Actor.car\",\"encounterId\":\"duel\",\"phase\":1,\"readSetDigest\":\"0000000000000000000000000000000000000000000000000000000000000000\",\"sceneId\":\"scene\",\"tokenUuid\":\"Scene.scene.Token.car\",\"turn\":1,\"worldId\":\"ba-p0-lab\"},\"id\":\"intent-1\",\"payload\":{\"distance\":1,\"kind\":\"straight\"},\"profile\":\"legacy-alpha-unverified\",\"version\":1},\"domain\":\"ballistic-asphalt.experimental-intent.v1\",\"requesterId\":\"owner\"}",
  "expectedDigest": "fc99a98c36b33aeb176c36c470deaa5f15ba5a2231f13c5e238009365970e9e1",
  "expectedKey": "[1,\"ba-p0-lab\",\"owner\",\"duel\",\"intent-1\"]",
  "requesterId": "owner",
  "command": {
    "action": "move",
    "context": {
      "actorUuid": "Actor.car",
      "encounterId": "duel",
      "phase": 1,
      "readSetDigest": "0000000000000000000000000000000000000000000000000000000000000000",
      "sceneId": "scene",
      "tokenUuid": "Scene.scene.Token.car",
      "turn": 1,
      "worldId": "ba-p0-lab"
    },
    "id": "intent-1",
    "payload": {
      "distance": 1,
      "kind": "straight"
    },
    "profile": "legacy-alpha-unverified",
    "version": 1
  }
};
