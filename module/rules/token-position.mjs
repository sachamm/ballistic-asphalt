// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";

// Serializable adapter policy, not a movement rule. Only the endpoint is
// projected; swept samples are calculated from that endpoint afterwards.
export function projectTokenPosition(pose,projection) {
  if(projection?.version!==1||projection.kind!=="integer-pixel-position")throw new Error("Unsupported Token position projection.");
  const {scale,offsetX,offsetY}=projection;
  finite(scale,"Token position scale",{min:Number.MIN_VALUE});
  for(const value of [offsetX,offsetY,pose.x,pose.y,pose.rotation])finite(value,"Token position");
  const raw={x:pose.x*scale-offsetX,y:pose.y*scale-offsetY,rotation:pose.rotation};
  for(const value of Object.values(raw))finite(value,"Token pixel position");
  const angle=raw.rotation%360;
  const rotation=angle<0?angle+360:angle;
  if(rotation>=360)throw new Error("Token angle cannot be projected stably; preview the movement again.");
  // Canonical zero also survives retained JSON replay (JSON has no signed zero).
  const patch={x:Math.round(raw.x)||0,y:Math.round(raw.y)||0,rotation:rotation||0};
  const preview={x:(patch.x+offsetX)/scale,y:(patch.y+offsetY)/scale,rotation:patch.rotation};
  for(const value of Object.values(preview))finite(value,"Projected Token position");
  return {raw,patch,preview};
}
