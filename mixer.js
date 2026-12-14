const videosEl = document.getElementById("videos");
const channelsEl = document.getElementById("channels");
const countEl = document.getElementById("count");

const channels = [];
const MIN_WINDOWS = 1;
const MAX_WINDOWS = 9;
const DEFAULT_WINDOWS = 6;
const VIDEO_URL = "https://www.youtube.com/results?search_query=black+metal";

function applyFill(el) {
  const min = parseFloat(el.min);
  const max = parseFloat(el.max);
  const pct = ((el.value - min) / (max - min)) * 100;
  el.style.setProperty("--fill", pct + "%");
}

function formatSpeed(v) {
  return parseFloat(v.toFixed(2)) + "x";
}

function setPlayState(ch) {
  ch.playBtn.textContent = ch.playing ? "\u23F8" : "\u25B6";
  ch.playBtn.classList.toggle("on", ch.playing);
}

function setupMarquee(el, text) {
  el.classList.remove("mq");
  el.textContent = text;
  if (el.scrollWidth <= el.clientWidth + 1) return;
  el.classList.add("mq");
  const inner = document.createElement("span");
  inner.className = "mq-inner";
  const gap = "\u00A0\u00A0\u00A0\u00A0";
  inner.textContent = text + gap + text + gap;
  inner.style.setProperty("--dur", Math.max(5, text.length * 0.14) + "s");
  el.textContent = "";
  el.appendChild(inner);
}

function createWebview() {
  const wv = document.createElement("webview");
  wv.setAttribute("src", VIDEO_URL);
  wv.setAttribute("preload", "./player-preload.js");
  videosEl.appendChild(wv);
  return wv;
}

