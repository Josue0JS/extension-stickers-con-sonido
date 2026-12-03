// Interfaz: panel en Shadow DOM que se abre con el botón de la extensión.
// Tres pestañas, cada una con su formulario: video con su sonido, imagen + audio, y video o GIF + otro audio.
// Sin innerHTML (WhatsApp Web usa Trusted Types): todo el DOM se crea con createElement.
(() => {
  const WAAS = (window.WAAS = window.WAAS || {});
  const log = (lvl, ev, data) => WAAS.log(lvl, ev, data);
  const FRAME = 1 / 30;     // paso del ajuste fino
  const MIN_LEN = 0.3;      // duración mínima de un tramo
  const DEFAULT_LEN = 10;   // tramo inicial al abrir un archivo

  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, "Segoe UI", Roboto, sans-serif; }
  .overlay { position: fixed; inset: 0; z-index: 2147483001; background: rgba(0,0,0,.5); display: flex; align-items: center; justify-content: center; }
  .panel { --bg:#ffffff; --fg:#111b21; --muted:#667781; --card:#f0f2f5; --line:#d1d7db; --accent:#00a884; --accent-fg:#fff;
           --ok:#25d366; --ok-bg:rgba(37,211,102,.18); --warn:#d29a00; --warn-bg:rgba(240,180,0,.2); --no:#8696a0; --err:#d13b3b;
           width: min(680px, 96vw); max-height: 94vh; overflow: auto; background: var(--bg); color: var(--fg);
           border-radius: 14px; padding: 18px 20px 14px; box-shadow: 0 12px 48px rgba(0,0,0,.45); font-size: 14px; }
  .panel.dark { --bg:#111b21; --fg:#e9edef; --muted:#8696a0; --card:#202c33; --line:#2a3942; --ok-bg:rgba(37,211,102,.22); --warn-bg:rgba(240,180,0,.22); }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
  h2 { margin: 0; font-size: 19px; }
  .muted { color: var(--muted); font-size: 12px; }
  .hdr-r { display: flex; align-items: center; gap: 8px; flex: none; }
  .kofi { display: inline-flex; align-items: center; gap: 4px; padding: 5px 13px; border-radius: 18px; background: #fff3cf; border: 1px solid #f2c14e;
          color: #7a4b00; font-size: 12.5px; font-weight: 700; text-decoration: none; white-space: nowrap; transition: background .12s, border-color .12s; }
  .panel.dark .kofi { background: rgba(255,196,60,.12); border-color: rgba(255,196,60,.45); color: #ffcf66; }
  .kofi:hover { background: #ffe9a8; }
  .panel.dark .kofi:hover { background: rgba(255,196,60,.22); }
  .note { color: var(--warn); font-size: 12.5px; }
  .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--line); margin: 6px 0 4px; }
  .tabs button { border: none; background: none; color: var(--muted); padding: 8px 12px; font-size: 13.5px; font-weight: 600; border-bottom: 3px solid transparent; margin-bottom: -1px; }
  .tabs button.on { color: var(--fg); border-bottom-color: var(--accent); }
  .tabdesc { margin: 6px 2px 0; }
  section { background: var(--card); border-radius: 10px; padding: 12px 14px; margin: 10px 0; }
  section.off { opacity: .45; pointer-events: none; }
  h3 { margin: 0 0 8px; font-size: 14px; display: flex; align-items: center; gap: 8px; }
  h3 .n { display: inline-flex; width: 22px; height: 22px; border-radius: 50%; background: var(--accent); color: var(--accent-fg); align-items: center; justify-content: center; font-size: 12px; }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 6px 0; }
  .grow { flex: 1; }
  button { font: inherit; cursor: pointer; }
  button:disabled { opacity: .45; cursor: default; }
  .act { padding: 8px 16px; border-radius: 18px; border: none; background: var(--accent); color: var(--accent-fg); font-weight: 600; }
  .sec { padding: 5px 11px; border-radius: 14px; border: 1px solid var(--line); background: var(--bg); color: var(--fg); font-size: 12.5px; }
  .icon { width: 28px; padding: 4px 0; text-align: center; }
  .close { background: none; border: none; font-size: 22px; color: var(--muted); line-height: 1; }
  input[type=text] { width: 200px; padding: 4px 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg); color: var(--fg); font: inherit; }
  .meta { display: grid; grid-template-columns: auto 1fr; gap: 6px 10px; align-items: center; margin: 4px 0 10px; }
  input[type=number] { width: 78px; padding: 4px 6px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg); color: var(--fg); font: inherit; }
  select { padding: 4px 6px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg); color: var(--fg); font: inherit; max-width: 100%; }
  label.chk { display: flex; gap: 8px; align-items: flex-start; margin: 6px 0; }
  video { display: block; width: 100%; max-height: 260px; background: #000; border-radius: 8px; }
  .thumb { width: 150px; height: 150px; object-fit: contain; border-radius: 8px; background: repeating-conic-gradient(#bbb 0 25%, #eee 0 50%) 50% / 18px 18px; }
  .track { position: relative; height: 34px; margin: 12px 8px 6px; background: var(--line); border-radius: 6px; cursor: pointer; touch-action: none; user-select: none; }
  .track.audio { height: 48px; }
  .track canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .track .sel { position: absolute; top: 0; bottom: 0; background: rgba(0,168,132,.35); border-top: 2px solid var(--accent); border-bottom: 2px solid var(--accent); pointer-events: none; }
  .track .handle { position: absolute; top: -5px; bottom: -5px; width: 14px; margin-left: -7px; background: var(--accent); border-radius: 4px; cursor: ew-resize; }
  .track .handle::after { content: ""; position: absolute; left: 4px; top: 10px; bottom: 10px; width: 4px; border-left: 1px solid rgba(255,255,255,.8); border-right: 1px solid rgba(255,255,255,.8); }
  .track .ph { position: absolute; top: -8px; bottom: -8px; width: 2px; margin-left: -1px; background: var(--fg); pointer-events: none; }
  .times { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); margin: 0 8px; }
  .trim { display: grid; grid-template-columns: auto auto 1fr; gap: 6px 10px; align-items: center; }
  .seg { display: inline-flex; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; }
  .seg button { border: none; padding: 5px 12px; background: var(--bg); color: var(--fg); font-size: 12.5px; }
  .seg button.on { background: var(--accent); color: var(--accent-fg); }
  .summary { background: var(--bg); border-radius: 8px; padding: 8px 10px; margin: 6px 0; font-size: 13px; }
  table.grid { border-collapse: separate; border-spacing: 3px; margin: 6px 0; font-size: 11.5px; }
  table.grid th { color: var(--muted); font-weight: 600; padding: 2px 4px; text-align: center; }
  table.grid th.side { text-align: right; }
  table.grid td button { width: 52px; padding: 5px 0; border-radius: 6px; border: 1px solid transparent; font-size: 11.5px; background: transparent; color: var(--no); }
  table.grid td button.ok { background: var(--ok-bg); color: var(--fg); }
  table.grid td button.baja { background: var(--warn-bg); color: var(--fg); }
  table.grid td button.no, table.grid td button.fuera { cursor: default; opacity: .6; }
  table.grid td button.sel { border-color: var(--fg); font-weight: 700; }
  .legend { display: flex; gap: 12px; flex-wrap: wrap; font-size: 11.5px; color: var(--muted); }
  .legend i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; vertical-align: -2px; margin-right: 4px; }
  .stale { color: var(--warn); font-size: 12.5px; font-weight: 600; }
  .bar { height: 6px; background: var(--line); border-radius: 3px; overflow: hidden; margin-top: 8px; }
  .bar > div { height: 100%; width: 0; background: var(--accent); transition: width .2s; }
  .status { font-size: 13px; margin: 6px 0 0; min-height: 18px; }
  .status.err { color: var(--err); font-weight: 600; }
  .result { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; margin-top: 10px; }
  details { margin-top: 8px; }
  summary { cursor: pointer; color: var(--muted); font-size: 12.5px; }
  .logbox { max-height: 150px; overflow: auto; font: 11px/1.35 ui-monospace, Consolas, monospace; background: var(--bg); padding: 6px 8px; border-radius: 6px; white-space: pre-wrap; margin-top: 6px; }
  .logbox .e { color: var(--err); } .logbox .w { color: var(--warn); }
  .pack-dialog {
  width: min(440px, 92vw);
  max-height: 85vh;
  overflow: auto;
  padding: 22px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--bg);
  color: var(--fg);
  box-shadow: 0 16px 48px rgba(0,0,0,.35);
  font-size: 14px;
}

.pack-dialog::backdrop {
  background: rgba(0,0,0,.65);
}

.pack-dialog header {
  align-items: center;
  margin-bottom: 12px;
}

.pack-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 260px;
  overflow-y: auto;
  margin: 16px 0;
}

.pack-option {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--fg);
  text-align: left;
  transition: border-color .15s, background .15s;
}

.pack-option:hover {
  border-color: var(--accent);
}

.pack-option.selected {
  border-color: var(--accent);
  background: rgba(0,168,132,.12);
}

.pack-folder {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  border-radius: 10px;
  background: rgba(0,168,132,.12);
  font-size: 22px;
}

.pack-option-title {
  font-weight: 600;
  margin-bottom: 4px;
}

.pack-check {
  color: var(--accent);
  font-size: 18px;
}

.pack-dialog input[type=text] {
  width: 100%;
  padding: 10px 12px;
  margin: 6px 0 10px;
  border-radius: 8px;
}

.pack-dialog input:focus {
  outline: 1px solid var(--accent);
  border-color: var(--accent);
}

.pack-new {
  width: 100%;
  padding: 10px;
  border: 1px dashed var(--line);
  border-radius: 10px;
  background: transparent;
  color: var(--accent);
  font-weight: 600;
}

.pack-new-form {
  margin-top: 10px;
  padding: 12px;
  border-radius: 10px;
  background: var(--card);
}

.pack-divider {
  height: 1px;
  background: var(--line);
  margin: 16px 0;
}

.pack-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}
  .library {
  padding: 16px 0;
}

.library-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.library-header h3 {
  margin: 0;
  font-size: 18px;
}

.library-search {
  width: 100%;
  padding: 11px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  margin-bottom: 16px;
  background: var(--card);
  color: var(--fg);
}

.library-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.library-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  cursor: pointer;
  transition: border-color .15s;
}

.library-card:hover {
  border-color: var(--accent);
}

.library-icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  border-radius: 12px;
  background: rgba(0,168,132,.12);
  color: var(--accent);
}

.library-info {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.library-name {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 4px;
}

.library-arrow {
  color: var(--accent);
  font-size: 24px;
}

.library-empty {
  text-align: center;
  padding: 36px 16px;
  border: 1px dashed var(--line);
  border-radius: 12px;
}

.library-new-form {
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  margin-bottom: 16px;
}

.library-new-form input {
  width: 100%;
  margin-bottom: 10px;
}.library-detail {
  padding: 4px 0;
}

.library-detail-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.library-detail-header h3 {
  margin: 0 0 4px;
}

.library-sticker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px;
}

.library-sticker {
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  min-width: 0;
}

.library-sticker-preview {
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 8px;
  background: rgba(128,128,128,.06);
  margin-bottom: 10px;
  overflow: hidden;
}

.library-sticker-preview img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.library-sticker-name {
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-bottom: 5px;
}

.library-sticker-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}

.library-sticker-actions button {
  flex: 1;
  font-size: 12px;
}.library-danger {
  padding: 9px 16px;
  border: 1px solid #e05252;
  border-radius: 20px;
  background: rgba(224,82,82,.12);
  color: #e05252;
  font-weight: 600;
  cursor: pointer;
}

