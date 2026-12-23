// Isolated world. Do not expose extension messaging to the course page.
const api = globalThis.browser || chrome;
let last;
function updatePanel() {
  const footer = document.getElementById("pesu-foot-status");
  if (!footer || last === footer) return;
  last = footer;
  const notice = document.querySelector("#pesu-dl-helper .pesu-dl-update");
  async function show() {
    const info = await api.runtime.sendMessage({type:"check-release"}).catch(() => null);
    if (!footer.isConnected) return;
    footer.textContent = info?.available ? "Update available" :
      !info || info.failures ? "Check unavailable" : "Up to date";
    footer.dataset.kind = info && !info.available && !info.failures ? "ok" : "warn";
    if (notice && info?.available) {
      const link = document.createElement("a");
      link.href = info.url;
      link.textContent = "Download v" + info.version;
      link.rel = "noreferrer";
      notice.replaceChildren(link, " and reload after replacing the extension files.");
      notice.style.display = "block";
    }
  }
  show();
}
new MutationObserver(updatePanel).observe(document.body, {childList:true, subtree:true});
updatePanel();
