const api = globalThis.browser || chrome;
const manifest = api.runtime.getManifest();
const statusEl = document.getElementById("update-status");
const button = document.getElementById("releases-link");
const canLaunchUpdater = manifest.optional_permissions?.includes("nativeMessaging") &&
  (navigator.userAgentData?.platform === "Windows" || navigator.platform.startsWith("Win"));
document.getElementById("version-footer").textContent = "Installed v" + manifest.version;

function addUpdaterButton(container) {
  const install = document.createElement("button");
  install.type = "button";
  install.className = "btn btn-ghost local-update";
  install.textContent = "Install update";
  const feedback = document.createElement("div");
  feedback.setAttribute("role", "status");
  container.append(install, feedback);
  install.addEventListener("click", async () => {
    install.disabled = true;
    feedback.textContent = "";
    try {
      const allowed = await api.permissions.request({permissions: ["nativeMessaging"]});
      if (!allowed) {
        feedback.textContent = "Allow the updater permission to install from here.";
        return;
      }
      const host = "com.pesuclaw.updater." + api.runtime.id;
      const result = await api.runtime.sendNativeMessage(host, {command: "update"});
      if (!result?.started) throw new Error("Updater did not start");
      feedback.textContent = "Confirm the update in the Windows dialog.";
    } catch {
      feedback.textContent = "Run Enable Update Button.cmd once in your installed PESUClaw folder, then try again.";
    } finally {
      install.disabled = false;
    }
  });
}

async function check(force) {
  if (button.getAttribute("aria-disabled") === "true") return;
  button.setAttribute("aria-disabled", "true");
  statusEl.textContent = "Checking for updates…";
  statusEl.className = "update checking";
  const info = await api.runtime.sendMessage({type:"check-release",force}).catch(() => null);
  button.removeAttribute("aria-disabled");
  if (info?.available) {
    const link = document.createElement("a");
    link.href = info.url;
    link.textContent = "Download v" + info.version;
    link.rel = "noreferrer";
    link.target = "_blank";
    statusEl.className = "update available";
    statusEl.replaceChildren(document.createElement("div"));
    statusEl.firstChild.append(info.failures ? "Last known update · " : "", link);
    if (canLaunchUpdater) addUpdaterButton(statusEl.firstChild);
    else statusEl.firstChild.append(" · Replace files and reload.");
  } else if (!info || info.failures) {
    statusEl.className = "update error";
    statusEl.textContent = "Update check unavailable. Automatic retry scheduled.";
  } else {
    statusEl.className = "update ready";
    statusEl.textContent = "Up to date · v" + manifest.version;
  }
}
if (manifest.background) {
  button.textContent = "Check now";
  button.addEventListener("click", event => {event.preventDefault(); check(true);});
  check(false);
} else {
  statusEl.className = "update ready";
  statusEl.textContent = "Updates are managed by your browser.";
  button.href = "https://github.com/AAK1767/PESUClaw/blob/master/PRIVACY.md";
  button.textContent = "Privacy";
}