.library-danger:hover {
  background: rgba(224,82,82,.22);
}

  .panel { width:min(1240px,96vw); padding:22px; border:1px solid var(--line); border-radius:22px; }
  .panel.dark { --bg:#10191f; --card:#19262e; --line:#2c3d46; --accent:#079b83; --fg:#edf5f5; --muted:#a0b1b9; }
  .workspace { display:grid; grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) minmax(0,.85fr); gap:14px; align-items:start; }
  .workspace > * { min-width:0; }
  .workspace section { border:1px solid var(--line); border-radius:16px; padding:14px; margin:0 0 10px; }
  .tabs { margin:14px 0; gap:8px; border:0; flex-wrap:wrap; }
  .tabs button { border:1px solid transparent; border-radius:10px; padding:10px 16px; }
  .tabs button.on { background:rgba(0,168,132,.13); border-color:var(--accent); color:var(--fg); }
  .act,.sec { border-radius:10px; padding:9px 13px; transition:background .15s,transform .15s,border-color .15s; }
  .act:not(:disabled):hover { background:#087e6e; transform:translateY(-1px); }
  .sec:not(:disabled):hover { border-color:var(--accent); }
  button:focus-visible,summary:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
  .workspace-output .act { flex:1; min-height:44px; }
  .workspace-output select,.workspace-output input[type=text] { max-width:100%; width:100%; }
  .workspace video { max-height:150px; }
  .workspace .trim { grid-template-columns:auto minmax(0,1fr); gap:4px; }
  .workspace .trim > :nth-child(3n) { grid-column:2; }
  .workspace .trim input { width:68px; }
  .workspace .trim .icon { width:26px; padding:4px; }
  .file-info { overflow-wrap:anywhere; min-width:0; }
  .preview-empty { aspect-ratio:1; display:grid; align-content:center; justify-items:center; gap:12px; border:1px dashed var(--line); border-radius:14px; color:var(--muted); background:var(--bg); text-align:center; padding:12px; }
  .preview-empty span { font-size:48px; color:var(--accent); }
  .preview-card .result { display:grid; gap:10px; }
  .preview-card .thumb { width:100%; height:auto; aspect-ratio:1; background:repeating-conic-gradient(#26343c 0 25%,#34454d 0 50%) 50% / 20px 20px; }
  .preview-card audio { width:100%; }
  .preview-chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
  .preview-chips span,.auto-note { background:rgba(0,168,132,.10); border:1px solid rgba(0,168,132,.25); border-radius:9px; padding:6px 9px; font-size:12px; }
  .auto-note { margin-top:10px; }
  .manual-options { overflow-x:auto; }
  .library-list { display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); }
  @media(max-width:1000px) { .workspace { grid-template-columns:minmax(0,1fr) minmax(0,1fr); } .workspace-output { grid-column:2; } .workspace-input { grid-row:span 2; } }
  @media(max-width:650px) { .workspace { grid-template-columns:minmax(0,1fr); } .workspace-output { grid-column:auto; } .workspace-input { grid-row:auto; } .panel { padding:12px; } }

  .workspace .trim { grid-template-columns:1fr 1fr; gap:10px; }
  .workspace .trim > :nth-child(3n) { grid-column:auto; }
  .trim label { display:grid; gap:5px; color:var(--muted); font-size:12px; }
  .workspace .trim input { width:100%; padding:8px; }
  .trim .trim-length { grid-column:1/-1; }
  .sound-player { display:flex; align-items:center; gap:9px; width:100%; max-width:280px; margin:4px auto 16px; padding:10px 12px; border:1px solid var(--line); border-radius:16px; background:var(--bg); }
  .sound-player button { flex:none; display:grid; place-items:center; width:34px; height:34px; padding:0; border-radius:50%; border:0; background:var(--accent); color:white; }
  .sound-player button.sound-mute { width:26px; height:30px; background:transparent; color:var(--muted); }
  .sound-player button svg { width:18px; height:18px; }
  .sound-player .sound-track { flex:1; min-width:0; }
  .sound-wave { position:relative; height:30px; }
  .sound-bars { display:flex; align-items:center; gap:2px; height:100%; pointer-events:none; }
  .sound-bars span { flex:1; min-width:0; border-radius:3px; background:var(--muted); opacity:.42; }
  .sound-bars span.played { background:var(--accent); opacity:1; }
  .sound-player input { position:absolute; inset:0; width:100%; height:100%; margin:0; opacity:0; cursor:pointer; }
  .sound-wave:focus-within { outline:2px solid var(--accent); outline-offset:3px; border-radius:4px; }
  .sound-player .times { margin:3px 0 0; font-size:10px; font-variant-numeric:tabular-nums; }
  .preview-card .result > div { min-width:0; }
  .preview-card .result audio { display:none; }
  .brand-art { display:flex; align-items:center; justify-content:center; gap:12px; padding:18px 6px; min-height:110px; }
  .brand-art img { width:42%; max-width:130px; aspect-ratio:1; object-fit:contain; mix-blend-mode:screen; opacity:.85; }
  .brand-caption { text-align:center; color:var(--muted); font-size:11px; letter-spacing:.04em; }
  .workspace-output .brand-panel { margin-top:12px; }

  .recipient-dialog { width:min(416px,94vw); height:min(780px,88vh); max-height:88vh; padding:0; border:0; border-radius:12px; background:#161616; color:#f1f1f1; overflow:hidden; }
  .recipient-dialog[open] { display:flex; flex-direction:column; }
  .recipient-dialog .recipient-header { display:flex; align-items:center; justify-content:flex-start; gap:14px; padding:15px 14px 10px; margin:0; }
  .recipient-header h2 { font-size:16px; font-weight:600; }
  .recipient-dialog .close { color:#aaa; padding:0; width:24px; }
  .recipient-search { display:flex; align-items:center; gap:10px; margin:8px 9px 14px; padding:0 16px; border:2px solid #21b963; border-radius:30px; color:#aaa; }
  .recipient-dialog .recipient-search input { border:0; outline:0; background:transparent; color:#eee; padding:10px 0; margin:0; width:100%; min-width:0; }
  .recipient-dialog .recipient-search input:focus { outline:none; }
  .recipient-list { flex:1; min-height:0; overflow-y:auto; scrollbar-width:thin; scrollbar-color:#444 transparent; }
  .recipient-heading { padding:12px 16px; color:#aaa; font-size:13px; }
  .recipient-row { display:flex; align-items:center; gap:15px; min-height:72px; padding:10px 18px; cursor:pointer; }
  .recipient-row:hover,.recipient-row:focus-within { background:#242424; }
  .recipient-row input { width:18px; height:18px; flex:none; margin:0 15px 0 0; accent-color:#21c763; cursor:pointer; }
  .recipient-avatar { position:relative; display:grid; place-items:center; flex:none; width:49px; height:49px; border-radius:50%; overflow:hidden; background:#343b3e; color:#aab5b9; }
  .recipient-avatar svg { width:27px; height:27px; }
  .recipient-avatar img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
  .recipient-info { flex:1; min-width:0; }
  .recipient-name,.recipient-sub { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .recipient-name { font-size:15px; font-weight:600; margin-bottom:4px; }
  .recipient-sub { color:#aaa; font-size:13px; }
  .recipient-footer { display:flex; align-items:center; gap:12px; padding:12px 16px; border-top:1px solid #333; background:#1c1c1c; }
  .recipient-footer .muted { flex:1; color:#aaa; }
  .recipient-footer .act { background:#21c763; color:#102719; border-radius:24px; padding:12px 20px; }
  @media(prefers-reduced-motion:reduce) { * { transition:none!important; } }
  `;

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === "class") el.className = v;
        else if (k === "style") el.style.cssText = v;
        else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
        else if (k in el) el[k] = v;
        else el.setAttribute(k, v);
      }
    }
    for (const c of children.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }

  function attachStyles(root) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } catch (e) {
      log("warn", "ui:estilos-fallback", e);
      root.append(h("style", { textContent: CSS }));
    }
  }

  function download(blob, name) {
    const a = h("a", { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  async function saveLog() {
    const stored = await WAAS.getStoredLog();
    const entries = stored && stored.length ? stored : WAAS.entries;
    const content = JSON.stringify({ exportado: new Date().toISOString(), version: WAAS.VERSION, ua: navigator.userAgent, entradas: entries }, null, 1);
    const blob = new Blob([content], { type: "application/json" });
    const name = "registro-stickers-con-sonido-" + new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + ".json";
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "Registro JSON", accept: { "application/json": [".json"] } }] });
        const w = await handle.createWritable();
        await w.write(blob);
        await w.close();
        log("info", "registro:guardado", { nombre: handle.name, entradas: entries.length });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
        log("warn", "registro:selector-fallo", e);
      }
    }
    download(blob, name);
    log("info", "registro:descargado", { nombre: name, entradas: entries.length });
  }
  WAAS.saveLog = saveLog;

  const fmtT = (t) => (t >= 60 ? Math.floor(t / 60) + ":" + (t % 60).toFixed(2).padStart(5, "0") : t.toFixed(2) + " s");
  const fmtB = (b) => (b >= 1e6 ? (b / 1e6).toFixed(2) + " MB" : Math.round(b / 1000) + " KB");
  const isDark = () => {
    try {
      return document.body.classList.contains("dark") || document.documentElement.classList.contains("dark") ||
        matchMedia("(prefers-color-scheme: dark)").matches;
    } catch (e) { return false; }
  };
  const store = {
    get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } },
  };
  const baseName = (f) => (f && f.name.replace(/\.[^.]+$/, "")) || "sticker";

  function mount() {
    if (document.getElementById("waas-root")) return;
    const host = h("div", { id: "waas-root" });
    document.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    attachStyles(root);

    // Estado compartido: solo puede haber una operación a la vez en todo el panel.
    const G = { busy: false, forms: [], refreshTabs: () => { } };
    const setBusy = (b) => { G.busy = b; G.forms.forEach((f) => f.refresh()); G.refreshTabs(); };
    const run = async (name, fn) => {
      if (G.abort) throw new Error("Ya hay una operación en curso");
      const ac = new AbortController();
      G.abort = ac;
      setBusy(true);
      try { return await WAAS.run(name, () => fn(ac.signal)); } finally { G.abort = null; setBusy(false); }
    };

    // ============================================================ línea de tiempo con asas
    // kind "video": muestra el video y salta al cuadro donde quedan las asas.
    // kind "audio": muestra la forma de onda; el reproductor queda oculto.
    function makeTrimmer(kind, hint) {
      const isVideo = kind === "video";
      const media = isVideo ? h("video", { playsInline: true, preload: "auto" }) : h("audio", { preload: "auto" });
      const wave = isVideo ? null : h("canvas");
      const selBar = h("div", { class: "sel" });
      const hS = h("div", { class: "handle", title: "Inicio del tramo (arrastra)" });
      const hE = h("div", { class: "handle", title: "Fin del tramo (arrastra)" });
      const ph = h("div", { class: "ph" });
      const track = h("div", { class: "track" + (isVideo ? "" : " audio"), title: "Haz clic o arrastra para moverte" }, wave, selBar, ph, hS, hE);
      const tLeft = h("span"), tRight = h("span");
      const playSegBtn = h("button", { class: "sec", textContent: "▶ Tramo" });
      const playCurBtn = h("button", { class: "sec", textContent: "▶ Cursor" });
      const playEndBtn = h("button", { class: "sec", textContent: "▶ Final" });
      const curLbl = h("span", { class: "muted grow", style: "text-align:right" });
      const startNum = h("input", { type: "number", min: 0, step: 0.01 });
      const endNum = h("input", { type: "number", min: 0, step: 0.01 });
      const startCur = h("button", { class: "sec", textContent: "⤓ cursor", title: "Usar la posición del cursor como inicio" });
      const endCur = h("button", { class: "sec", textContent: "⤓ cursor", title: "Usar la posición del cursor como fin" });
      const lenLbl = h("span", { class: "muted" });
      const t = { start: 0, end: 0, playhead: 0, stopAt: null, dur: 0, offset: 0, url: null, peaks: null, peakMax: 1, muted: false };
      const listeners = new Set();
      const emit = () => listeners.forEach((fn) => fn());
      const mkStep = (txt, title, fn) => h("button", { class: "sec icon", textContent: txt, title, onclick: fn });
      const el = h("div", null,
        isVideo ? media : null, track, h("div", { class: "times" }, tLeft, tRight),
        h("div", { class: "trim" },
          h("label", null, "Inicio", startNum),
          h("label", null, "Fin", endNum),
          h("span", { class: "muted trim-length" }, lenLbl)),
        h("div", { class: "row" }, h("button", { class: "sec", textContent: "▶ Previsualizar recorte", onclick: () => toggleRange(t.start, t.end) })),
        null);

      const layout = () => {
        const d = t.dur || 1;
        const pct = (x) => Math.max(0, Math.min(100, (x / d) * 100)) + "%";
        selBar.style.left = pct(t.start);
        selBar.style.width = Math.max(0, ((t.end - t.start) / d) * 100) + "%";
        hS.style.left = pct(t.start);
        hE.style.left = pct(t.end);
        ph.style.left = pct(t.playhead);
        tLeft.textContent = "0 s";
        tRight.textContent = fmtT(t.dur);
        curLbl.textContent = "cursor " + fmtT(t.playhead);
        if (root.activeElement !== startNum) startNum.value = t.start.toFixed(2);
        if (root.activeElement !== endNum) endNum.value = t.end.toFixed(2);
        lenLbl.textContent = "duración " + fmtT(t.end - t.start);
      };

      const drawWave = () => {
        if (!wave) return;
        const w = track.clientWidth, hh = track.clientHeight;
        if (!w) return;
        const dpr = window.devicePixelRatio || 1;
        wave.width = Math.round(w * dpr); wave.height = Math.round(hh * dpr);
        const ctx = wave.getContext("2d");
        ctx.clearRect(0, 0, wave.width, wave.height);
        if (!t.peaks) return;
        ctx.fillStyle = getComputedStyle(track).getPropertyValue("--muted").trim() || "#667781";
        const n = t.peaks.length, cols = wave.width, mid = wave.height / 2, norm = 1 / (t.peakMax || 1);
        for (let x = 0; x < cols; x++) {
          const a = Math.floor((x / cols) * n), b = Math.max(a + 1, Math.floor(((x + 1) / cols) * n));
          let p = 0;
          for (let i = a; i < b && i < n; i++) if (t.peaks[i] > p) p = t.peaks[i];
          const hgt = Math.max(1, p * norm * (wave.height - 4));
          ctx.fillRect(x, mid - hgt / 2, 1, hgt);
        }
      };
      if (wave && typeof ResizeObserver !== "undefined") new ResizeObserver(drawWave).observe(track);

      // Saltos encadenados: el siguiente se pide cuando terminó el anterior (arrastre fluido).
      let seeking = false, pendingSeek = null;
      const seekTo = (x) => { pendingSeek = x; if (!seeking) doSeek(); };
      const doSeek = () => {
        if (pendingSeek == null) return;
        const x = pendingSeek; pendingSeek = null; seeking = true;
        t.playhead = x;
        media.currentTime = t.offset + x;
        layout();
      };
      media.addEventListener("seeked", () => { seeking = false; if (pendingSeek != null) doSeek(); });

      const changed = () => { layout(); emit(); };
      const setStart = (x, seek = true) => {
        if (!t.dur) return;
        t.start = Math.max(0, Math.min(x, t.end - MIN_LEN));
        changed();
        if (seek) { stop(); seekTo(t.start); }
      };
      const setEnd = (x, seek = true) => {
        if (!t.dur) return;
        t.end = Math.min(t.dur, Math.max(x, t.start + MIN_LEN));
        changed();
        if (seek) { stop(); seekTo(Math.max(t.start, t.end - FRAME)); }
      };

      const tAt = (ev) => {
        const r = track.getBoundingClientRect();
        return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * t.dur;
      };
      let drag = null;
      track.addEventListener("pointerdown", (ev) => {
        if (!t.dur || G.busy) return;
        drag = ev.target === hS ? "s" : ev.target === hE ? "e" : "p";
        track.setPointerCapture(ev.pointerId);
        stop();
        applyDrag(ev);
      });
      track.addEventListener("pointermove", (ev) => { if (drag) applyDrag(ev); });
      const endDrag = () => { drag = null; };
      track.addEventListener("pointerup", endDrag);
      track.addEventListener("pointercancel", endDrag);
      const applyDrag = (ev) => {
        const x = tAt(ev);
        if (drag === "s") setStart(x);
        else if (drag === "e") setEnd(x);
        else seekTo(x);
      };
      startNum.addEventListener("change", () => setStart(+startNum.value || 0));
      endNum.addEventListener("change", () => setEnd(+endNum.value || 0));
      startCur.addEventListener("click", () => setStart(t.playhead));
      endCur.addEventListener("click", () => setEnd(t.playhead));

      let raf = 0;
      const tick = () => {
        t.playhead = Math.max(0, media.currentTime - t.offset);
        layout();
        if (t.stopAt != null && media.currentTime >= t.offset + t.stopAt) { stop(); return; }
        if (!media.paused) raf = requestAnimationFrame(tick);
      };
      function stop() {
        cancelAnimationFrame(raf);
        if (!media.paused) media.pause();
        t.stopAt = null;
      }
      const play = (from, to, muted = t.muted) => {
        stop();
        t.stopAt = to;
        media.muted = muted;
        seeking = false; pendingSeek = null;
        media.currentTime = t.offset + from;
        return media.play().then(() => { raf = requestAnimationFrame(tick); }).catch((e) => log("warn", "ui:reproducir", e));
      };
      const toggleRange = (from, to) => { if (!media.paused) stop(); else play(from, to); };
      playSegBtn.addEventListener("click", () => toggleRange(t.start, t.end));
      playCurBtn.addEventListener("click", () => toggleRange(t.playhead >= t.start && t.playhead < t.end - 0.1 ? t.playhead : t.start, t.end));
      playEndBtn.addEventListener("click", () => toggleRange(Math.max(t.start, t.end - 2), t.end));

      const load = (file, { duration, offset = 0, peaks = null, peakMax = 1 }) => {
        stop();
        if (t.url) URL.revokeObjectURL(t.url);
        t.url = URL.createObjectURL(file);
        Object.assign(t, { dur: duration, offset, start: 0, end: Math.min(duration, DEFAULT_LEN), playhead: 0, peaks, peakMax });
        media.onloadeddata = () => { media.onloadeddata = null; seekTo(0); };
        media.src = t.url;
        changed();
        requestAnimationFrame(drawWave);
      };
      const clear = () => {
        stop();
        if (t.url) URL.revokeObjectURL(t.url);
        t.url = null;
        media.onloadeddata = null;
        media.removeAttribute("src");
        media.load();
        Object.assign(t, { dur: 0, start: 0, end: 0, playhead: 0, peaks: null });
        changed();
        drawWave();
      };

      layout();
      return {
        el, media, load, clear, stop, play, layout, drawWave,
        onChange: (fn) => listeners.add(fn),
        setMuted: (m) => { t.muted = m; media.muted = m; },
        get loaded() { return t.dur > 0; },
        get start() { return t.start; },
        get end() { return t.end; },
        get len() { return t.end - t.start; },
        get key() { return t.start.toFixed(3) + "-" + t.end.toFixed(3); },
      };
    }

    // ============================================================ secciones comunes
    const section = (n, title, ...body) => h("section", { class: "off" }, h("h3", null, h("span", { class: "n" }, String(n)), title), ...body);

    // Selector de archivo: botón + texto de estado.
    function makePicker(label, accept, hint) {
      const input = h("input", { type: "file", accept, style: "display:none" });
      const btn = h("button", { class: "act", textContent: label });
      const info = h("span", { class: "muted file-info" }, "");
      btn.addEventListener("click", () => input.click());
      return {
        el: h("div", { class: "row" }, btn, info, input), btn, info,
        onPick: (fn) => input.addEventListener("change", () => {
          const f = input.files && input.files[0];
          input.value = "";
          if (f) fn(f);
        }),
      };
    }

    // Sección de audio aparte (pestañas 2 y 3): archivo + tramo con forma de onda.
    function makeAudioSource(onChange) {
      const picker = makePicker("Elegir audio…", "audio/*,video/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac,.mp4,.mov,.webm",
        "MP3, M4A, OGG, WAV… o un video del que tomar el sonido.");
      const trimmer = makeTrimmer("audio", "Elige de dónde a dónde suena. Arrastra las asas o escribe los segundos.");
      const wrap = h("div", { style: "display:none" }, trimmer.el);
      const s = { file: null };
      picker.onPick(async (f) => {
        picker.info.textContent = "Leyendo " + f.name + "…";
        await run("audio", async () => {
          try {
            const a = await WAAS.probeAudio(f);
            s.file = f;
            trimmer.load(f, { duration: a.duration, peaks: a.peaks, peakMax: a.peakMax });
            wrap.style.display = "";
            picker.info.textContent = `${f.name} · ${fmtT(a.duration)}${a.peakMax < 0.001 ? " · parece no tener sonido" : ""}`;
            log("info", "ui:audio-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, duracion: a.duration, canales: a.channels, pico: +a.peakMax.toFixed(4) });
          } catch (e) {
            log("error", "ui:audio-error", e);
            picker.info.textContent = "No se pudo leer: " + e.message;
            s.file = null;
            trimmer.clear();
            wrap.style.display = "none";
          }
        });
        onChange();
      });
      trimmer.onChange(onChange);
      return {
        els: [picker.el, wrap], trimmer, picker,
        get ready() { return !!s.file && trimmer.loaded; },
        get params() { return s.file ? { file: s.file, start: trimmer.start, dur: trimmer.len } : null; },
        get key() { return s.file ? s.file.name + s.file.size + "|" + trimmer.key : ""; },
      };
    }

    // Formato: encuadre + (opcional) tabla de resolución × fps.
    // getParams() devuelve { visual, audio, fit } o null si faltan datos.
    function makeFormat({ getParams, grid = true, sync = true, still = false, extras = [] }) {
      const f = { mode: "ajustar", an: null, anKey: null, sel: null };
      const manual = h("input", { type: "checkbox" });
      manual.addEventListener("change", () => { reset(); api.onUpdate(); });
      const segAjustar = h("button", { textContent: "Ajustar", class: "on" });
      const segRecortar = h("button", { textContent: "Recortar" });
      const calcBtn = h("button", { class: "act", textContent: "Calcular opciones" });
      const calcInfo = h("span", { class: "muted" });
      const staleLbl = h("div", { class: "stale", style: "display:none" }, "Algo cambió: vuelve a calcular las opciones.");
      // Barra propia del cálculo (la de "Crear y enviar" es solo para crear).
      const calcBarIn = h("div");
      const calcBar = h("div", { class: "bar", style: "display:none" }, calcBarIn);
      const gridHost = h("div");
      const selLbl = h("div", { class: "row", style: "font-weight:600" });
      const legend = h("div", { class: "legend" },
        h("span", null, h("i", { style: "background:var(--ok-bg);border:1px solid var(--ok)" }), "cabe"),
        h("span", null, h("i", { style: "background:var(--warn-bg);border:1px solid var(--warn)" }), "cabe bajando la calidad"),
        h("span", null, h("i", { style: "border:1px solid var(--line)" }), "✕ no cabe en el límite (1 MB; 500 KB en modo paquete)"),
        h("span", null, "★ recomendada · valores en KB"));
      const syncNum = h("input", { type: "number", min: 0, max: 1000, step: 10, value: store.get("waas-compensacion-ms", 0) });
      syncNum.addEventListener("change", () => { store.set("waas-compensacion-ms", +syncNum.value || 0); api.onUpdate(); });
      const stillChk = h("input", { type: "checkbox", onchange: () => api.onUpdate() });
      // Modo paquete: sticker de 512×512, máx. 500 KB y 10 s (límites de los paquetes de WhatsApp).
      // Si el sonido se pierde al guardar el sticker en un paquete, prueba con esto activado.
      const PACK_KEY = "waas-modo-paquete";
      const packOn = () => manual.checked && !!store.get(PACK_KEY, false);
      const packChk = h("input", { type: "checkbox", onchange: () => { store.set(PACK_KEY, packChk.checked); api.onUpdate(); } });
      packChk.checked = packOn();
      const packRow = grid ? h("label", { class: "chk" }, packChk, h("span", null, "Formato reducido para paquetes",
        h("div", { class: "muted" }, "512×512 px, máx. 500 KB y 10 s. Puede reducir los fps. No garantiza conservar el sonido al compartir paquetes nativos de WhatsApp."))) : null;
      const advRows = [];
      if (sync) advRows.push(h("div", { class: "row" }, h("span", null, "Compensar desfase (ms)"), syncNum,
        h("span", { class: "muted" }, "Normalmente 0. Si en algún celular el audio va atrasado, la imagen esperará este tiempo.")));
      if (still) advRows.push(h("label", { class: "chk" }, stillChk, h("span", null, "Enviar como imagen fija (experimental)",
        h("div", { class: "muted" }, "Por defecto la imagen se envía como un sticker animado de un solo cuadro que dura lo que el audio, igual que los stickers con sonido conocidos. Marca esto para probar si WhatsApp también acepta el sonido en un sticker fijo."))));
      const advanced = advRows.length ? h("details", null, h("summary", null, "Avanzado"), ...advRows) : null;

      // Clave del análisis: solo lo que cambia los cuadros del sticker. El audio se sube aparte (no
      // suma al peso del sticker), así que solo cuenta su duración cuando la animación se ajusta a él.
      const fileId = (x) => (x ? x.name + "|" + x.size + "|" + x.lastModified : "");
      const key = () => {
        const p = getParams();
        if (!p) return null;
        const v = p.visual;
        const followsAudio = v.kind === "image" || p.fit !== "independiente";
        return JSON.stringify([v.kind, fileId(v.file), v.start, v.dur, followsAudio ? p.fit : "", followsAudio ? +p.audio.dur.toFixed(3) : "", f.mode, grid && packOn()]);
      };
      // Clave del resultado: todo lo que cambia el sticker o su audio (el paquete y el autor se aplican al enviar).
      const fullKey = () => {
        const p = getParams();
        if (!p) return null;
        return JSON.stringify([key(), fileId(p.audio.file), +p.audio.start.toFixed(3), +p.audio.dur.toFixed(3), p.fit, manual.checked ? f.sel : null, api.options()]);
      };
      const fresh = () => !!f.an && f.anKey === key();
      const CALC_HINT = "";
      const reset = () => { if (f.an) WAAS.release(f.an); f.an = null; f.sel = null; gridHost.textContent = ""; selLbl.textContent = ""; calcInfo.textContent = CALC_HINT; };
      calcInfo.textContent = CALC_HINT;

      const renderGrid = () => {
        gridHost.textContent = "";
        const an = f.an;
        if (!an) return;
        const L = WAAS.limits;
        const thead = h("tr", null, h("th", { class: "side" }, "px \\ fps"), L.FPS_LIST.map((x) => h("th", null, String(x))));
        const rows = L.SIDES.map((side) => h("tr", null, h("th", { class: "side" }, String(side)), L.FPS_LIST.map((fps) => {
          const c = an.cells.find((x) => x.side === side && x.fps === fps);
          const isAuto = an.auto && an.auto.side === side && an.auto.fps === fps;
          const isSel = f.sel && f.sel.side === side && f.sel.fps === fps;
          const can = !!c && (c.estado === "ok" || c.estado === "baja");
          const label = !c || c.estado === "fuera" ? "·" : c.estado === "no" ? "✕" : (isAuto ? "★" : "") + Math.round(c.est / 1000);
          const title = !c || c.estado === "fuera" ? "No disponible para este tramo"
            : c.estado === "no" ? `≈ ${fmtB(c.estMin)} aun con la calidad mínima: supera ${fmtB(an.maxBytes || 1e6)}`
              : c.estado === "baja" ? `≈ ${fmtB(c.est)} con la calidad normal: se bajará la calidad para que quepa`
                : `≈ ${fmtB(c.est)}`;
          return h("td", null, h("button", {
            class: (c ? c.estado : "fuera") + (isSel ? " sel" : ""), textContent: label, title, disabled: !can,
            onclick: () => { f.sel = { side, fps }; renderGrid(); api.onUpdate(); },
          }));
        })));
        gridHost.append(h("table", { class: "grid" }, thead, rows));
        const c = f.sel && an.cells.find((x) => x.side === f.sel.side && x.fps === f.sel.fps);
        selLbl.textContent = c ? `Elegido: ${c.side} px · ${c.fps} fps · ≈ ${fmtB(c.est)}${c.estado === "baja" ? " (con menos calidad)" : ""}` : `Ninguna combinación cabe en ${fmtB(an.maxBytes || 1e6)}: acorta el tramo.`;
      };

      segAjustar.addEventListener("click", () => { f.mode = "ajustar"; api.onUpdate(); });
      segRecortar.addEventListener("click", () => { f.mode = "recortar"; api.onUpdate(); });
      calcBtn.addEventListener("click", async () => {
        const p = getParams();
        if (!p) return;
        reset();
        const k = key();
        api.onUpdate();
        try {
          const an = await run("analizar", (signal) => WAAS.analyze({
            ...p, mode: f.mode, pack: grid && packOn(), signal,
            onProgress: (txt, frac) => { calcInfo.textContent = txt; api.setProgress(frac); },
          }));
          f.an = an; f.anKey = k;
          f.sel = an.auto ? { side: an.auto.side, fps: an.auto.fps } : null;
          calcInfo.textContent = `Listo en ${(an.ms / 1000).toFixed(1)} s. Elige una casilla (★ = recomendada).`;
          renderGrid();
        } catch (e) {
          calcInfo.textContent = e.name === "AbortError" ? "Cancelado" : "Error: " + e.message;
        }
        api.setProgress(0);
        api.onUpdate();
      });

      const body = [...extras, h("div", { class: "row" }, h("span", null, "Encuadre"), h("span", { class: "seg" }, segAjustar, segRecortar))];
      body.push(h("div", { class: "auto-note" }, "✦ Optimización automática · hasta 1 MB"));
      const manualArea = h("div", { style: "display:none" }, packRow, h("div", { class: "row" }, calcBtn, calcInfo), calcBar, staleLbl, gridHost, selLbl, legend);
      if (grid) body.push(h("details", { class: "manual-options" }, h("summary", null, "Control manual"), h("label", { class: "chk" }, manual, "Elegir resolución y FPS"), manualArea));
      if (advanced) body.push(advanced);

      const api = {
        body,
        onUpdate: () => { },
        setProgress: (frac) => { calcBar.style.display = frac > 0 ? "" : "none"; calcBarIn.style.width = Math.round(frac * 100) + "%"; },
        refresh() {
          const has = !!getParams();
          manual.disabled = G.busy;
          manualArea.style.display = manual.checked ? "" : "none";
          if (packRow) { packChk.checked = packOn(); packChk.disabled = G.busy; }
          const stale = !!f.an && !fresh();
          staleLbl.style.display = stale ? "" : "none";
          gridHost.style.opacity = stale ? ".35" : "";
          gridHost.style.pointerEvents = stale ? "none" : "";
          calcBtn.disabled = G.busy || !has;
          segAjustar.disabled = segRecortar.disabled = G.busy;
          segAjustar.classList.toggle("on", f.mode === "ajustar");
          segRecortar.classList.toggle("on", f.mode === "recortar");
        },
        // ¿Se puede crear ya? Con tabla hace falta haber calculado y elegido una casilla.
        get ready() { return grid && manual.checked ? fresh() && !!f.sel : !!getParams(); },
        reset,
        fullKey,
        options: () => ({ syncMs: sync ? +syncNum.value || 0 : 0, still: still && stillChk.checked }),
        // Devuelve el análisis y la combinación para crear. Sin tabla se analiza en el momento.
        async prepare(signal, onProgress) {
          const p = getParams();
          if (grid && manual.checked) return { an: f.an, side: f.sel.side, fps: f.sel.fps, audio: p.audio, temp: false, automatic: false };
          const an = await WAAS.analyze({ ...p, mode: f.mode, pack: grid && packOn(), fastAuto: true, signal, onProgress });
          if (!an.auto) { WAAS.release(an); throw new Error("Acorta el tramo para que el sticker quepa en 1 MB."); }
          return { an, side: an.auto.side, fps: an.auto.fps, audio: p.audio, temp: true, automatic: true };
        },
      };
      return api;
    }

    // Crear y enviar: datos del paquete, creación, vista previa y envío.
    function openPackDialog(defaultName) {
      return new Promise((resolve, reject) => {
        let selectedId = null;
        let packs = [];
        let busy = false;

        const title = h("h2", null, "Guardar en paquete");

        const closeBtn = h("button", {
          class: "close",
          title: "Cerrar",
          textContent: "×"
        });

        const list = h("div", {
          class: "pack-list"
        });

        const stickerName = h("input", {
          type: "text",
          maxLength: 128,
          placeholder: "Nombre del sticker",
          value: defaultName || "Sticker"
        });

        const newPackBtn = h("button", {
          class: "pack-new",
          textContent: "+ Crear nuevo paquete"
        });

        const packName = h("input", {
          type: "text",
          maxLength: 128,
          placeholder: "Nombre del paquete"
        });

        const packDescription = h("input", {
          type: "text",
          maxLength: 256,
          placeholder: "Descripción (opcional)"
        });

        const createPackBtn = h("button", {
          class: "act",
          textContent: "Crear paquete"
        });

        const newForm = h("div", {
          class: "pack-new-form",
          style: "display:none"
        },
          packName,
          packDescription,
          createPackBtn
        );

        const cancelBtn = h("button", {
          class: "sec",
          textContent: "Cancelar"
        });

        const saveBtn = h("button", {
          class: "act",
          textContent: "Guardar sticker",
          disabled: true
        });

        const message = h("div", {
          class: "status"
        });

        const dialog = h("dialog", {
          class: "pack-dialog"
        },
          h("header", null, title, closeBtn),

          h("div", {
            class: "muted"
          }, "Selecciona dónde quieres guardar tu sticker con sonido."),

          list,
          newPackBtn,
          newForm,

          h("div", {
            class: "pack-divider"
          }),

          h("label", null, "Nombre del sticker"),
          stickerName,
          message,

          h("div", {
            class: "pack-actions"
          }, cancelBtn, saveBtn)
        );

        dialog.setAttribute(
          "aria-label",
          "Guardar en paquete"
        );

        let selection = null;

        function refreshButtons() {
          saveBtn.disabled =
            busy ||
            !selectedId ||
            !stickerName.value.trim();

          createPackBtn.disabled = busy;
          newPackBtn.disabled = busy;
          cancelBtn.disabled = busy;
          closeBtn.disabled = busy;
        }

        function renderPacks() {
          list.textContent = "";

          if (!packs.length) {
            list.append(h("div", {
              class: "muted"
            }, "Todavía no tienes paquetes. Crea uno nuevo."));
          }

          for (const pack of packs) {
            const selected = pack.id === selectedId;

            const option = h("button", {
              class: "pack-option" +
                (selected ? " selected" : ""),
              type: "button",
              disabled: busy,

              onclick: () => {
                selectedId = pack.id;
                renderPacks();
              }
            },
              h("div", {
                class: "pack-folder"
              }, "📁"),

              h("div", {
                class: "grow"
              },
                h("div", {
                  class: "pack-option-title"
                }, pack.name),

                h("div", {
                  class: "muted"
                }, pack.description || "Paquete de stickers"),

                h("div", {
                  class: "muted"
                }, `${pack.stickerCount || 0} stickers`)
              ),

              h("span", {
                class: "pack-check"
              }, selected ? "●" : "○")
            );

            option.setAttribute(
              "aria-pressed",
              String(selected)
            );

            list.append(option);
          }

          refreshButtons();
        }

        async function loadPacks() {
          packs = await WAAS.packs.getPacks();

          if (!packs.some(p => p.id === selectedId)) {
            selectedId = packs[0]?.id || null;
          }

          renderPacks();
        }

        newPackBtn.addEventListener("click", () => {
          const visible = newForm.style.display !== "none";

          newForm.style.display = visible ? "none" : "";

          if (!visible) packName.focus();
        });

        createPackBtn.addEventListener("click", async () => {
          if (busy) return;

          const name = packName.value.trim();

          if (!name) {
            message.textContent = "Escribe un nombre para el paquete.";
            return;
          }

          busy = true;
          message.textContent = "Creando paquete…";
          renderPacks();

          try {
            const pack = await WAAS.packs.createPack(
              name,
              packDescription.value.trim()
            );

            selectedId = pack.id;

            await loadPacks();

            packName.value = "";
            packDescription.value = "";
            newForm.style.display = "none";

            message.textContent = "Paquete creado correctamente.";

          } catch (error) {
            message.textContent = "Error: " + error.message;
          } finally {
            busy = false;
            renderPacks();
          }
        });

        stickerName.addEventListener(
          "input",
          refreshButtons
        );

        saveBtn.addEventListener("click", () => {
          if (busy || !selectedId) return;

          const pack = packs.find(
            p => p.id === selectedId
          );

          if (!pack || !stickerName.value.trim()) return;

          selection = {
            pack,
            name: stickerName.value.trim()
          };

          dialog.close();
        });

        cancelBtn.addEventListener("click", () => {
          if (!busy) dialog.close();
        });

        closeBtn.addEventListener("click", () => {
          if (!busy) dialog.close();
        });

        dialog.addEventListener("cancel", (event) => {
          if (busy) event.preventDefault();
        });

        dialog.addEventListener("close", () => {
          dialog.remove();
          resolve(selection);
        }, { once: true });

        panel.append(dialog);

        busy = true;
        refreshButtons();

        try {
          dialog.showModal();
        } catch (error) {
          dialog.remove();
          reject(error);
          return;
        }

        loadPacks()
          .catch(error => {
            message.textContent = "Error: " + error.message;
          })
          .finally(() => {
            busy = false;
            renderPacks();
          });
      });
    }
    function makeCreate({ fmt, getBase }) {
      const META_KEY = "waas-metadatos";
      const packInput = h("input", { type: "text", maxLength: 128, placeholder: "Ej.: Mis memes" });
      const authorInput = h("input", { type: "text", maxLength: 128, placeholder: "Ej.: tu nombre o apodo" });
      const loadMeta = () => { const m = store.get(META_KEY, {}) || {}; packInput.value = m.paquete || ""; authorInput.value = m.autor || ""; };
      const saveMeta = () => store.set(META_KEY, { paquete: packInput.value, autor: authorInput.value });
      loadMeta();
      packInput.addEventListener("change", saveMeta);
      authorInput.addEventListener("change", saveMeta);
      const createBtn = h("button", { class: "act", textContent: "Crear sticker" });
      const cancelBtn = h("button", { class: "sec", textContent: "Cancelar", style: "display:none" });
      const barIn = h("div");
      const status = h("div", { class: "status" });
      const resImg = h("img", { class: "thumb", alt: "vista previa del sticker" });
      const resAudio = h("audio", { preload: "metadata" });
      const resInfo = h("div", { class: "muted", style: "max-width:380px" });
      const playerIcon = (button, kind) => {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        const path = document.createElementNS(ns, "path");
        const paths = { play:"M8 5v14l11-7z", pause:"M7 5h4v14H7z M14 5h4v14h-4z", volume:"M3 9v6h4l5 4V5L7 9z M15 8a6 6 0 0 1 0 8 M18 5a10 10 0 0 1 0 14", muted:"M3 9v6h4l5 4V5L7 9z M16 9l6 6 M22 9l-6 6" };
        path.setAttribute("d", paths[kind]);
        path.setAttribute("fill", kind === "play" || kind === "pause" ? "currentColor" : "none");
        if (kind === "volume" || kind === "muted") { path.setAttribute("stroke", "currentColor"); path.setAttribute("stroke-width", "1.7"); path.setAttribute("stroke-linecap", "round"); path.setAttribute("stroke-linejoin", "round"); }
        svg.append(path); button.replaceChildren(svg);
      };
      const togetherBtn = h("button", { type:"button", "aria-label": "Reproducir sticker" });
      const seekAudio = h("input", { type: "range", min: 0, max: 1000, value: 0, "aria-label": "Posición del audio" });
      const elapsed = h("span", null, "0:00"), total = h("span", null, "0:00");
      const mute = h("button", { type:"button", class: "sound-mute", "aria-label": "Silenciar audio" });
      const bars = Array.from({length:40}, () => h("span", {style:"height:4px"}));
      const wave = h("div", {class:"sound-wave"}, h("div", {class:"sound-bars", "aria-hidden":"true"}, bars), seekAudio);
      let waveVersion = 0;
      const loadWave = async blob => {
        const version = ++waveVersion;
        bars.forEach(bar => { bar.style.height = "4px"; });
        try {
          const data = await WAAS.probeAudio(blob);
          if (version !== waveVersion || !data.peaks?.length) return;
          const peaks = data.peaks, norm = data.peakMax || 1;
          bars.forEach((bar,i) => {
            const start = Math.floor(i*peaks.length/bars.length);
            const end = Math.max(start+1,Math.floor((i+1)*peaks.length/bars.length));
            let peak = 0;
            for(let j=start;j<end && j<peaks.length;j++) peak=Math.max(peak,peaks[j]);
            bar.style.height = Math.max(4,Math.min(28,28*peak/norm)) + "px";
          });
        } catch (e) { log("warn", "ui:onda-preview", e); }
      };
      const clock = v => Number.isFinite(v) ? Math.floor(v/60) + ":" + String(Math.floor(v%60)).padStart(2,"0") : "0:00";
      let lastIcon = "";
      const syncPlayer = () => {
        elapsed.textContent = clock(resAudio.currentTime); total.textContent = clock(resAudio.duration);
        const progress = Number.isFinite(resAudio.duration) && resAudio.duration > 0 ? Math.min(1,resAudio.currentTime/resAudio.duration) : 0;
        seekAudio.value = Math.round(1000*progress);
        bars.forEach((bar,i) => bar.classList.toggle("played", (i+.5)/bars.length <= progress));
        const icon = resAudio.paused ? "play" : "pause";
        if (lastIcon !== icon) { playerIcon(togetherBtn,icon); lastIcon=icon; }
        togetherBtn.setAttribute("aria-label", resAudio.paused ? "Reproducir sticker" : "Pausar audio");
      };
      for (const event of ["timeupdate","loadedmetadata","play","pause","ended","emptied","seeked"]) resAudio.addEventListener(event,syncPlayer);
      seekAudio.addEventListener("input", () => { if (Number.isFinite(resAudio.duration) && resAudio.duration > 0) { resAudio.currentTime = Number(seekAudio.value)/1000*resAudio.duration; syncPlayer(); } });
      mute.addEventListener("click", () => { resAudio.muted = !resAudio.muted; playerIcon(mute,resAudio.muted ? "muted" : "volume"); mute.setAttribute("aria-label",resAudio.muted ? "Activar audio" : "Silenciar audio"); });
      playerIcon(mute,"volume"); syncPlayer();
      const player = h("div", { class: "sound-player" }, togetherBtn, h("div", { class: "sound-track" }, wave, h("div", { class: "times" }, elapsed,total)),mute);
      const destSel = h("select", null,
        h("option", { value: "abierto-solo", textContent: "Enviar al chat abierto" }),
        h("option", { value: "abierto", textContent: "Enviar al chat abierto y abrir Reenviar" }),
        h("option", { value: "propio", textContent: "Guardar en mi chat (Tú) y abrir Reenviar" }));
      const sendBtn = h("button", { class: "act", textContent: "Enviar" });
      const dlBtn = h("button", { class: "sec", textContent: "Descargar .webp y .ogg" });
      const savePackBtn = h("button", {
        class: "sec",
        textContent: "Guardar en paquete"
      });
      const staleNote = h("div", { class: "stale", style: "display:none;margin-top:8px" },
        "Hay cambios pendientes. Crea el sticker de nuevo.");
      const resultBox = h("div", { class: "result" }, resImg, h("div", null, resAudio, player, resInfo));
      const result = h("div", { style: "display:none" },
        staleNote,
        h("div", {
          class: "row",
          style: "margin-top:10px"
        }, destSel, sendBtn),
        h("div", {
          class: "row",
          style: "margin-top:8px"
        }, savePackBtn)
      );
      const placeholder = h("div", { class: "preview-empty" }, h("span", null, "✧"), "Tu sticker aparecerá aquí");
      const preview = h("div", { class: "preview-content" }, placeholder, resultBox);
      resultBox.style.display = "none";
      const c = { result: null, key: null, urls: [] };
      const setStatus = (txt, frac, isErr) => {
        status.textContent = txt || "";
        status.className = "status" + (isErr ? " err" : "");
        if (frac != null) barIn.style.width = Math.round(frac * 100) + "%";
      };
      const revoke = () => { c.urls.forEach((u) => URL.revokeObjectURL(u)); c.urls = []; };
      const clear = () => { c.result = null; c.key = null; result.style.display = "none"; resultBox.style.display = "none"; placeholder.style.display = ""; resAudio.pause(); resAudio.removeAttribute("src"); resAudio.load(); resImg.removeAttribute("src"); ++waveVersion; revoke(); setStatus("", 0); };

      createBtn.addEventListener("click", async () => {
        if (!fmt.ready) return;
        clear();
        try {
          const k = fmt.fullKey();
          const started = performance.now();
          const res = await run("crear", async (signal) => {
            const p = await fmt.prepare(signal, (t, f) => setStatus("Analizando archivo…", f * 0.3));
            try {
              return await WAAS.create(p.an, {
                side: p.side, fps: p.fps, audio: p.audio, automatic: p.automatic, ...fmt.options(),
                packName: packInput.value, publisher: authorInput.value,
                onProgress: (t, f) => setStatus(t === "Listo" ? "Listo" : "Creando sticker…", 0.3 + 0.7 * f), signal,
              });
            } finally {
              if (p.temp) WAAS.release(p.an);
            }
          });
          log("info", "crear:tiempo-completo", { ms: Math.round(performance.now() - started), conversionMs: res.info.msTotal, lado: res.info.lado, fps: res.info.fps, bytes: res.info.webpBytes });
          c.result = res;
          c.key = k;
          revoke();
          const u1 = URL.createObjectURL(res.webp), u2 = URL.createObjectURL(res.ogg);
          c.urls.push(u1, u2);
          resImg.src = u1; resAudio.src = u2;
          void loadWave(res.ogg);
          const i = res.info;
          const durTxt = Math.abs(i.duracion - i.duracionAudio) > 0.05 ? `imagen ${fmtT(i.duracion)} · audio ${fmtT(i.duracionAudio)}` : fmtT(i.duracion);
          resInfo.textContent = `${durTxt} · ${i.lado} px${i.fps ? " · " + i.fps + " fps" : ""} · ${fmtB(i.webpBytes)} · Audio ${fmtB(i.oggBytes)}`;
          result.style.display = ""; resultBox.style.display = ""; placeholder.style.display = "none";
          setStatus("Sticker listo", 1);
        } catch (e) {
          setStatus(e.name === "AbortError" ? "Cancelado" : "Error: " + e.message, 0, e.name !== "AbortError");
        }
        // run() desbloquea el panel antes de que el resultado quede guardado: se refresca otra vez aquí
        // (sin esto, el botón Enviar quedaba gris hasta cambiar de pestaña).
        api.onUpdate();
      });
      cancelBtn.addEventListener("click", () => { if (G.abort) G.abort.abort(); });

      // Reproduce la animación desde el principio junto con el audio, como al tocar el sticker.
      togetherBtn.addEventListener("click", () => {
        if (!c.result) return;
        if (!resAudio.paused) { resAudio.pause(); return; }
        if (resAudio.currentTime === 0 || resAudio.ended) {
          const u = resImg.src; resImg.src = ""; resImg.src = u; resAudio.currentTime = 0;
        }
        resAudio.play().catch((e) => log("warn", "ui:reproducir", e));
      });

      sendBtn.addEventListener("click", async () => {
        if (!c.result || G.busy) return;
        const dest = destSel.value;
        try {
          const published = await run("enviar", async (signal) => {
            // Aplica el paquete y el autor escritos ahora (pueden haber cambiado después de crear).
            const i = c.result.info;
            if (packInput.value.trim() !== (i.paquete || "") || authorInput.value.trim() !== (i.autor || "")) {
              c.result.webp = await WAAS.retagWebp(c.result.webp, { packName: packInput.value, publisher: authorInput.value, soundSha: i.soundSha256 });
              i.paquete = packInput.value.trim(); i.autor = authorInput.value.trim();
              log("info", "metadatos:actualizados", { paquete: i.paquete, autor: i.autor, webpBytes: c.result.webp.size });
            }
            saveMeta();
            return await WAAS.wa.publish(c.result, {
              signal,
              destino: dest === "propio" ? "propio" : "abierto",
              abrirReenviar: dest !== "abierto-solo",
              onProgress: (t) => setStatus(t),
            });
          });
          setStatus(published.forwardOpened ? "Enviado. Elige los chats para reenviar." : dest === "abierto-solo" ? "Enviado." : "Enviado al chat inicial. Puedes reenviarlo manualmente.", 1);
          api.onSent();
        } catch (e) {
          setStatus("Error al enviar: " + e.message, 0, true);
        }
      });
      let savingPack = false;

      savePackBtn.addEventListener("click", async () => {
        if (!c.result || G.busy || savingPack) return;

        const currentResult = c.result;

        savingPack = true;
        savePackBtn.disabled = true;

        try {
          const selected = await openPackDialog(getBase());

          if (!selected) return;

          const { pack, name } = selected;

          setStatus("Guardando sticker en paquete…");

          await WAAS.packs.addSticker(
            pack.id,
            currentResult,
            name
          );

          setStatus(
            `Sticker guardado en ${pack.name}`,
            1
          );

          log("info", "packs:sticker-guardado", {
            paquete: pack.name,
            webpBytes: currentResult.webp.size,
            oggBytes: currentResult.ogg.size
          });

        } catch (error) {
          setStatus(
            "Error al guardar: " + error.message,
            0,
            true
          );
        } finally {
          savingPack = false;
          api.refresh();
        }
      });
      dlBtn.addEventListener("click", () => {
        if (!c.result) return;
        const base = getBase();
        download(c.result.webp, base + ".webp");
        download(c.result.ogg, base + ".ogg");
        log("info", "ui:descarga-archivos", { base });
      });

      const api = {
        preview,
        body: [
          h("details", null, h("summary", null, "Datos del sticker"),
            h("div", { class: "meta" }, h("span", null, "Paquete"), packInput, h("span", null, "Autor"), authorInput)),
          h("div", { class: "row" }, createBtn, cancelBtn), h("div", { class: "bar" }, barIn), status, result,
        ],
        onSent: () => { },
        onUpdate: () => { },
        setStatus, clear, loadMeta, stop: () => resAudio.pause(),
        get hasResult() { return !!c.result; },
        refresh() {
          const stale = !!c.result && c.key !== fmt.fullKey();
          const done = !!c.result && !stale;
          createBtn.textContent = done ? "✓ Sticker creado" : c.result ? "Crear sticker con los cambios" : "Crear sticker";
          createBtn.disabled = G.busy || !fmt.ready || done;
          staleNote.style.display = stale ? "" : "none";
          resultBox.style.opacity = stale ? ".45" : "";
          sendBtn.disabled = G.busy || !c.result || stale;
          dlBtn.disabled = G.busy || !c.result || stale;
          savePackBtn.disabled =
            G.busy || !c.result || savingPack || stale;
          cancelBtn.style.display = G.busy && api.isActive() ? "" : "none";
        },
        isActive: () => true,
      };
      return api;
    }

    // Arma un formulario completo a partir de sus secciones de origen.
    function makeForm({ id, title, desc, sources, fmt, getBase, onShow, stop }) {
      const create = makeCreate({ fmt, getBase });
      let n = 0;
      const secs = sources.map((s) => section(++n, s.title, ...s.body));
      const secFmt = section(++n, "Formato", ...fmt.body);
      const secCreate = section(++n, "Crear y enviar", ...create.body);
      const previewSec = h("section", { class: "preview-card" }, h("h3", null, "Vista previa"), create.preview, h("div", { class: "preview-chips" }, h("span", null, "512 px máx."), h("span", null, "Audio incluido"), h("span", null, "1 MB máx.")));
      const brand = h("div", { class: "brand-panel" }, h("div", { class: "brand-art" }, h("img", { src: "data:image/webp;base64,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", alt: "Estrella Ferxxo", decoding: "async" }), h("img", { src: "data:image/webp;base64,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", alt: "X verde", decoding: "async" })), h("div", { class: "brand-caption" }, "FalxxiVacaxionesMor"));
      const el = h("div", { class: "workspace", style: "display:none" }, h("div", { class: "workspace-input" }, ...secs, secFmt), previewSec, h("div", { class: "workspace-output" }, secCreate, brand));
      const form = {
        id, title, el, create, stop: () => { stop(); create.stop(); },
        refresh() {
          sources.forEach((s, i) => secs[i].classList.toggle("off", G.busy || (s.enabled ? !s.enabled() : false)));
          secFmt.classList.toggle("off", !sources.every((s) => s.ready()));
          secCreate.classList.toggle("off", !fmt.ready && !create.hasResult);
          fmt.refresh();
          create.refresh();
        },
        show(on) { el.style.display = on ? "" : "none"; if (on) { create.loadMeta(); if (onShow) onShow(); } else form.stop(); },
      };
      fmt.onUpdate = () => form.refresh();
      create.onUpdate = () => form.refresh();
      create.isActive = () => el.style.display !== "none";
      create.onSent = () => close(true);
      return form;
    }

    // ============================================================ pestaña 1: video con su sonido
    function videoForm() {
      const picker = makePicker("Elegir video…", "video/*,.mov,.mp4,.webm,.mkv", "Cualquier video con sonido.");
      const trimmer = makeTrimmer("video", "Arrastra las asas verdes: el video muestra el cuadro donde quedan. Haz clic o arrastra en la barra para mover el cursor.");
      const s = { file: null };
      const changed = () => form.refresh();
      const fmt = makeFormat({
        getParams: () => (s.file && trimmer.loaded ? {
          visual: { kind: "video", file: s.file, start: trimmer.start, dur: trimmer.len },
          audio: { file: s.file, start: trimmer.start, dur: trimmer.len }, fit: "repetir",
        } : null),
      });
      picker.onPick(async (f) => {
        trimmer.stop();
        fmt.reset();
        form.create.clear();
        picker.info.textContent = "Leyendo " + f.name + "…";
        await run("video", async () => {
          try {
            const meta = await WAAS.probeVideo(f);
            s.file = f;
            trimmer.load(f, meta);
            picker.info.textContent = `${f.name} · ${fmtT(meta.duration)} · ${meta.width}×${meta.height}`;
            log("info", "ui:video-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, ...meta });
          } catch (e) {
            log("error", "ui:video-error", e);
            picker.info.textContent = "No se pudo leer: " + e.message;
            s.file = null;
            trimmer.clear();
          }
        });
        changed();
      });
      trimmer.onChange(changed);
      const form = makeForm({
        id: "video", title: "Video + audio",
        desc: "Un video con su propio sonido: se recorta el tramo y la imagen y el audio van juntos.",
        sources: [
          { title: "Video", body: [picker.el], ready: () => !!s.file },
          { title: "Tramo", body: [trimmer.el], ready: () => trimmer.loaded, enabled: () => trimmer.loaded },
        ],
        fmt, getBase: () => baseName(s.file), stop: () => trimmer.stop(),
      });
      return form;
    }

    // ============================================================ pestaña 2: imagen + audio
    function imageForm() {
      const picker = makePicker("Elegir imagen…", "image/*", "JPG, PNG, WebP… (una foto, un dibujo, un meme).");
      const thumb = h("img", { class: "thumb", alt: "imagen elegida", style: "display:none" });
      const animNote = h("div", { class: "note", style: "display:none" }, "Es una imagen animada: aquí solo se usa su primer cuadro. Para que se mueva, usa la pestaña «Video o GIF + audio».");
      const s = { file: null, url: null };
      const changed = () => form.refresh();
      const audio = makeAudioSource(changed);
      const fmt = makeFormat({
        grid: false, sync: false, still: true,
        getParams: () => (s.file && audio.ready ? { visual: { kind: "image", file: s.file }, audio: audio.params, fit: "repetir" } : null),
      });
      picker.onPick(async (f) => {
        form.create.clear();
        picker.info.textContent = "Leyendo " + f.name + "…";
        await run("imagen", async () => {
          try {
            const meta = await WAAS.probeImage(f);
            s.file = f;
            if (s.url) URL.revokeObjectURL(s.url);
            s.url = URL.createObjectURL(f);
            thumb.src = s.url; thumb.style.display = "";
            animNote.style.display = meta.animated ? "" : "none";
            picker.info.textContent = `${f.name} · ${meta.width}×${meta.height}`;
            log("info", "ui:imagen-elegida", { nombre: f.name, tipo: f.type, bytes: f.size, ...meta });
          } catch (e) {
            log("error", "ui:imagen-error", e);
            picker.info.textContent = "No se pudo leer: " + e.message;
            s.file = null; thumb.style.display = "none"; animNote.style.display = "none";
          }
        });
        changed();
      });
      const form = makeForm({
        id: "imagen", title: "Imagen + audio",
        desc: "Una imagen fija con el sonido que elijas. El sticker dura lo que dure el tramo de audio.",
        sources: [
          { title: "Imagen", body: [picker.el, thumb, animNote], ready: () => !!s.file },
          { title: "Audio", body: audio.els, ready: () => audio.ready },
        ],
        fmt, getBase: () => baseName(s.file), stop: () => audio.trimmer.stop(),
      });
      return form;
    }

    // ============================================================ pestaña 3: video o GIF + otro audio
    function mixForm() {
      const picker = makePicker("Elegir video o GIF…", "video/*,image/gif,image/webp,image/apng,.gif,.mov,.mp4,.webm,.mkv",
        "Un video (su sonido se ignora) o un GIF animado.");
      const vTrim = makeTrimmer("video", "Elige el tramo de la animación. El sonido de este video no se usa.");
      vTrim.setMuted(true);
      const vWrap = h("div", { style: "display:none" }, vTrim.el);
      const gifImg = h("img", { class: "thumb", alt: "GIF elegido", style: "display:none" });
      const s = { file: null, kind: null, gif: null, url: null };
      const changed = () => { updateSummary(); form.refresh(); };
      const audio = makeAudioSource(changed);

      const FIT_KEY = "waas-ajuste-duracion-v2";
      const fitSel = h("select", null,
        h("option", { value: "independiente", textContent: "Que cada uno dure lo suyo" }),
        h("option", { value: "repetir", textContent: "Repetir la animación hasta que termine el audio" }),
        h("option", { value: "congelar", textContent: "Dejar quieto el último cuadro hasta que termine el audio" }));
      fitSel.value = store.get(FIT_KEY, "independiente");
      fitSel.addEventListener("change", () => { store.set(FIT_KEY, fitSel.value); changed(); });
      const summary = h("div", { class: "summary" });
      const fitRow = h("div", null, h("div", { class: "row" }, h("span", null, "Si duran distinto"), fitSel));
      const testBtn = h("button", { class: "sec", textContent: "▶ Probar juntos" });
      const vDur = () => (s.kind === "gif" ? s.gif.duration : vTrim.len);

      function updateSummary() {
        summary.textContent = "";
        if (!s.file || !audio.ready) { summary.append("Elige la animación y el audio para ver cuánto durará el sticker."); fitRow.style.display = "none"; return; }
        const v = vDur(), a = audio.params.dur;
        const same = Math.abs(v - a) < 0.05;
        fitRow.style.display = same ? "none" : "";
        if (same) { summary.append(`Animación y audio duran lo mismo: ${fmtT(a)}.`); return; }
        const fit = fitSel.value;
        let txt = `Animación ${fmtT(v)} · audio ${fmtT(a)}. `;
        if (fit === "independiente") txt += "Cada uno conserva su duración: al tocar el sticker, la animación y el audio empiezan juntos y terminan por separado. Cambiar el audio no obliga a recalcular las opciones.";
        else if (v > a) txt += `La animación es más larga: se corta a ${fmtT(a)}.`;
        else if (fit === "repetir") txt += `El sticker dura ${fmtT(a)}: la animación se repite ${(a / v).toFixed(1).replace(".", ",")} veces.`;
        else txt += `El sticker dura ${fmtT(a)}: la animación se detiene en su último cuadro a los ${fmtT(v)}.`;
        summary.append(txt);
      }

      testBtn.addEventListener("click", () => {
        if (!s.file || !audio.ready) return;
        const a = audio.params;
        if (s.kind === "gif") { const u = gifImg.src; gifImg.src = ""; gifImg.src = u; }
        else vTrim.play(vTrim.start, vTrim.end, true);
        audio.trimmer.play(a.start, a.start + a.dur, false);
      });

      const fmt = makeFormat({
        extras: [summary, fitRow, h("div", { class: "row" }, testBtn, h("span", { class: "muted" }, "Vista previa: la animación se reproduce una vez, como en WhatsApp."))],
        getParams: () => {
          if (!s.file || !audio.ready) return null;
          const visual = s.kind === "gif" ? { kind: "gif", file: s.file, start: 0, dur: s.gif.duration } : { kind: "video", file: s.file, start: vTrim.start, dur: vTrim.len };
          return { visual, audio: audio.params, fit: fitSel.value };
        },
      });

      picker.onPick(async (f) => {
        vTrim.stop();
        fmt.reset();
        form.create.clear();
        picker.info.textContent = "Leyendo " + f.name + "…";
        await run("animacion", async () => {
          try {
            if (s.url) { URL.revokeObjectURL(s.url); s.url = null; }
            if (WAAS.isAnimationFile(f) || (f.type || "").startsWith("image/")) {
              const g = await WAAS.probeAnimation(f);
              if (!g.animated) throw new Error("es una imagen fija. Usa la pestaña «Imagen + audio».");
              s.file = f; s.kind = "gif"; s.gif = g;
              s.url = URL.createObjectURL(f);
              gifImg.src = s.url; gifImg.style.display = ""; vWrap.style.display = "none";
              vTrim.clear();
              picker.info.textContent = `${f.name} · ${fmtT(g.duration)} · ${g.frames} cuadros · ${g.width}×${g.height} · se usa completo`;
              log("info", "ui:gif-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, cuadros: g.frames, duracion: g.duration, ancho: g.width, alto: g.height });
            } else {
              const meta = await WAAS.probeVideo(f);
              s.file = f; s.kind = "video"; s.gif = null;
              vTrim.load(f, meta);
              vWrap.style.display = ""; gifImg.style.display = "none";
              picker.info.textContent = `${f.name} · ${fmtT(meta.duration)} · ${meta.width}×${meta.height}`;
              log("info", "ui:video-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, sinSuAudio: true, ...meta });
            }
          } catch (e) {
            log("error", "ui:animacion-error", e);
            picker.info.textContent = "No se pudo usar: " + e.message;
            s.file = null; s.kind = null; s.gif = null;
            vTrim.clear(); vWrap.style.display = "none"; gifImg.style.display = "none";
          }
        });
        changed();
      });
      vTrim.onChange(changed);
      updateSummary();

      const form = makeForm({
        id: "mezcla", title: "Mezcla",
        desc: "Una animación (video sin su sonido, o un GIF) con el audio que elijas.",
        sources: [
          { title: "Animación", body: [picker.el, vWrap, gifImg], ready: () => !!s.file },
          { title: "Audio", body: audio.els, ready: () => audio.ready },
        ],
        fmt, getBase: () => baseName(s.file),
        stop: () => { vTrim.stop(); audio.trimmer.stop(); },
      });
      return form;
    }

    // ============================================================ panel

    function confirmPackAction(title, description, action = "Eliminar") {
      return new Promise((resolve, reject) => {
        let accepted = false;

        const cancelBtn = h("button", {
          class: "sec",
          textContent: "Cancelar"
        });

        const confirmBtn = h("button", {
          class: action === "Eliminar" ? "library-danger" : "act",
          textContent: action
        });

        const dialog = h("dialog", {
          class: "pack-dialog"
        },
          h("header", null,
            h("h2", null, title)
          ),
          h("div", {
            class: "muted"
          }, description),

          h("div", {
            class: "pack-actions"
          }, cancelBtn, confirmBtn)
        );

        cancelBtn.addEventListener("click", () => {
          dialog.close();
        });

        confirmBtn.addEventListener("click", () => {
          accepted = true;
          dialog.close();
        });

        dialog.addEventListener("close", () => {
          dialog.remove();
          resolve(accepted);
        }, { once: true });

        panel.append(dialog);

        try {
          dialog.showModal();
        } catch (error) {
          dialog.remove();
          reject(error);
        }
      });
    }

    async function chooseRecipients(count) {
      const chats = await WAAS.wa.listChats();
      if (!chats.length) throw new Error("No hay conversaciones disponibles");
      return new Promise((resolve, reject) => {
        const chosen = new Map();
        const search = h("input", { type: "text", placeholder: "Buscar nombre o número", ariaLabel: "Buscar destinatarios" });
        const list = h("div", { class: "recipient-list" });
        const summary = h("div", { class: "muted", role: "status" });
        const send = h("button", { class: "act", textContent: "Enviar", disabled: true });
        const cancel = h("button", { class: "close", textContent: "×", ariaLabel: "Cerrar selector" });
        const dialog = h("dialog", { class: "pack-dialog recipient-dialog", ariaLabel: "Enviar stickers a" },
          h("header", { class: "recipient-header" }, cancel, h("h2", null, "Enviar stickers a")),
          h("div", { class: "recipient-search" }, h("span", { ariaHidden: "true" }, "⌕"), search),
          list, h("div", { class: "recipient-footer" }, summary, send));
        function avatar(c) {
          const box = h("span", { class: "recipient-avatar", ariaHidden: "true" });
          const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          svg.setAttribute("viewBox", "0 0 24 24");
          const path = document.createElementNS(svg.namespaceURI, "path");
          path.setAttribute("fill", "currentColor");
          path.setAttribute("d", c.group ? "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6m7-1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M2 19v-2c0-3 4-4 7-4s7 1 7 4v2zm15 0v-2c0-1.5-.7-2.7-2-3.6 3-.4 7 .8 7 3.6v2z" : "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m-8 8v-2c0-3 4-5 8-5s8 2 8 5v2z");
          svg.append(path); box.append(svg);
          if (c.avatar) {
            const img = h("img", { alt: "", loading: "lazy", referrerPolicy: "no-referrer" });
            img.addEventListener("error", () => img.remove(), { once:true });
            img.src = c.avatar; box.append(img);
          }
          return box;
        }
        let result = null;
        const update = () => {
          summary.textContent = `${chosen.size} destinatarios · ${chosen.size * count} stickers individuales`;
          send.disabled = !chosen.size;
        };
        const render = () => {
          list.replaceChildren();
          const q = search.value.toLocaleLowerCase().trim();
          const matches = chats.filter(c => c.title.toLocaleLowerCase().includes(q) || c.key.split("@")[0].includes(q));
          list.append(h("div", { class: "recipient-heading" }, q ? "Resultados" : "Chats recientes"));
          for (const c of matches.slice(0, 150)) {
            const check = h("input", { type: "checkbox", checked: chosen.has(c.key), ariaLabel: c.title });
            check.addEventListener("change", () => {
              if (check.checked) chosen.set(c.key, c); else chosen.delete(c.key);
              update();
            });
            list.append(h("label", { class: "recipient-row" }, check, avatar(c), h("div", { class: "recipient-info" }, h("div", { class: "recipient-name" }, c.title), h("div", { class: "recipient-sub" }, c.subtitle))));
          }
          if (!matches.length) list.append(h("div", { class: "muted" }, "Sin resultados"));
          if (matches.length > 150) list.append(h("div", { class: "muted" }, "Busca por nombre para ver más conversaciones."));
        };
        search.addEventListener("input", render);
        cancel.addEventListener("click", () => dialog.close());
        send.addEventListener("click", () => { result = [...chosen.values()]; dialog.close(); });
        dialog.addEventListener("close", () => { dialog.remove(); resolve(result); }, { once: true });
        panel.append(dialog);
        try { render(); update(); dialog.showModal(); } catch (e) { dialog.remove(); reject(e); }
      });
    }

    function makePacks() {
      let packs = [];
      let visible = false;
      let loading = false;
      let creating = false;
      let dirty = true;
      let currentPack = null;
      let detailVersion = 0;
      const previewUrls = new Set();
      let previewObserver = null;
      let activeAudio = null;
      let activeAudioUrl = null;
      let activePlayBtn = null;
      let playbackVersion = 0;
      let sending = false;
      let batchActive = false;
      const selected = new Set();
      const checks = new Map();
      let transferring = false;
      let deleting = false;
      const locked = () => G.busy || creating || sending || deleting || transferring;
      const importInput = h("input", { type: "file", accept: ".waaspack", style: "display:none" });
      const importBtn = h("button", { class: "sec", textContent: "Importar paquete" });
      const exportBtn = h("button", { class: "sec", textContent: "Exportar paquete", disabled: true });

      const newBtn = h("button", {
        class: "act",
        textContent: "+ Nuevo paquete"
      });

      const search = h("input", {
        class: "library-search",
        type: "search",
        placeholder: "Buscar paquete..."
      });

      const nameInput = h("input", {
        type: "text",
        maxLength: 128,
        placeholder: "Nombre del paquete"
      });

      const descInput = h("input", {
        type: "text",
        maxLength: 256,
        placeholder: "Descripción (opcional)"
      });

      const createBtn = h("button", {
        class: "act",
        textContent: "Crear paquete"
      });

      const cancelBtn = h("button", {
        class: "sec",
        textContent: "Cancelar"
      });

      const newForm = h("div", {
        class: "library-new-form",
        style: "display:none"
      },
        nameInput,
        descInput,
        h("div", { class: "row" },
          cancelBtn,
          createBtn
        )
      );

      const list = h("div", {
        class: "library-list"
      });

      const status = h("div", {
        class: "status"
      });

      const backBtn = h("button", {
        class: "sec",
        textContent: "← Volver"
      });

      const detailTitle = h("h3");

      const detailCount = h("div", {
        class: "muted"
      });

      const stickerGrid = h("div", {
        class: "library-sticker-grid"
      });

      const detailStatus = h("div", {
        class: "status"
      });

      const selectAll = h("button", { class: "sec", textContent: "Seleccionar todos" });
      const batchSend = h("button", { class: "act", textContent: "Elegir destinatarios", disabled: true });
      const batchCancel = h("button", { class: "sec", textContent: "Cancelar pendientes", style: "display:none" });
      const batchCount = h("span", { class: "muted", textContent: "0 seleccionados" });
      const batchBar = h("div", { class: "row" }, selectAll, batchCount, batchSend, batchCancel);
      const detail = h("div", {
        class: "library-detail",
        style: "display:none"
      },
        h("div", {
          class: "library-detail-header"
        },
          backBtn,
          h("div", {
            class: "library-info"
          }, detailTitle, detailCount), exportBtn
        ),
        batchBar,
        detailStatus,
        stickerGrid
      );

      const overview = h("div", null,
        h("div", { class: "library-header" },
          h("h3", null, "Mis colecciones"),
          h("div", { class: "library-header-actions" }, importBtn, newBtn)
        ),
        importInput,
        search,
        newForm,
        status,
        list
      );

      const el = h("div", {
        class: "library",
        style: "display:none"
      },
        overview,
        detail
      );

      function setStatus(text = "", error = false) {
        status.textContent = text;
        status.className = "status" + (error ? " err" : "");
      }

      importBtn.addEventListener("click", () => {
        if (!locked()) importInput.click();
      });
      importInput.addEventListener("change", async () => {
        const file = importInput.files?.[0];
        importInput.value = "";
        if (!file || !visible || locked()) return;
        transferring = true;
        importBtn.textContent = "Importando…";
        setStatus("Validando paquete…");
        stopPlayback();
        setBusy(true);
        try {
          const pack = await WAAS.packs.importPack(file);
          search.value = "";
          dirty = true;
          await load();
          setStatus(`Paquete importado: ${pack.name} · ${pack.stickerCount} stickers`);
          log("info", "packs:importado", { id: pack.id, cantidad: pack.stickerCount });
        } catch (error) {
          setStatus("Error al importar: " + error.message, true);
        } finally {
          transferring = false;
          importBtn.textContent = "Importar paquete";
          setBusy(false);
        }
      });
      exportBtn.addEventListener("click", async () => {
        if (locked() || !currentPack) return;
        const pack = currentPack;
        transferring = true;
        exportBtn.textContent = "Exportando…";
        detailStatus.textContent = "Preparando archivo…";
        stopPlayback();
        setBusy(true);
        try {
          const blob = await WAAS.packs.exportPack(pack.id);
          const name = pack.name.replace(/[\\/:*?"<>|]/g, "_").trim() || "paquete";
          download(blob, name + ".waaspack");
          detailStatus.textContent = "Descarga iniciada · " + fmtB(blob.size);
          log("info", "packs:exportado", { id: pack.id, bytes: blob.size });
        } catch (error) {
          detailStatus.textContent = "Error al exportar: " + error.message;
        } finally {
          transferring = false;
          exportBtn.textContent = "Exportar paquete";
          setBusy(false);
        }
      });

      selectAll.addEventListener("click", () => {
        if (locked()) return;
        const all = selected.size !== checks.size;
        selected.clear();
        for (const [id, check] of checks) {
          check.checked = all;
          if (all) selected.add(id);
        }
        api.refresh();
      });
      batchCancel.addEventListener("click", () => {
        if (!batchActive) return;
        G.abort?.abort();
        batchCancel.disabled = true;
        detailStatus.textContent = "Cancelando pendientes; el envío en curso puede terminar…";
      });
      batchSend.addEventListener("click", async () => {
        if (locked() || !selected.size) return;
        const ids = [...checks.keys()].filter(id => selected.has(id));
        sending = true;
        setBusy(true);
        try {
          const recipients = await chooseRecipients(ids.length);
          if (!recipients?.length) return;
          selected.clear();
          for (const check of checks.values()) check.checked = false;
          stopPlayback();
          batchActive = true;
          batchCancel.disabled = false;
          api.refresh();
          const total = ids.length * recipients.length;
          let sent = 0, failed = 0, uncertain = 0, issue = "";
          await run("enviar-multiple", async signal => {
            for (const recipient of recipients) {
              if (signal.aborted) break;
              const result = await WAAS.wa.publishBatch(ids, {
                chat: recipient.chat, signal,
                onProgress: (r, text) => {
                  if (!signal.aborted) detailStatus.textContent = `${sent + r.sent.length}/${total} · ${recipient.title} · ${text}`;
                }
              });
              sent += result.sent.length;
              failed += result.failed.length;
              uncertain += result.uncertain.length;
              issue = (result.uncertain[0] || result.failed[0])?.error || "";
              if (issue || signal.aborted) break;
            }
          });
          // Evitar repetir automáticamente envíos parciales a destinatarios ya atendidos.
          selected.clear();
          for (const check of checks.values()) check.checked = false;
          detailStatus.textContent = `${sent}/${total} confirmados · ${total-sent-failed-uncertain} pendientes · ${failed} fallidos · ${uncertain} sin confirmar` + (issue ? ` · ${issue}` : "");
          log("info", "packs:envio-multiple", { total, enviados: sent, fallidos: failed, inciertos: uncertain });
        } catch (error) {
          detailStatus.textContent = "Error: " + error.message + (batchActive ? " · Revisa los chats antes de repetir el envío." : "");
        } finally {
          batchActive = false;
          sending = false;
          setBusy(false);
        }
      });

      async function sendStoredSticker(id, button) {
        if (locked()) return;
        selected.clear();
        for (const [key, check] of checks) check.checked = key === id;
        selected.add(id);
        api.refresh();
        batchSend.click();
      }

      async function removeStoredSticker(sticker) {
        if (locked()) return;

        deleting = true;
        setBusy(true);

        const pack = currentPack;

        try {
          const accepted = await confirmPackAction(
            "Eliminar sticker",
            `¿Quieres eliminar "${sticker.name}" de este paquete? Esta acción no se puede deshacer.`
          );

          if (!accepted) return;

          stopPlayback();

          await WAAS.packs.deleteSticker(sticker.id);

          dirty = true;

          log("info", "packs:sticker-eliminado", {
            id: sticker.id
          });

          if (visible && currentPack?.id === pack?.id) {
            await openPackDetail(pack);

            detailStatus.textContent =
              "Sticker eliminado correctamente.";
          }

        } catch (error) {
          detailStatus.textContent =
            "Error al eliminar: " + error.message;

        } finally {
          deleting = false;
          setBusy(false);
        }
      }

      function stopPlayback() {
        playbackVersion++;

        if (activeAudio) {
          activeAudio.pause();
          activeAudio.removeAttribute("src");
          activeAudio.load();
          activeAudio = null;
        }

        if (activeAudioUrl) {
          URL.revokeObjectURL(activeAudioUrl);
          activeAudioUrl = null;
        }

        if (activePlayBtn) {
          activePlayBtn.textContent = "▶";
          activePlayBtn = null;
        }
      }

      async function playSticker(id, preview, button) {
        const wasPlaying = activePlayBtn === button;

        stopPlayback();

        if (wasPlaying) return;

        const version = playbackVersion;

        activePlayBtn = button;
        button.textContent = "…";

        try {
          const stored = await WAAS.packs.getSticker(id);

          if (version !== playbackVersion || !visible) return;

          if (!stored?.ogg) {
            throw new Error("El sticker no contiene audio");
          }

          activeAudioUrl = URL.createObjectURL(stored.ogg);

          const audio = new Audio(activeAudioUrl);

          activeAudio = audio;

          const img = preview.querySelector("img");

          if (img) {
            const src = img.src;
            img.src = "";
            img.src = src;
          }

          audio.addEventListener("ended", () => {
            if (activeAudio === audio) stopPlayback();
          }, { once: true });

          await audio.play();

          if (version !== playbackVersion) return;

          button.textContent = "■";

        } catch (error) {
          if (version !== playbackVersion) return;

          stopPlayback();

          detailStatus.textContent =
            "Error al reproducir: " + error.message;
        }
      }

      function releasePreviews() {

        stopPlayback();

        detailVersion++;
        previewObserver?.disconnect();
        previewObserver = null;

        stickerGrid.textContent = "";
        selected.clear();
        checks.clear();
        api.refresh();

        for (const url of previewUrls) {
          URL.revokeObjectURL(url);
        }

        previewUrls.clear();
      }

      function closeDetail() {
        releasePreviews();

        currentPack = null;
        detail.style.display = "none";
        overview.style.display = "";

        dirty = true;

        if (visible) load();
      }

      async function openPackDetail(pack) {
        releasePreviews();

        const version = detailVersion;

        currentPack = pack;
        exportBtn.disabled = true;

        overview.style.display = "none";
        detail.style.display = "";

        detailTitle.textContent = pack.name;
        detailCount.textContent = "";
        detailStatus.textContent = "Cargando stickers…";

        try {
          const stickers =
            await WAAS.packs.getStickerSummaries(pack.id);

          if (version !== detailVersion || !visible) return;

          detailCount.textContent =
            `${stickers.length} ${stickers.length === 1
              ? "sticker"
              : "stickers"} con sonido`;

          detailStatus.textContent = "";
          currentPack = { ...pack, stickerCount: stickers.length };
          api.refresh();

          if (!stickers.length) {
            detailStatus.textContent =
              "Este paquete todavía no tiene stickers.";
            return;
          }

          if (typeof IntersectionObserver !== "undefined") {
            previewObserver = new IntersectionObserver(entries => {
              for (const entry of entries) {
                if (!entry.isIntersecting || version !== detailVersion || !visible) continue;
                previewObserver?.unobserve(entry.target);
                const load = entry.target._waasLoadPreview;
                delete entry.target._waasLoadPreview;
                if (load) load();
              }
            }, { rootMargin: "100px" });
          }
          for (const sticker of stickers) {
            if (version !== detailVersion || !visible) return;

            const preview = h("div", {
              class: "library-sticker-preview"
            }, "Cargando…");

            const info = sticker.info || {};
            const playBtn = h("button", {
              class: "sec",
              textContent: "▶",
              title: "Reproducir sonido"
            });

            const sendBtn = h("button", {
              class: "sec",
              textContent: "Enviar",
              title: "Enviar al chat abierto"
            });

            const deleteBtn = h("button", {
              class: "sec",
              textContent: "×",
              title: "Eliminar sticker"
            });

            playBtn.addEventListener("click", () => {
              if (locked()) return;

              playSticker(sticker.id, preview, playBtn);
            });

            sendBtn.addEventListener("click", () => {
              if (deleting) return;

              sendStoredSticker(sticker.id, sendBtn);
            });

            deleteBtn.addEventListener("click", () => {
              removeStoredSticker(sticker);
            });

            const check = h("input", { type: "checkbox", title: "Seleccionar " + sticker.name });
            checks.set(sticker.id, check);
            check.addEventListener("change", () => {
              if (locked()) { check.checked = selected.has(sticker.id); return; }
              if (check.checked) selected.add(sticker.id); else selected.delete(sticker.id);
              api.refresh();
            });
            const card = h("div", {
              class: "library-sticker"
            },
              h("label", { class: "chk" }, check, "Seleccionar"),
              preview,

              h("div", {
                class: "library-sticker-name",
                title: sticker.name
              }, sticker.name),

              h("div", {
                class: "muted"
              }, `${info.lado || "?"} px · ${info.fps ? info.fps + " fps" : "Fijo"
              }`),

              h("div", {
                class: "muted"
              }, "♫ Audio incluido"),

              h("div", {
                class: "library-sticker-actions"
              },
                playBtn,
                sendBtn,
                deleteBtn
              )
            );

            stickerGrid.append(card);
            api.refresh();

            const loadPreview = async () => {
              try {
                const stored = await WAAS.packs.getSticker(sticker.id);
                if (version !== detailVersion || !visible) return;
                if (!stored?.webp) {
                  preview.textContent = "Sin vista previa";
                  return;
                }
                const url = URL.createObjectURL(stored.webp);
                previewUrls.add(url);
                preview.replaceChildren(h("img", {
                  src: url, alt: sticker.name, loading: "lazy"
                }));
              } catch (error) {
                if (version === detailVersion) preview.textContent = "Vista previa no disponible";
              }
            };
            if (previewObserver) {
              preview._waasLoadPreview = loadPreview;
              previewObserver.observe(preview);
            } else {
              await loadPreview();
            }
          }

        } catch (error) {
          if (version !== detailVersion) return;

          detailStatus.textContent =
            "Error al cargar stickers: " + error.message;
        }
      }

      backBtn.addEventListener("click", () => { if (!locked()) closeDetail(); });

      function render() {
        list.textContent = "";

        const query = search.value.trim().toLowerCase();

        const filtered = packs.filter(p =>
          p.name.toLowerCase().includes(query) ||
          (p.description || "").toLowerCase().includes(query)
        );

        if (!filtered.length) {
          list.append(
            h("div", { class: "library-empty" },
              h("div", { class: "library-name" },
                query
                  ? "No encontramos paquetes"
                  : "Todavía no tienes paquetes"
              ),
              h("div", { class: "muted" },
                query
                  ? "Intenta con otro nombre."
                  : "Crea tu primera colección de stickers con sonido."
              )
            )
          );

          return;
        }

        for (const pack of filtered) {
          const count = pack.stickerCount || 0;

          const card = h("div", {
            class: "library-card",
            tabIndex: 0
          },
            h("div", {
              class: "library-icon"
            }, "📁"),

            h("div", {
              class: "library-info"
            },
              h("div", {
                class: "library-name"
              }, pack.name),

              h("div", {
                class: "muted"
              }, pack.description || "Paquete de stickers"),

              h("div", {
                class: "muted"
              }, `${count} ${count === 1 ? "sticker" : "stickers"}`)
            ),

            h("span", {
              class: "library-arrow"
            }, "›")
          );

          const openPack = () => {
            if (locked()) return;

            openPackDetail(pack);

            log("info", "packs:seleccionado", {
              id: pack.id,
              nombre: pack.name,
              cantidad: count
            });
          };

          card.setAttribute("role", "button");

          card.addEventListener("click", openPack);

          card.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openPack();
            }
          });

          list.append(card);
        }
      }

      async function load() {
        if (loading) {
          dirty = true;
          return;
        }

        loading = true;

        try {
          do {
            dirty = false;

            packs = await WAAS.packs.getPacks();

            if (visible) render();

          } while (dirty && visible);

        } catch (error) {
          dirty = true;

          setStatus(
            "Error al cargar paquetes: " + error.message,
            true
          );

        } finally {
          loading = false;
        }
      }

      search.addEventListener("input", render);

      newBtn.addEventListener("click", () => {
        if (locked()) return;

        newForm.style.display = "";
        nameInput.focus();
      });

      cancelBtn.addEventListener("click", () => {
        if (creating) return;

        newForm.style.display = "none";
        nameInput.value = "";
        descInput.value = "";
      });

      createBtn.addEventListener("click", async () => {
        if (locked()) return;

        const name = nameInput.value.trim();

        if (!name) {
          setStatus("Escribe un nombre para el paquete.", true);
          return;
        }

        creating = true;
        setBusy(true);

        try {
          await WAAS.packs.createPack(
            name,
            descInput.value.trim()
          );

          nameInput.value = "";
          descInput.value = "";
          newForm.style.display = "none";

          setStatus("Paquete creado correctamente.");

          dirty = true;
          await load();

        } catch (error) {
          setStatus(
            "Error al crear paquete: " + error.message,
            true
          );

        } finally {
          creating = false;
          setBusy(false);
        }
      });

      const api = {
        id: "packs",
        title: "Mis paquetes",
        el,

        show(active) {
          visible = active;
          el.style.display = active ? "" : "none";

          if (active) {
            dirty = true;
            load();
          } else {
            closeDetail();
          }
        },

        refresh() {
          const busy = locked();
          newBtn.disabled = createBtn.disabled = cancelBtn.disabled = busy;
          nameInput.disabled = descInput.disabled = search.disabled = busy;
          importBtn.disabled = backBtn.disabled = busy;
          exportBtn.disabled = busy || !currentPack?.stickerCount;
          stickerGrid.querySelectorAll("button").forEach(btn => { btn.disabled = busy; });
          for (const check of checks.values()) check.disabled = busy;
          selectAll.disabled = busy || !checks.size;
          selectAll.textContent = checks.size && selected.size === checks.size ? "Deseleccionar todos" : "Seleccionar todos";
          batchCount.textContent = `${selected.size} seleccionados`;
          batchSend.disabled = busy || !selected.size;

          batchCancel.style.display = batchActive ? "" : "none";
        },

        stop() {
          visible = false;
          closeDetail();
          dirty = true;
        }
      };

      return api;
    }
    G.forms = [
      videoForm(),
      imageForm(),
      mixForm(),
      makePacks()
    ];
    const TAB_KEY = "waas-pestana";
    let active = Math.max(0, G.forms.findIndex((f) => f.id === store.get(TAB_KEY, "video")));
    const tabBtns = G.forms.map((f, i) => h("button", { textContent: f.title, onclick: () => selectTab(i) }));
    function selectTab(i) {
      if (G.busy) return;
      active = i;
      store.set(TAB_KEY, G.forms[i].id);
      G.forms.forEach((f, j) => f.show(j === i));
      G.refreshTabs();
      G.forms[i].refresh();
      log("info", "ui:pestana", { pestana: G.forms[i].id });
    }
    G.refreshTabs = () => tabBtns.forEach((b, i) => { b.classList.toggle("on", i === active); b.disabled = G.busy; });

    const logBox = h("div", { class: "logbox" });
    const tools = h("details", null, h("summary", null, "Diagnóstico"),
      h("div", { class: "row" },
        h("button", { class: "sec", textContent: "Diagnóstico", onclick: () => WAAS.wa.diagnose().catch((e) => log("error", "diagnostico:error", e)) }),
        h("button", { class: "sec", textContent: "Guardar registro…", onclick: () => saveLog().catch((e) => log("error", "registro:error", e)) }),
        h("button", { class: "sec", textContent: "Ver registro completo", onclick: () => window.postMessage({ __waas: "openLog" }, location.origin) })),
      logBox);

    const closeBtn = h("button", { class: "close", title: "Cerrar", textContent: "×" });
    const panel = h("div", { class: "panel" },
      h("header", null, h("div", null, h("h2", null, "Stickers con sonido"), h("div", { class: "muted" }, "Procesamiento local · hasta 1 MB por sticker")),
        h("div", { class: "hdr-r" },
          closeBtn)),
      h("nav", { class: "tabs" }, tabBtns),
      G.forms.map((f) => f.el));
    const overlay = h("div", { class: "overlay", style: "display:none" }, panel);
    root.append(overlay);

    const showEntry = (e) => {
      logBox.append(h("div", { class: e.level === "error" ? "e" : e.level === "warn" ? "w" : "" },
        e.ts.slice(11, 19) + " " + e.event + (e.data != null ? " " + JSON.stringify(e.data).slice(0, 260) : "")));
      while (logBox.childNodes.length > 200) logBox.firstChild.remove();
      logBox.scrollTop = logBox.scrollHeight;
    };
    WAAS.entries.slice(-30).forEach(showEntry);
    WAAS.onLog(showEntry);

    const open = () => {
      panel.classList.add("dark");
      overlay.style.display = "";
      G.forms[active].show(true);
      log("info", "ui:abrir", null);
    };
    function close(force) {
      if (G.busy && force !== true) return;
      G.forms.forEach((f) => f.stop());
      overlay.style.display = "none";
    }
    const toggle = () => (overlay.style.display === "none" ? open() : close());
    window.addEventListener("message", (ev) => {
      if (ev.source === window && ev.data && ev.data.__waas === "togglePanel") toggle();
    });
    WAAS.togglePanel = toggle;
    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });

    selectTab(active);
    log("info", "ui:montada", null);
    window.postMessage({ __waas: "uiReady" }, location.origin);
  }

  WAAS.mountUI = mount;
})();
