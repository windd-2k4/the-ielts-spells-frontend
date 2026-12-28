const usage = "https://supabase.com/dashboard/org/frjtdvsrbaudpfhdyqre/usage";
const dashboards = ["http://localhost:5174", "https://management.theieltsspells.io.vn"];
let pending;

async function refresh() {
  const { usageTab } = await chrome.storage.session.get("usageTab");
  if (!Number.isInteger(usageTab)) return { error: "open" };
  // The tab must identify itself as the configured Usage page before reloading.
  const send = type => chrome.tabs.sendMessage(usageTab, { type }, { frameId: 0 }).catch(() => null);
  const initial = await send("refresh");
  if (!initial?.page) return { error: initial?.error || "open" };
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 450));
    const result = await send("reading");
    if (result && result.page !== initial.page && result.reading) return { reading: result.reading };
  }
  return { error: "timeout" };
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (sender.frameId !== 0 || !sender.tab || !sender.url) return;
  const url = new URL(sender.url);
  if (msg.type === "usage-ready" && url.origin + url.pathname === usage) {
    chrome.storage.session.set({ usageTab: sender.tab.id }).then(() => respond(true));
    return true;
  }
  if (msg.type !== "refresh-egress" || !dashboards.includes(url.origin)) return;
  pending ??= refresh().catch(() => ({ error: "open" })).finally(() => { pending = undefined; });
  pending.then(respond);
  return true;
});
