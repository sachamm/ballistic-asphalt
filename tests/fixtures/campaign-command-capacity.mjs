// SPDX-License-Identifier: GPL-3.0-only
// Original complete capacity graph assembled from four independently checked
// stage constants; no command-store or settlement transition code is used.
import {COMMAND_STORE_INITIAL,COMMAND_STORE_BINDING} from "./campaign-command-store.mjs";
import {SETTLEMENT_CAPACITY_FIXTURE as cap,SETTLEMENT_PLAN_FIXTURE as firstPlan} from "./campaign-settlement.mjs";
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export function preparedCommandStoreCapacity(digests){
 const funds=["0.25","6000.25","22000.25","52000.25","127000.25"],years=[1,2,3,5],annual=["6000","8000","10000","15000"],net=["6000","16000","30000","75000"],entries=[],requests=[];
 for(let a=0;a<16;a++){
  const actorUuid=`Actor.C${String(a).padStart(15,"0")}`,entry=structuredClone(COMMAND_STORE_INITIAL.store.entries[0]);entry.actorUuid=actorUuid;entry.settlement.initial.state.binding.actorUuid=actorUuid;entry.settlement.initial.work.binding.actorUuid=actorUuid;entry.settlement.initial.work.revision=4;entry.settlement.initial.work.periods=cap.periods.map(p=>({...p,actorUuid}));
  for(let s=0;s<4;s++){
   const n=a*4+s,binding=structuredClone(COMMAND_STORE_BINDING);Object.assign(binding.request,{id:`capacity-${a}-${s}`,actorUuid,expectedStoreRevision:n*2,payload:{periodId:`stage-${s}`,expectedStateRevision:s,expectedWorkRevision:4+s}});
   const period={...firstPlan.before.period,id:`stage-${s}`,actorUuid,fromLevel:s-1,years:years[s]},before={...firstPlan.before,level:s-1,fundsDollars:funds[s],period},plan={...firstPlan,actorUuid,kind:s===0?"learn":"improve",before,after:{...before,level:s,fundsDollars:funds[s+1],period:{...period,status:"consumed",income:"settled",levelAward:"settled",expenses:"net-settled"}},costs:{...firstPlan.costs,completedYears:years[s]},income:{annualNetDollars:annual[s],stageNetDollars:net[s]}},intent={id:binding.request.id,requesterId:binding.requesterId,...binding.request.payload},record={intent,plan};
   if(n===63)entry.settlement.pending=record;else entry.settlement.receipts.push(record);requests.push({binding,digest:digests?.[n]??null});
  }
  entries.push(entry);
 }
 return freeze({...COMMAND_STORE_INITIAL,store:{...COMMAND_STORE_INITIAL.store,revision:127,entries},requests});
}

