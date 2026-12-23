import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import JSZip from "../src/lib/jszip.min.js";

for(const target of ["edge","firefox-store","chrome","firefox"]) {
  const archive = await JSZip.loadAsync(fs.readFileSync("build/PESUClaw-"+target+".zip"),{checkCRC32:true});
  const manifest = JSON.parse(await archive.file("manifest.json").async("string"));
  const store = target === "edge" || target === "firefox-store";
  for (const size of [16,32,48,64,128]) {
    const file = manifest.icons[size];
    assert.equal(manifest.action.default_icon[size],file);
    const png = await archive.file(file).async("nodebuffer");
    assert.equal(png.readUInt32BE(16),size);
    assert.equal(png.readUInt32BE(20),size);
  }
  assert((await archive.file("panel.css").async("string")).includes("data:image/png;base64,"));
  assert.equal(manifest.manifest_version,3);
  assert.equal(!!manifest.background,!store);
  assert.equal(!!archive.file("updates.js"),!store);
  assert.equal(!!archive.file("update-panel.js"),!store);
  assert.equal(manifest.optional_permissions?.includes("nativeMessaging") ?? false, target === "chrome");
  for (const file of ["Update PESUClaw.cmd", "Update-PESUClaw.ps1", "Enable Update Button.cmd", "UpdateHost.cs"]) {
    assert.equal(!!archive.file(file), target === "chrome");
  }
  assert.equal(manifest.permissions.includes("alarms"),!store);
  assert.equal(manifest.permissions.includes("storage"),!store);
  assert.equal(manifest.host_permissions.length,2);
  for(const script of manifest.content_scripts.flatMap(c=>c.js)) assert(archive.file(script));
  const [rule] = JSON.parse(await archive.file("rules.json").async("string"));
  assert.deepEqual(rule.condition.initiatorDomains,["www.pesuacademy.com"]);
  assert.deepEqual(Object.keys(archive.files).filter(f=>f.startsWith("demo/")),[]);
  console.log(target,manifest.version,"package OK");
}
for (const browser of ["Chrome","Firefox"]) {
  const responses = [];
  const cache = {};
  const event = {addListener(){}};
  const api = {
    runtime:{getManifest:()=>({version:"1.6.0",browser_specific_settings:browser==="Firefox"?{}:undefined}),
      onMessage:event,onInstalled:event,onStartup:event},
    storage:{local:{get:()=>cache,set:value=>Object.assign(cache,value)}},
    alarms:{create(){},onAlarm:event},action:{setBadgeText(){}},
  };
  const context = vm.createContext({chrome:api,AbortSignal,
    fetch:async()=>({ok:true,json:()=>responses.shift()})});
  vm.runInContext(fs.readFileSync("src/updates.js","utf8"),context);
  const name = "PESUClaw-"+browser+"-v1.10.0.zip";
  const url = "https://github.com/AAK1767/PESUClaw/releases/download/v1.10.0/"+name;
  const release = {tag_name:"v1.10.0",assets:[{name,browser_download_url:url,state:"uploaded",size:100}]};
  for(const bad of [{...release,draft:true},{...release,prerelease:true},{...release,assets:[]},
    {...release,assets:[{...release.assets[0],browser_download_url:"https://invalid.example"}]}])
    assert.equal(context.parseRelease(bad),null);
  responses.push(null,release);
  assert.equal((await context.check()).url,url);
  assert.equal((await context.check()).available,true);
  const stale = await context.check(true);
  assert.equal(stale.failures,1);
  assert.equal(stale.url,url);
  responses.push(release);
  assert.equal((await context.check(true)).failures,0);
  console.log(browser,"update checks OK");
}
