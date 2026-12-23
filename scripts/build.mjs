// Node 20+, using only the ZIP library already shipped with PESUClaw.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import JSZip from "../src/lib/jszip.min.js";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const args = process.argv.slice(2);
const target = args.find(a => a !== "--zip") || "all";
if (!["all", "chrome", "firefox"].includes(target)) throw Error("Expected chrome, firefox or all");
const files = ["content.js","popup.html","popup.js","panel.css","lib/jszip.min.js","lib/pdf-lib.min.js",
  ...["16","32","48","64","128"].map(size=>"icons/icon"+size+".png")];
const read = path => path.endsWith(".png") ? fs.readFileSync(path) :
  fs.readFileSync(path,"utf8").replace(/\r\n/g,"\n");
const updaterFiles = ["Update PESUClaw.cmd", "Update-PESUClaw.ps1", "Enable Update Button.cmd", "UpdateHost.cs"];
const json = value => JSON.stringify(value,null,2) + "\n";
async function zip(name, entries) {
  const archive = new JSZip();
  for (const [path, content] of Object.entries(entries)) {
    archive.file(path,content,{date:new Date("2026-01-01T00:00:00Z"),createFolders:false});
  }
  fs.writeFileSync("build/" + name + ".zip",await archive.generateAsync({type:"nodebuffer",compression:"DEFLATE"}));
}
const source = ["demo/index.html","demo/jquery.min.js","demo/jquery-LICENSE.txt","scripts/build.mjs","LICENSE","PRIVACY.md","docs/REVIEW.md","platforms/chrome/rules.json",
  "platforms/chrome/manifest.json","platforms/firefox/manifest.json",...files.map(f=>"src/"+f),
  "src/updates.js","src/update-panel.js",...updaterFiles.map(file=>"scripts/"+file)];
for (const browser of ["chrome","firefox"]) {
  if (target !== "all" && browser !== target) continue;
  const manifest = JSON.parse(read("platforms/"+browser+"/manifest.json"));
  if (!read("src/content.js").includes('PESUCLAW_VERSION = "' + manifest.version + '"')) throw Error("Version mismatch");
  for (const store of [true,false]) {
    const config = structuredClone(manifest);
    const name = store ? (browser === "chrome" ? "edge" : "firefox-store") : browser;
    const folder = "build/"+name;
    const entries = Object.fromEntries(files.map(f=>[f,read("src/"+f)]));
    // Injected CSS must not resolve the icon against the host page.
    entries["panel.css"] = entries["panel.css"].replace("icons/icon64.png",
      "data:image/png;base64," + entries["icons/icon64.png"].toString("base64"));
    entries["rules.json"] = read("platforms/chrome/rules.json");
    if (!store) {
      config.permissions.push("storage","alarms");
      config.background = browser === "chrome" ? {service_worker:"updates.js"} : {scripts:["updates.js"]};
      config.content_scripts.push({matches:config.content_scripts[0].matches,js:["update-panel.js"]});
      entries["updates.js"] = read("src/updates.js");
      entries["update-panel.js"] = read("src/update-panel.js");
      if (browser === "chrome") {
        config.optional_permissions = ["nativeMessaging"];
        for (const file of updaterFiles) {
          entries[file] = read("scripts/"+file).replace(/\n/g,"\r\n");
        }
      }
    }
    entries["manifest.json"] = json(config);
    if (fs.existsSync(folder) && fs.lstatSync(folder).isSymbolicLink()) throw Error("Unexpected link: "+folder);
    fs.rmSync(folder,{recursive:true,force:true});
    fs.mkdirSync(folder+"/icons",{recursive:true});
    fs.mkdirSync(folder+"/lib");
    for(const [path,content] of Object.entries(entries)) fs.writeFileSync(folder+"/"+path,content);
    if(args.includes("--zip")) await zip("PESUClaw-"+name,entries);
    console.log("Built",name,manifest.version);
  }
}
if(args.includes("--zip")) {
  const review = Object.fromEntries(source.map(f=>[f,read(f)]));
  review["README.md"] = review["docs/REVIEW.md"];
  await zip("PESUClaw-review-source",review);
}
