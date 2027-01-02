// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {releaseLinks} from "../scripts/release-plan.mjs";

test("testing and stable releases retain separate manifests and version-specific archive URLs",()=>{
  const testing=releaseLinks({repository:"example/ballistic-asphalt",version:"0.2.0-alpha.1",channel:"testing",stage:"alpha"});
  assert.equal(testing.manifest,"https://raw.githubusercontent.com/example/ballistic-asphalt/main/channels/testing/system.json");
  assert.equal(testing.download,"https://github.com/example/ballistic-asphalt/releases/download/v0.2.0-alpha.1/ballistic-asphalt-0.2.0-alpha.1.zip");
  assert.equal(testing.sourceArchive,"ballistic-asphalt-0.2.0-alpha.1-source.zip");
  assert.equal(testing.sourceDownload,"https://github.com/example/ballistic-asphalt/releases/download/v0.2.0-alpha.1/ballistic-asphalt-0.2.0-alpha.1-source.zip");
  const stable=releaseLinks({repository:"example/ballistic-asphalt",version:"1.0.0",channel:"stable",stage:"release"});
  assert(stable.manifest.endsWith("/stable/system.json"));assert.notEqual(stable.manifest,testing.manifest);
});
test("alpha, beta and prerelease versions cannot be prepared for the stable channel",()=>{
  for(const [version,stage]of [["0.2.0","release"],["1.0.0","alpha"],["1.0.0","beta"],["1.0.0-rc.1","release"]])assert.throws(()=>releaseLinks({repository:"example/project",version,stage,channel:"stable"}),/policy/);
});
test("release metadata rejects path injection and malformed release versions",()=>{
  const base={repository:"example/project",version:"1.0.0",channel:"testing",stage:"beta"};
  for(const repository of ["../project","owner/repo/path","owner/repo;echo","https://github.com/owner/repo"])assert.throws(()=>releaseLinks({...base,repository}));
  for(const version of ["v1.0.0","1.0","01.0.0","1.0.0/../../stable"])assert.throws(()=>releaseLinks({...base,version}));
});
