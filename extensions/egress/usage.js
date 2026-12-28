const page = crypto.randomUUID();
const path = "/dashboard/org/frjtdvsrbaudpfhdyqre/usage";

function parseEgress(text, period) {
  const line = text.replace(/\s+/g, " ").trim().match(/^Egress\s+(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*GB\b/i);
  const cycle = period.replace(/\s+/g, " ").match(/(\d{1,2} [A-Za-z]{3} \d{4})\s*[-–—]\s*(\d{1,2} [A-Za-z]{3} \d{4})/);
  if (!line || !cycle) return null;
  const usedGb = Number(line[1].replace(",", "."));
  const quotaGb = Number(line[2].replace(",", "."));
  const start = Date.parse(cycle[1] + " UTC"), end = Date.parse(cycle[2] + " UTC");
  const now = Date.now();
  if (!(Number.isFinite(usedGb) && Number.isFinite(quotaGb) && quotaGb > 0 && start <= now && now < end)) return null;
  return { usedGb, quotaGb, cycleStart: new Date(start).toISOString().slice(0, 10), cycleEnd: new Date(end).toISOString().slice(0, 10) };
}

function read() {
  const filters = [...document.querySelectorAll('button,[role="combobox"]')].map(e => e.innerText.trim());
  if (!filters.includes("Current billing cycle") || !filters.includes("All projects")) return null;
  const link = document.querySelector('a[href$="#egress"]');
  if (!link) return null;
  const dates = [...document.querySelectorAll("time,span,p,div")]
    .filter(e => !e.childElementCount && /^\d{1,2} [A-Za-z]{3} \d{4}$/.test(e.textContent.trim()))
    .map(e => e.textContent.trim());
  if (dates.length >= 2) return parseEgress(link.innerText, dates.slice(0, 2).join(" - "));
  const period = [...document.querySelectorAll("time,span,p,div")].find(e =>
    e.childElementCount <= 5 && /^\s*\d{1,2} [A-Za-z]{3} \d{4}\s*[-–—]/.test(e.textContent));
  return period ? parseEgress(link.innerText, period.innerText) : null;
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (location.pathname !== path) return;
  if (msg.type === "refresh") {
    if (!read()) { respond({error:"filters"}); return; }
    respond({page});
    setTimeout(() => location.reload(), 50);
  } else if (msg.type === "reading" && document.readyState === "complete") {
    respond({page, reading:read()});
  }
});
chrome.runtime.sendMessage({type:"usage-ready"}).catch(() => {});
