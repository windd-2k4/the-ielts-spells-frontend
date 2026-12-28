if (["http://localhost:5174", "https://management.theieltsspells.io.vn"].includes(location.origin)) {
  document.documentElement.dataset.spellsEgress = "1";
  let lastClick = -Infinity;
  window.addEventListener("click", event => {
    if (event.isTrusted && event.target.closest?.("[data-refresh-egress]")) lastClick = performance.now();
  }, true);
  window.addEventListener("message", async event => {
    if (event.source !== window || event.origin !== location.origin || location.pathname !== "/dashboard" ||
        event.data?.type !== "spells.egress.read" || performance.now() - lastClick > 2000) return;
    lastClick = -Infinity;
    let result;
    try { result = await chrome.runtime.sendMessage({ type: "refresh-egress" }); }
    catch { result = { error: "extension" }; }
    window.postMessage({ type: "spells.egress.result", id: event.data.id, result }, location.origin);
  });
}
