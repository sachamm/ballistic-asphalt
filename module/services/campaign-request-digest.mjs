// SPDX-License-Identifier: GPL-3.0-only
// Deterministic declared-data digest. No sender authentication or native writes.
import {encodeCampaignRequestBinding,CampaignRequestRejection} from "../data-models/campaign-request.mjs";
export const CAMPAIGN_REQUEST_DIGEST_DOMAIN="ballistic-asphalt/campaign-request/v1\n";
export async function digestCampaignRequest(binding){
  // Complete admission, copying and encoding happen before the first await.
  const text=encodeCampaignRequestBinding(binding),bytes=new TextEncoder().encode(CAMPAIGN_REQUEST_DIGEST_DOMAIN+text),subtle=globalThis.crypto?.subtle;
  if(typeof subtle?.digest!=="function")throw new CampaignRequestRejection("campaign-request-digest","Native SHA-256 is unavailable.");
  const result=await subtle.digest("SHA-256",bytes);
  if(!(result instanceof ArrayBuffer)||result.byteLength!==32)throw new CampaignRequestRejection("campaign-request-digest","Native SHA-256 returned an unsupported result.");
  return "sha256-v1:"+[...new Uint8Array(result)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
}
