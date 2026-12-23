// Packaged only for manual installs. Never download or execute extension code.
const api = globalThis.browser || chrome;
const manifest = api.runtime.getManifest();
const browserName = manifest.browser_specific_settings ? "Firefox" : "Chrome";
const repo = "AAK1767/PESUClaw";
const base = "https://github.com/" + repo + "/releases";
const sources = [
  "https://api.github.com/repos/" + repo + "/releases/latest",
  "https://raw.githubusercontent.com/" + repo + "/updates/update.json",
  "https://cdn.jsdelivr.net/gh/" + repo + "@updates/update.json",
];
const interval = 360;
let pending;

function compare(a, b) {
  const right = b.split(".");
  for (const [i, n] of a.split(".").entries()) {
    const delta = Number(n) - Number(right[i]);
    if (delta) return delta;
  }
  return 0;
}

function parseRelease(data) {
  if (!/^v\d+\.\d+\.\d+$/.test(data.tag_name) || data.draft || data.prerelease) return null;
  const tag = data.tag_name;
  const file = "PESUClaw-" + browserName + "-" + tag + ".zip";
  const url = base + "/download/" + tag + "/" + file;
  if (!data.assets?.some(a => a.name === file && a.state === "uploaded" && a.size > 0 &&
      a.browser_download_url === url)) return null;
  return {version:tag.slice(1), url};
}

async function latest() {
  for (const source of sources) {
    try {
      const response = await fetch(source, {
        signal:AbortSignal.timeout(8000), cache:"no-store", credentials:"omit", referrerPolicy:"no-referrer",
      });
      if (response.ok) {
        const release = parseRelease(await response.json());
        if (release) return release;
      }
    } catch { /* Try the next endpoint. */ }
  }
  return null;
}

async function refresh(force) {
  const {update = {}} = await api.storage.local.get("update");
  if (force || !update.next || update.next <= Date.now() || update.next > Date.now()+interval*60000) {
    const result = await latest();
    if (result) {
      // A cached mirror can lag behind GitHub.
      if (!update.version || compare(result.version, update.version) >= 0) Object.assign(update,result);
      update.checkedAt = Date.now();
      update.failures = 0;
    } else {
      update.failures = (update.failures || 0) + 1;
    }
    const minutes = update.failures ? Math.min(interval, 5 * 2 ** (update.failures - 1)) : interval;
    update.next = Date.now() + minutes * 60000;
    await api.storage.local.set({update});
  }
  await api.alarms.create("release", {when:update.next});
  const available = !!update.version && compare(update.version, manifest.version) > 0;
  await api.action.setBadgeText({text:available ? "UPD" : ""});
  return { ...update, available };
}

function check(force = false) {
  if (!pending) pending = refresh(force).finally(() => { pending = null; });
  return pending;
}
api.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type === "open-update" && sender.tab &&
      manifest.optional_permissions?.includes("nativeMessaging")) {
    api.tabs.create({url: api.runtime.getURL("popup.html")}).then(() => reply(true), () => reply(false));
    return true;
  }
  if (message?.type !== "check-release") return;
  check(message.force === true).then(reply, () => reply({failures:1}));
  return true;
});
api.alarms.onAlarm.addListener(alarm => { if (alarm.name === "release") check(); });
api.runtime.onInstalled.addListener(() => check(true));
api.runtime.onStartup.addListener(() => check());
