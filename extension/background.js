// Botón de la extensión: abre/cierra el panel dentro de WhatsApp Web.
const WA_URL = "https://web.whatsapp.com/";

let writing = Promise.resolve();
const MAX_BYTES = 2_000_000;
function clean(value, depth = 0) {
  if (depth > 4) return '[omitido]';
  if (typeof value === 'string') return value.slice(0, 3000).replace(/https?:\/\/[^\s]+/gi, '[url]').replace(/\d{7,}/g, '[id]');
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 30).map(v => clean(v, depth + 1));
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).slice(0, 40).filter(([k]) => !/^(?:__proto__|constructor|prototype|name|nombre|title|formattedTitle|mediaKey|encFilehash|filehash|directPath|token|password|authorization|cookie)$/i.test(k)).map(([k,v]) => [k.slice(0,100), clean(v,depth+1)]));
  return '[omitido]';
}
function appendLog(batch) {
  const entries = batch.slice(0,200).filter(e => e && ['info','warn','error','debug'].includes(e.level) && typeof e.event === 'string').map(e => ({ts:new Date().toISOString(), level:e.level, event:clean(e.event), run:clean(e.run), session:clean(e.session), data:clean(e.data)}));
  const task = writing.then(async () => {
    const {log} = await chrome.storage.local.get({log:[]});
    const all = (Array.isArray(log) ? log : []).concat(entries).slice(-5000);
    const kept = []; let bytes = 0;
    for (let i=all.length-1;i>=0;i--) {
      bytes += JSON.stringify(all[i]).length * 3 + 2;
      if (bytes > MAX_BYTES) break;
      kept.push(all[i]);
    }
    await chrome.storage.local.set({log:kept.reverse()});
  });
  writing = task.catch(() => {});
  return task;
}
async function logToStorage(level,event,data) {
  await appendLog([{level,event,data,run:null,session:'fondo'}]).catch(() => {});
}

async function togglePanelIn(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { waas: "togglePanel" });
  } catch (e) {
    // La pestaña se abrió antes de instalar/recargar la extensión: no tiene los scripts.
    await logToStorage("warn", "fondo:pestana-sin-scripts", { error: String(e && e.message || e) });
    pendingOpen.add(tabId);
    await chrome.tabs.reload(tabId);
  }
}

const pendingOpen = new Set();

chrome.action.onClicked.addListener(async (tab) => {
  try {
    if (tab && tab.url && tab.url.startsWith(WA_URL)) return await togglePanelIn(tab.id);
    const [waTab] = await chrome.tabs.query({ url: WA_URL + "*" });
    if (waTab) {
      await chrome.tabs.update(waTab.id, { active: true });
      await chrome.windows.update(waTab.windowId, { focused: true });
      return await togglePanelIn(waTab.id);
    }
    const created = await chrome.tabs.create({ url: WA_URL });
    pendingOpen.add(created.id);
  } catch (e) {
    await logToStorage("error", "fondo:error-boton", { error: String(e && e.stack || e) });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url?.startsWith(WA_URL)) return;
  if (!msg || typeof msg !== "object") return;
  if (msg.waas === "appendLog" && Array.isArray(msg.batch)) {
    appendLog(msg.batch).then(() => respond({ok:true}), () => respond({ok:false}));
    return true;
  }
  if (msg.waas === "openLog") chrome.runtime.openOptionsPage();
  if (msg.waas === "pageReady" && sender.tab && pendingOpen.has(sender.tab.id)) {
    pendingOpen.delete(sender.tab.id);
    chrome.tabs.sendMessage(sender.tab.id, { waas: "togglePanel" }).catch(() => {});
  }
});
