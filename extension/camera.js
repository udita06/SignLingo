// camera.js — runs in extension full-tab page (full camera + screen access)

const BACKEND = 'ws://127.0.0.1:8000/ws/';
const FPS     = 8;
const LABELS  = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const uid     = () => Math.random().toString(36).slice(2, 8);
const SID_THEM = 'them-' + uid();
const SID_ME   = 'me-'   + uid();

// ── DOM ───────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const videoThem = $('videoThem'), videoMe = $('videoMe');
const phThem = $('phThem'), phMe = $('phMe');
const badgeThem = $('badgeThem'), badgeMe = $('badgeMe');
const confThemFill = $('confThemFill'), confMeFill = $('confMeFill');
const confThemPct  = $('confThemPct'),  confMePct  = $('confMePct');
const latThem = $('latThem'), latMe = $('latMe');
const txThem = $('txThem'), txMe = $('txMe');
const logBox = $('logBox');
const dotThem = $('dotThem'), dotMe = $('dotMe');
const lblThem = $('lblThem'), lblMe = $('lblMe');
const btnScreen = $('btnScreen'), btnCam = $('btnCam');
const btnStart  = $('btnStart'),  btnStopAll = $('btnStopAll'), btnClear = $('btnClear');
const errorBanner = $('errorBanner');
const probThemEl = $('probThem'), probMeEl = $('probMe');

// ── State ─────────────────────────────────────────────────────
let wsThem = null, wsMe = null;
let timerThem = null, timerMe = null;
let cvsThem = null, cvsMe = null;
let ctxThem = null, ctxMe = null;
let lastLetterThem = null, lastLetterMe = null;
const txState = { them: '', me: '' };
let lastLogThem = '', lastLogMe = '';
let screenActive = false, camActive = false;

// ── Helper: show error ────────────────────────────────────────
function showError(msg) {
  errorBanner.style.display = 'block';
  errorBanner.textContent   = msg;
  setTimeout(() => { errorBanner.style.display = 'none'; }, 6000);
}

// ── Build probability bar grids ───────────────────────────────
function buildProb(container, prefix) {
  container.innerHTML = '';
  LABELS.forEach(l => {
    const col  = document.createElement('div'); col.className = 'pb-col';
    const bar  = document.createElement('div'); bar.className = 'pb-bar'; bar.id = `pb_${prefix}_${l}`; bar.style.height = '2px';
    const lbl  = document.createElement('div'); lbl.className = 'pb-lbl'; lbl.textContent = l;
    col.append(bar, lbl);
    container.appendChild(col);
  });
}
buildProb(probThemEl, 'T');
buildProb(probMeEl,   'M');

function updateProb(prefix, topLetter, topConf) {
  LABELS.forEach(l => {
    const bar = $(`pb_${prefix}_${l}`);
    if (!bar) return;
    if (l === topLetter) {
      bar.style.height = Math.max(8, Math.round(topConf * 28)) + 'px';
      bar.classList.add('top');
    } else {
      const cur = parseInt(bar.style.height) || 2;
      bar.style.height = Math.max(2, Math.round(cur * 0.55)) + 'px';
      bar.classList.remove('top');
    }
  });
}

// ── WebSocket factory ─────────────────────────────────────────
function makeWS(sid, onMsg) {
  const ws = new WebSocket(BACKEND + sid);
  ws.__sid = sid;
  ws.onmessage = e => { try { onMsg(JSON.parse(e.data)); } catch {} };
  ws.onerror   = () => showError('Backend connection failed — is the backend running on port 8000?');
  return ws;
}

// ── Inference handlers ────────────────────────────────────────
function handleThem({ type, letter, confidence: conf = 0, latency_ms, transcript }) {
  if (type !== 'inference') return;
  confThemFill.style.width = (conf * 100).toFixed(0) + '%';
  confThemPct.textContent  = (conf * 100).toFixed(0) + '%';
  latThem.textContent = latency_ms ?? '—';
  dotThem.classList.toggle('on', true);
  updateProb('T', letter, conf);
  if (letter !== lastLetterThem) {
    badgeThem.textContent = letter || '—';
    badgeThem.classList.remove('detected');
    void badgeThem.offsetWidth;
    if (letter) badgeThem.classList.add('detected');
    lastLetterThem = letter;
  }
  if (transcript !== undefined) updateTx('them', transcript);
}

