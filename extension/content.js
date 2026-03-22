// SignSense content script v2 — Meeting overlay
// Injected into any webpage. Activated by popup via chrome.runtime message.

const BACKEND_WS = 'ws://127.0.0.1:8000/ws/';
const FPS = 8;
const UUID = () => Math.random().toString(36).slice(2, 9);
let overlayVisible = false;

chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
  if (msg.type === 'TOGGLE_OVERLAY') {
    overlayVisible ? destroyOverlay() : createOverlay();
    respond({ active: overlayVisible });
  }
});

// ─────────────────────────────────────────────────────────────
// CREATE OVERLAY
// ─────────────────────────────────────────────────────────────
function createOverlay() {
  if (document.getElementById('ss-root')) return;
  overlayVisible = true;

  const root = document.createElement('div');
  root.id = 'ss-root';
  // Inline critical layout styles (CSS file handles rest)
  root.style.cssText = 'position:fixed!important;bottom:20px!important;right:20px!important;z-index:2147483647!important;width:280px!important;';

  root.innerHTML = `
    <div id="signsense-overlay">
      <div id="ss-header">
        <span id="ss-title">✋ SignSense</span>
        <div style="display:flex;align-items:center;gap:5px">
          <div id="ss-dot-them" class="ss-dot" title="Them"></div>
          <div id="ss-dot-me"   class="ss-dot" title="Me"></div>
          <span id="ss-close" title="Close">✕</span>
        </div>
      </div>

      <!-- Detection row -->
      <div id="ss-detect-row">
        <div class="ss-det-col">
          <div id="ss-them-ltr" class="ss-badge ss-badge-them">—</div>
          <div class="ss-lbl-tiny" style="color:var(--ss-cyan)">Them</div>
        </div>
        <div class="ss-det-col">
          <div id="ss-me-ltr" class="ss-badge ss-badge-me">—</div>
          <div class="ss-lbl-tiny" style="color:var(--ss-green)">Me</div>
        </div>
        <div style="flex:1">
          <div class="ss-lbl-tiny">Screen conf</div>
          <div class="ss-bar-bg"><div id="ss-conf-them" class="ss-bar-fill ss-bar-them"></div></div>
          <div class="ss-lbl-tiny" style="margin-top:5px">Camera conf</div>
          <div class="ss-bar-bg"><div id="ss-conf-me" class="ss-bar-fill ss-bar-me"></div></div>
        </div>
      </div>

      <!-- Transcripts -->
      <div id="ss-tx-them" class="ss-tx"><span class="ss-empty">Screen transcript...</span></div>
      <div id="ss-tx-me"   class="ss-tx"><span class="ss-empty">Camera transcript...</span></div>

      <!-- Controls -->
      <div id="ss-controls">
        <button id="ss-btn-screen" class="ss-btn ss-btn-screen">🖥 Screen</button>
        <button id="ss-btn-cam"    class="ss-btn ss-btn-cam">📷 Cam</button>
        <button id="ss-btn-clear"  class="ss-btn ss-btn-clear">✕</button>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  // ── Wire controls ────────────────────────────────────────────
  document.getElementById('ss-close').addEventListener('click', destroyOverlay);

  let screenRunning = false, camRunning = false;
  let wsThem = null, wsMe = null;
  let timerThem = null, timerMe = null;
  let videoThem = null, videoMe = null;
  let cvsThem = null, cvsMe = null;
  let lastTxThem = '', lastTxMe = '';

  function mkWS(sid, dotId, onMsg) {
    const ws = new WebSocket(BACKEND_WS + sid);
    ws.__sid = sid;
    ws.onopen  = () => document.getElementById(dotId)?.classList.add('ss-dot-on');
    ws.onclose = () => document.getElementById(dotId)?.classList.remove('ss-dot-on');
    ws.onmessage = e => { try { onMsg(JSON.parse(e.data)); } catch {} };
    return ws;
  }

  function handleThemMsg(msg) {
    if (msg.type !== 'inference') return;
    const { letter, confidence: conf = 0, transcript } = msg;
    const el = document.getElementById('ss-them-ltr');
    if (el) {
      el.textContent = letter || '—';
      letter ? el.classList.add('ss-badge-detected-them') : el.classList.remove('ss-badge-detected-them');
    }
    const bar = document.getElementById('ss-conf-them');
    if (bar) bar.style.width = (conf * 100).toFixed(0) + '%';
    if (transcript !== undefined) updateTx('ss-tx-them', transcript, 'lastTxThem', 'them');
  }

  function handleMeMsg(msg) {
    if (msg.type !== 'inference') return;
    const { letter, confidence: conf = 0, transcript } = msg;
    const el = document.getElementById('ss-me-ltr');
    if (el) {
      el.textContent = letter || '—';
      letter ? el.classList.add('ss-badge-detected-me') : el.classList.remove('ss-badge-detected-me');
    }
    const bar = document.getElementById('ss-conf-me');
    if (bar) bar.style.width = (conf * 100).toFixed(0) + '%';
    if (transcript !== undefined) updateTx('ss-tx-me', transcript, 'lastTxMe', 'me');
  }

  function updateTx(boxId, text, key, who) {
    const box = document.getElementById(boxId);
    if (!box) return;
    const prev = who === 'them' ? lastTxThem : lastTxMe;
    if (text === prev) return;
    if (who === 'them') lastTxThem = text; else lastTxMe = text;
    if (!text.trim()) { box.innerHTML = '<span class="ss-empty">–</span>'; return; }
    const added = text.slice(prev.length);
    const old = document.createElement('span'); old.textContent = text.slice(0, -added.length || text.length);
    box.innerHTML = '';
    box.appendChild(old);
    added.split('').forEach(ch => {
      const s = document.createElement('span'); s.className = `ss-lp ss-lp-${who}`; s.textContent = ch;
      box.appendChild(s);
    });
  }

  function makeCapture(videoEl, cvsEl, ctx, wsFn, fps) {
    if (!cvsEl) { cvsEl = document.createElement('canvas'); cvsEl.style.display = 'none'; document.body.appendChild(cvsEl); ctx = cvsEl.getContext('2d'); }
    return [setInterval(() => {
      const ws = wsFn();
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      if (!videoEl.srcObject || videoEl.readyState < 2) return;
      cvsEl.width = videoEl.videoWidth; cvsEl.height = videoEl.videoHeight;
      ctx.drawImage(videoEl, 0, 0);
      const b64 = cvsEl.toDataURL('image/jpeg', 0.6).split(',')[1];
      ws.send(JSON.stringify({ type: 'frame', session_id: ws.__sid, data: b64, timestamp: Date.now() }));
    }, 1000 / fps), cvsEl, ctx];
  }

  document.getElementById('ss-btn-screen').addEventListener('click', async () => {
    if (screenRunning) { return; }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      videoThem = document.createElement('video');
      videoThem.setAttribute('autoplay', ''); videoThem.setAttribute('muted', ''); videoThem.setAttribute('playsinline', '');
      videoThem.style.display = 'none'; videoThem.srcObject = stream;
      document.body.appendChild(videoThem);
      const sid = 'ov-them-' + UUID();
      wsThem = mkWS(sid, 'ss-dot-them', handleThemMsg);
      [timerThem, cvsThem] = makeCapture(videoThem, null, null, () => wsThem, FPS);
      screenRunning = true;
      document.getElementById('ss-btn-screen').textContent = '🖥 ✓';
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        clearInterval(timerThem); try { wsThem.close(); } catch {}
        videoThem.remove(); screenRunning = false;
        document.getElementById('ss-btn-screen').textContent = '🖥 Screen';
      });
    } catch (e) {
      document.getElementById('ss-tx-them').innerHTML = '<span class="ss-empty">Screen denied</span>';
    }
  });

  document.getElementById('ss-btn-cam').addEventListener('click', async () => {
    if (camRunning) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      videoMe = document.createElement('video');
      videoMe.setAttribute('autoplay', ''); videoMe.setAttribute('muted', ''); videoMe.setAttribute('playsinline', '');
      videoMe.style.display = 'none'; videoMe.srcObject = stream;
      document.body.appendChild(videoMe);
      const sid = 'ov-me-' + UUID();
      wsMe = mkWS(sid, 'ss-dot-me', handleMeMsg);
      [timerMe, cvsMe] = makeCapture(videoMe, null, null, () => wsMe, FPS);
      camRunning = true;
      document.getElementById('ss-btn-cam').textContent = '📷 ✓';
    } catch (e) {
      document.getElementById('ss-tx-me').innerHTML = `<span class="ss-empty">${e.name === 'NotAllowedError' ? 'Camera denied' : 'No camera'}</span>`;
    }
  });

  document.getElementById('ss-btn-clear').addEventListener('click', () => {
    [wsThem, wsMe].forEach(ws => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ type: 'control', action: 'clear_session' })));
    document.getElementById('ss-tx-them').innerHTML = '<span class="ss-empty">Cleared</span>';
    document.getElementById('ss-tx-me').innerHTML   = '<span class="ss-empty">Cleared</span>';
    lastTxThem = ''; lastTxMe = '';
  });

  makeDraggable(root);
}

function makeDraggable(el) {
  let x0 = 0, y0 = 0;
  el.addEventListener('mousedown', e => {
    if (['BUTTON','SPAN','INPUT'].includes(e.target.tagName)) return;
    x0 = e.clientX; y0 = e.clientY;
    const move = ev => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      x0 = ev.clientX; y0 = ev.clientY;
      const r = el.getBoundingClientRect();
      el.style.right = 'auto'; el.style.bottom = 'auto';
      el.style.left = (r.left + dx) + 'px';
      el.style.top  = (r.top  + dy) + 'px';
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', () => document.removeEventListener('mousemove', move), { once: true });
  });
}

function destroyOverlay() {
  document.getElementById('ss-root')?.remove();
  overlayVisible = false;
}
