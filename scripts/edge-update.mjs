// Partner Center v1.1 updates existing listings only.
import fs from "node:fs";
import {setTimeout as sleep} from "node:timers/promises";
const {EDGE_PRODUCT_ID:id, EDGE_CLIENT_ID:client, EDGE_API_KEY:key} = process.env;
if (!id || !client || !key) throw Error("Configure Edge product ID and API credentials");
const base = "https://api.addons.microsoftedge.microsoft.com/v1/products/"+encodeURIComponent(id)+"/submissions";
const headers = {Authorization:"ApiKey "+key,"X-ClientID":client};
async function submit(path, type, body) {
  const url = base+path;
  const response = await fetch(url,{method:"POST",headers:{...headers,"Content-Type":type},body,redirect:"error"});
  if(response.status !== 202) throw Error("Store refused submission HTTP "+response.status);
  const operation = response.headers.get("location")?.split("/").pop();
  if(!operation) throw Error("Missing operation ID");
  for(let attempt=0;attempt<60;attempt++){
    await sleep(10000);
    const check = await fetch(url+"/operations/"+encodeURIComponent(operation),{headers,redirect:"error"});
    if(!check.ok) throw Error("Store status HTTP "+check.status);
    const result = await check.json();
    const status = result.status?.toLowerCase();
    if(status==="succeeded" || status==="success") return;
    if(status!=="inprogress" && status!=="running" && status!=="pending") throw Error("Store status "+status);
  }
  throw Error("Check the pending submission in Partner Center before retrying");
}
await submit("/draft/package","application/zip",fs.readFileSync("build/PESUClaw-edge.zip"));
await submit("","application/json",JSON.stringify({notes:"Reviewer instructions and sample course in the matching GitHub release at https://github.com/AAK1767/PESUClaw/releases"}));
console.log("Submitted Edge update for certification");