export const COMMAND_CAPACITY_DIGESTS=freeze([
  "sha256-v1:f67d0eee3c621c3384ff8c617003a8e3e6e30dd2e7c71b55c3b34555ef298eff",
  "sha256-v1:9efe73d764c1791881cdd1e855882b2fe1322efc524d60ec38dbe5424a359e8e",
  "sha256-v1:e633715494fba92ddc3769072a3c6ea9660237912177b8e51719120e460e79ac",
  "sha256-v1:50b548f66cff88192d9c5f31dfd8c3a17bd65653142d641c2f053b29198297c5",
  "sha256-v1:efdc3857a9ced9c2f6ce2bab106e28ba9d15401ea55e2bee5ab77dfbfc3cc9dc",
  "sha256-v1:57da8419b9d55433a9158279372daeed707de83459563839ae5b30c2df97bebc",
  "sha256-v1:74ad10e45e98233b703d38013e09fd788c0414bd7453d833ad1a3aba9108605c",
  "sha256-v1:1fa245c99e0e00d0207d6deb0dbb14709f82da2aeca08ba263553f8beeb4e718",
  "sha256-v1:0de0a5412ae25c6974e5b569fd3350abbab98c4b6ce70182b64e06221ab30bb3",
  "sha256-v1:346f8ac780fc05de36fe94742020a0b52242a03185ede626e6c8c33d770c8432",
  "sha256-v1:f80fe967fe59809fffabd8b7854945bae3ccdd337378623532516d4e15380854",
  "sha256-v1:9c64002713804505e86c877905753d18d2c78cce6270caf0b45d259013d758c7",
  "sha256-v1:bf96a648750d3c0f6094f27bb9e5ff1e73408f7ffce7ce3d63b6bb753deb1761",
  "sha256-v1:68721636da836e2b3892a19e4d4006b2d84d144c79b956a6e0c18c6b4198ff0d",
  "sha256-v1:5276ebc544ed2e1380b2f48072feb68e704bea6b5a2fb97ddeceabf57920a9f7",
  "sha256-v1:fa4ce31abea9c57b47b253d85a84e9bf4ffd8e33d19bdcf3113cc3d869949e4e",
  "sha256-v1:f3cfe5eaef4b1af3535d37b682ed309cbc1d7d6ad861f5bc46dfa042fbbe3c87",
  "sha256-v1:2de3f5b5d0a388cfddee9c5b88a6354fcc6f59d25a8c03d417d7309327e7680e",
  "sha256-v1:45e171489c486839321e456b07fbf7c22b2d66871c78ffb9b09faa020b67bd4c",
  "sha256-v1:b4e0dd3e4ebd03cf363fbe0e31b42c732fb2c402237c62c8e8d8e1aad32e9f97",
  "sha256-v1:c037913585ec3d534df67ff9e493fd985ef6c3c376907ac6b29d443deb75b9d7",
  "sha256-v1:1c195335f495c8557502d791e3e1cafa6559fb7874d8a293ce24cf3ae8793207",
  "sha256-v1:98a801c0f80fa2011bbe0c91a2bdac04e36cf49ab6c547149ab495a3ab43f2be",
  "sha256-v1:2be48ac5f13b34f01cb9f5e66943e502923d4c21ba4c35b7394cc3071fa7ad4e",
  "sha256-v1:7499ee3ed94311a38f13c45b7a8533b34ce21a190049f3ff8213c5490fac3afc",
  "sha256-v1:c167dbb1df3f970d23ea0101bef7a2eacef1a405974dea123627e50d03b24d33",
  "sha256-v1:08d93c493d58617f06731216c6cdd54b1576b23380e2cb6c1e55094b6d9596a2",
  "sha256-v1:3a1f6526c6cf558c724e068cc46c5655ae0ad1fc8c422613373815beb1e9c4cd",
  "sha256-v1:6d528477122732966541cbce36989a322e69dd16d2c34f7e1d96f49f6738bd2b",
  "sha256-v1:4c073ce375486e8b01615e2e6566b2aac24b6f537a19412405f38edb198e348d",
  "sha256-v1:7fceed7e6c28a2c9388a6c8033afe1f0bf64b1eaa05a6fd5ad41ec3419feb774",
  "sha256-v1:d8719f5a6dc9854d1267467dcc3a78614c17cdcfe92e926c7a6a471c04cf03a3",
  "sha256-v1:eac09a02ba8fb8cccb02f5d1c4ed55ff5499cfbda2179ae7e28f7224fb8b0f18",
  "sha256-v1:11be36ad933e94a1836df688bc7e864e1b6ccc239d9908f8e5ade8991b4cf84e",
  "sha256-v1:0e8ab2d35d2f0488fe17a7f73f9ba6bf7059a649004de1ad37f4e3b46f98de38",
  "sha256-v1:384bff824222e2eac5211c102796059a9fde690b1fd0785eeba7c413417a2908",
  "sha256-v1:388b2d3a28ebaf4004793d9bb95d8d82d6ef6044f6808b7129914aa86df6152b",
  "sha256-v1:73ea66595853ed444e5ab81c82d95215c1c302edb7b090920f34287ac1aa271e",
  "sha256-v1:66bc3c5986a7215eaca0b9ee629997ec8d685b6f85badfa39db6dd0f021cd5e2",
  "sha256-v1:4d0903632275323be221bf40492473ea65df8ea74586271d2f1ba0c43e659f3d",
  "sha256-v1:30a407af44ae221c4a82804c4750cd437265fcbeadec8e6d122e7b174886a239",
  "sha256-v1:104fb17ba0824bd7c2cf2d5f78f5a259d6a47edccc849cea307bfb9bfb692c70",
  "sha256-v1:d6c5635fdfbad68126802c82d981d20e426aac58bc2574e73db931350c22b044",
  "sha256-v1:d8042d9ef5eacfd68d78b4d9ff3dd0594a3aee22ab2ddafcf1cd6f10bf12913d",
  "sha256-v1:1c6f5366264769e27807d5c2e51f6b30e87f74b32e6001dc64a4c799f469da78",
  "sha256-v1:0b839e4c09a35ceeb5fa4e6343c3b495c36a95b8549bb4cc966ddb3c11582658",
  "sha256-v1:0beb795e4579c753880996534a6618d2b1c5c871f83410dc53ca9e4bcfcce89c",
  "sha256-v1:ae6e847c8a56fb79a689106bac220698fbfe317b147edda88d724eafa5dd7ca9",
  "sha256-v1:f0c13e4bc28149de0bdfa4d18daa1a39d344cfd7712d33e65768eef02a675ce7",
  "sha256-v1:6b37183bf7964e9719e6e1f4f28c3c95f3d8e385cf18dfdf1bbe15260dcdce34",
  "sha256-v1:2164a671ceea6cd4eaeee6a53decaf40ab4478081f21d523f56a659f282b4d44",
  "sha256-v1:fe6ec6b715fd06fa1d6a64d90ec3d2baa1ab4a4cdbfa8b8ddf74b85bd12cc2f2",
  "sha256-v1:ea5b1c16ac03f06209ae0f7824c3aff0f54607fecddae695aedf6b195566427e",
  "sha256-v1:06c79bacb55c4dc5cd21763a9980795b8be6af3b9192a749dab80887988c2d5f",
  "sha256-v1:29dc3ba35b32564e0ef970c0cd97f9e05b23cb515a46264a67f4103480633db6",
  "sha256-v1:1d1134f50012332f1456a157d1ff84587eee5a644b8e630bc0fe903310259a25",
  "sha256-v1:5f6f3009be2a622e812e513d151e29780d6429017c7db2748c9a0ed9e3368570",
  "sha256-v1:1a3e86c2456c860cca610d01095aff09cd33ffe48e9a82e3444390410047367f",
  "sha256-v1:2ecf2016ae3f2124fe1def9e53a60c0b08f6ad908ab9acacc2842950958284aa",
  "sha256-v1:bd5187442827b148fe280cf15d50cadb58c8c9f4cd159f799db79e7f8ae870c8",
  "sha256-v1:0214cc8896cfea6e434171f2860f7dd5776ffe4489cf5745d7e5cef4ad739ddc",
  "sha256-v1:00667178e02edd86858cdbccac90d91f2ab41c0d71d5e4b51162e88b3282ab6b",
  "sha256-v1:861b063707c697fb4ccf86ca8597dec8c4361083d457e0c8ddf07dbee06f4617",
  "sha256-v1:d4cb46538d40614f1ef96d01a3b7594778192e63a85e5f7b74041a6b6bec6e61"
]);
export const COMMAND_CAPACITY_PENDING=preparedCommandStoreCapacity(COMMAND_CAPACITY_DIGESTS);