function handleMe({ type, letter, confidence: conf = 0, latency_ms, transcript }) {
  if (type !== 'inference') return;
  confMeFill.style.width = (conf * 100).toFixed(0) + '%';
  confMePct.textContent  = (conf * 100).toFixed(0) + '%';
  latMe.textContent = latency_ms ?? '—';
  dotMe.classList.toggle('on', true);
  updateProb('M', letter, conf);
  if (letter !== lastLetterMe) {
    badgeMe.textContent = letter || '—';
    badgeMe.classList.remove('detected');
    void badgeMe.offsetWidth;
    if (letter) badgeMe.classList.add('detected');
    lastLetterMe = letter;
  }
  if (transcript !== undefined) updateTx('me', transcript);
}

// ── Transcript renderer ───────────────────────────────────────
function updateTx(who, newText) {
  const box  = who === 'them' ? txThem : txMe;
  const prev = txState[who];
  if (newText === prev) return;
  const added = newText.slice(prev.length);
  txState[who] = newText;
  if (!newText.trim()) { box.innerHTML = '<span class="tx-empty">–</span>'; return; }
  const oldSpan = document.createElement('span');
  oldSpan.textContent = newText.slice(0, -added.length || newText.length);
  box.innerHTML = '';
  box.appendChild(oldSpan);
  added.split('').forEach(ch => {
    const s = document.createElement('span'); s.className = 'lp'; s.textContent = ch;
    box.appendChild(s);
  });
  // Append to log on word boundary
  if (added.includes(' ') || added.length > 4) appendLog(who, newText.trim());
}

function appendLog(who, text) {
  if (who === 'them' && text === lastLogThem) return;
  if (who === 'me'   && text === lastLogMe)   return;
  if (who === 'them') lastLogThem = text; else lastLogMe = text;
  if (logBox.querySelector('.log-empty')) logBox.innerHTML = '';
  const line = document.createElement('div');
  line.innerHTML = `<span class="log-tag ${who === 'them' ? 'tag-them' : 'tag-me'}">${who === 'them' ? 'THEM' : 'ME'}</span><span class="${who === 'them' ? 'log-them' : 'log-me'}">${text}</span>`;
  logBox.appendChild(line);
  logBox.scrollTop = logBox.scrollHeight;
}

// ── Frame capture ─────────────────────────────────────────────
function startCapture(videoEl, cvsEl, ctxEl, wsFn, fps) {
  return setInterval(() => {
    const ws = wsFn();
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (!videoEl.srcObject || videoEl.readyState < 2) return;
    cvsEl.width  = videoEl.videoWidth  || 640;
    cvsEl.height = videoEl.videoHeight || 480;
    ctxEl.drawImage(videoEl, 0, 0);
    const b64 = cvsEl.toDataURL('image/jpeg', 0.65).split(',')[1];
    ws.send(JSON.stringify({ type: 'frame', session_id: ws.__sid, data: b64, timestamp: Date.now() }));
  }, 1000 / fps);
}

// ── Screen share (their stream) ───────────────────────────────
async function startScreen() {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { width: { ideal: 1280 }, frameRate: { max: 15 } },
      audio: false
    });
    videoThem.srcObject = stream;
    videoThem.style.display = 'block';
    phThem.style.display = 'none';
    lblThem.textContent = 'Screen: on';
    btnScreen.textContent = '✓ Sharing';
    btnScreen.classList.add('active');
    btnScreen.disabled = true;

    if (!cvsThem) { cvsThem = document.createElement('canvas'); ctxThem = cvsThem.getContext('2d'); }
    wsThem = makeWS(SID_THEM, handleThem);
    timerThem = startCapture(videoThem, cvsThem, ctxThem, () => wsThem, FPS);
    screenActive = true;

    stream.getVideoTracks()[0].addEventListener('ended', () => stopScreen());
  } catch (err) {
    const msg = err.name === 'NotAllowedError'
      ? 'Screen share was cancelled. Please try again and select your meeting window.'
      : `Screen capture error: ${err.message}`;
    showError(msg);
    btnScreen.textContent = 'Share Screen';
  }
}