function createChannel(wv, index) {
  const strip = document.createElement("div");
  strip.className = "strip";

  const name = document.createElement("div");
  name.className = "name";
  name.textContent = "YT " + (index + 1);

  const volFader = document.createElement("input");
  volFader.type = "range";
  volFader.min = "0";
  volFader.max = "100";
  volFader.value = "100";
  volFader.className = "fader vol";

  const vLabel = document.createElement("div");
  vLabel.className = "val";
  vLabel.textContent = "VOL 100%";

  const volGroup = document.createElement("div");
  volGroup.className = "fadergroup";
  volGroup.append(volFader, vLabel);

  const speedFader = document.createElement("input");
  speedFader.type = "range";
  speedFader.min = "25";
  speedFader.max = "200";
  speedFader.value = "25";
  speedFader.className = "fader spd";

  const sLabel = document.createElement("div");
  sLabel.className = "val";
  sLabel.textContent = "SPD 0.25x";

  const spdGroup = document.createElement("div");
  spdGroup.className = "fadergroup";
  spdGroup.append(speedFader, sLabel);

  const fxL = document.createElement("div");
  fxL.className = "fx";
  const bwBtn = document.createElement("button");
  bwBtn.className = "fxbtn";
  bwBtn.textContent = "BW";
  bwBtn.title = "Чёрно-белое";
  const mirrorBtn = document.createElement("button");
  mirrorBtn.className = "fxbtn";
  mirrorBtn.textContent = "\u21C4";
  mirrorBtn.title = "Зеркало";
  fxL.append(bwBtn, mirrorBtn);

  const fxR = document.createElement("div");
  fxR.className = "fx";
  const invBtn = document.createElement("button");
  invBtn.className = "fxbtn";
  invBtn.textContent = "INV";
  invBtn.title = "Инверсия";
  const sepBtn = document.createElement("button");
  sepBtn.className = "fxbtn";
  sepBtn.textContent = "SEP";
  sepBtn.title = "Сепия";
  invBtn.classList.add("on");
  fxR.append(invBtn, sepBtn);

  const faders = document.createElement("div");
  faders.className = "faders";
  faders.append(fxL, volGroup, spdGroup, fxR);

  const afxRow = document.createElement("div");
  afxRow.className = "afx";
  const echoBtn = document.createElement("button");
  echoBtn.className = "afxbtn";
  echoBtn.textContent = "ECHO";
  echoBtn.title = "Эхо";
  const revBtn = document.createElement("button");
  revBtn.className = "afxbtn";
  revBtn.textContent = "REV";
  revBtn.title = "Реверберация";
  const bassBtn = document.createElement("button");
  bassBtn.className = "afxbtn";
  bassBtn.textContent = "BASS";
  bassBtn.title = "Бас-буст";
  const distBtn = document.createElement("button");
  distBtn.className = "afxbtn";
  distBtn.textContent = "DIST";
  distBtn.title = "Дисторшн";
  afxRow.append(echoBtn, revBtn, bassBtn, distBtn);

  const btns = document.createElement("div");
  btns.className = "btns";

  const playBtn = document.createElement("button");
  playBtn.className = "play";
  playBtn.textContent = "\u25B6";

  const muteBtn = document.createElement("button");
  muteBtn.className = "mute";
  muteBtn.textContent = "M";

  btns.append(playBtn, muteBtn);

  const tt = document.createElement("div");
  tt.className = "tt";
  tt.textContent = "—";

  strip.append(name, faders, afxRow, btns, tt);
  channelsEl.appendChild(strip);

  const ch = {
    strip,
    wv,
    volFader,
    speedFader,
    vLabel,
    sLabel,
    playBtn,
    muteBtn,
    muted: false,
    playing: false,
    ready: false,
    lastTitle: null,
    titleEl: tt,
  };

  const sendSet = () => {
    if (!ch.ready) return;
    wv.send("set", {
      volume: ch.volFader.value / 100,
      speed: ch.speedFader.value / 100,
      muted: ch.muted,
    });
  };

  volFader.addEventListener("input", () => {
    vLabel.textContent = "VOL " + volFader.value + "%";
    applyFill(volFader);
    sendSet();
  });

  speedFader.addEventListener("input", () => {
    sLabel.textContent = "SPD " + formatSpeed(speedFader.value / 100);
    applyFill(speedFader);
    sendSet();
  });

  playBtn.addEventListener("click", () => {
    if (!ch.ready) return;
    wv.send("togglePlay");
  });

  muteBtn.addEventListener("click", () => {
    ch.muted = !ch.muted;
    muteBtn.classList.toggle("on", ch.muted);
    sendSet();
  });

  const fxDefs = [
    ["gray", bwBtn],
    ["mirror", mirrorBtn],
    ["invert", invBtn],
    ["sepia", sepBtn],
  ];
  for (const [type, btn] of fxDefs) {
    btn.addEventListener("click", () => {
      btn.classList.toggle("on");
      const on = btn.classList.contains("on");
      if (ch.ready) wv.send("effect", { type, value: on });
    });
  }

  const afxDefs = [
    ["echo", echoBtn],
    ["reverb", revBtn],
    ["bass", bassBtn],
    ["dist", distBtn],
  ];
  for (const [type, btn] of afxDefs) {
    btn.addEventListener("click", () => {
      btn.classList.toggle("on");
      const on = btn.classList.contains("on");
      if (ch.ready) wv.send("afx", { type, value: on });
    });
  }

  wv.addEventListener("dom-ready", () => {
    ch.ready = true;
    sendSet();
  });

  wv.addEventListener("ipc-message", (e) => {
    if (e.channel === "state") {
      const st = e.args[0];
      if (!st) return;
      const playing = !!st.playing;
      if (playing !== ch.playing) {
        ch.playing = playing;
        setPlayState(ch);
        tt.classList.toggle("live", playing);
      }
      const title = st.title || "—";
      if (title !== ch.lastTitle) {
        ch.lastTitle = title;
        setupMarquee(tt, title);
      }
    }
  });

  applyFill(volFader);
  applyFill(speedFader);
  channels.push(ch);
  return ch;
}

function updateGrid() {
  const n = channels.length;
  const cols = n < 3 ? n : 3;
  const next = "repeat(" + cols + ", 1fr)";
  if (videosEl.style.gridTemplateColumns !== next) {
    videosEl.style.gridTemplateColumns = next;
  }
}

function updateCount() {
  countEl.textContent = channels.length;
  updateGrid();
}

function addWindow() {
  if (channels.length >= MAX_WINDOWS) return;
  const wv = createWebview();
  createChannel(wv, channels.length);
  updateCount();
}

function removeWindow() {
  if (channels.length <= MIN_WINDOWS) return;
  const ch = channels.pop();
  ch.wv.remove();
  ch.strip.remove();
  updateCount();
}

function init() {
  for (let i = 0; i < DEFAULT_WINDOWS; i++) addWindow();

  document.getElementById("plus").addEventListener("click", addWindow);
  document.getElementById("minus").addEventListener("click", removeWindow);
  document.getElementById("quit").addEventListener("click", () => window.app.quit());
  document.getElementById("reload").addEventListener("click", () => window.app.reload());
}

init();
