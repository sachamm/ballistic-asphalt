// SPDX-License-Identifier: GPL-3.0-only
// A player may act only on a scene they can view (v14: active, or LIMITED).
export function userCanViewScene(scene,user) {
  if(user?.isGM)return true;
  return Boolean(scene)&&(scene.active===true||Boolean(scene.testUserPermission?.(user,"LIMITED")));
}
export const SCENE_NOT_VISIBLE="This counter is on a scene you can't view.";