function stopScreen() {
  clearInterval(timerThem);
  if (wsThem) { wsThem.close(); wsThem = null; }
  if (videoThem.srcObject) { videoThem.srcObject.getTracks().forEach(t => t.stop()); videoThem.srcObject = null; }
  videoThem.style.display = 'none'; phThem.style.display = 'flex';
  dotThem.classList.remove('on'); lblThem.textContent = 'Screen: off';
  btnScreen.textContent = 'Share Screen'; btnScreen.classList.remove('active'); btnScreen.disabled = false;
  screenActive = false;
}

// ── Camera (self stream) ──────────────────────────────────────
async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false
    });
    videoMe.srcObject = stream;
    videoMe.style.display = 'block';
    phMe.style.display = 'none';
    lblMe.textContent = 'Camera: on';
    btnCam.textContent = '✓ Camera On';
    btnCam.classList.add('active');
    btnCam.disabled = true;

    if (!cvsMe) { cvsMe = document.createElement('canvas'); ctxMe = cvsMe.getContext('2d'); }
    wsMe = makeWS(SID_ME, handleMe);
    timerMe = startCapture(videoMe, cvsMe, ctxMe, () => wsMe, FPS);
    camActive = true;
  } catch (err) {
    let msg = '';
    if (err.name === 'NotAllowedError') {
      msg = '❌ Camera access denied. To fix: click the camera icon in Chrome\'s address bar → Allow → reload this page.';
    } else if (err.name === 'NotFoundError') {
      msg = '❌ No camera found. Please connect a camera and try again.';
    } else if (err.name === 'NotReadableError') {
      msg = '❌ Camera is in use by another application. Please close it and try again.';
    } else {
      msg = `❌ Camera error (${err.name}): ${err.message}`;
    }
    showError(msg);
    phMe.querySelector('span:last-child').textContent = 'Camera access failed — see error above';
    btnCam.textContent = 'Enable Camera';
  }
}

function stopCamera() {
  clearInterval(timerMe);
  if (wsMe) { wsMe.close(); wsMe = null; }
  if (videoMe.srcObject) { videoMe.srcObject.getTracks().forEach(t => t.stop()); videoMe.srcObject = null; }
  videoMe.style.display = 'none'; phMe.style.display = 'flex';
  dotMe.classList.remove('on'); lblMe.textContent = 'Camera: off';
  btnCam.textContent = 'Enable Camera'; btnCam.classList.remove('active'); btnCam.disabled = false;
  camActive = false;
}

// ── Button wiring ─────────────────────────────────────────────
btnScreen.addEventListener('click', startScreen);
btnCam.addEventListener('click', startCamera);

btnStart.addEventListener('click', async () => {
  btnStart.disabled = true;
  btnStart.textContent = 'Starting…';
  await startScreen();
  await startCamera();
  btnStart.textContent = '▶ Start Both';
  btnStart.disabled = false;
  btnStopAll.disabled = false;
});

btnStopAll.addEventListener('click', () => {
  stopScreen(); stopCamera();
  btnStopAll.disabled = true;
});

btnClear.addEventListener('click', () => {
  [wsThem, wsMe].forEach(ws => {
    if (ws?.readyState === WebSocket.OPEN)
      ws.send(JSON.stringify({ type: 'control', action: 'clear_session' }));
  });
  txState.them = ''; txState.me = '';
  lastLetterThem = null; lastLetterMe = null;
  lastLogThem = ''; lastLogMe = '';
  txThem.innerHTML = '<span class="tx-empty">Cleared</span>';
  txMe.innerHTML   = '<span class="tx-empty">Cleared</span>';
  logBox.innerHTML = '<span class="log-empty">Cleared</span>';
  [badgeThem, badgeMe].forEach(b => { b.textContent = '—'; b.classList.remove('detected'); });
  [confThemFill, confMeFill].forEach(f => f.style.width = '0%');
  [confThemPct, confMePct].forEach(p => p.textContent = '0%');
  LABELS.forEach(l => {
    ['T','M'].forEach(p => {
      const b = $(`pb_${p}_${l}`);
      if (b) { b.style.height = '2px'; b.classList.remove('top'); }
    });
  });
});
