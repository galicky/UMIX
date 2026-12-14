const videosEl = document.getElementById("videos");
const channelsEl = document.getElementById("channels");
const countEl = document.getElementById("count");

const channels = [];
const MIN_WINDOWS = 1;
const MAX_WINDOWS = 9;
const DEFAULT_WINDOWS = 6;
const VIDEO_URL = "https://www.youtube.com/results?search_query=black+metal";

// msg — IPC-канал в player-preload.js, type — имя эффекта на той стороне
const FX_LEFT = [
  { msg: "effect", type: "gray", label: "BW", title: "Чёрно-белое" },
  { msg: "effect", type: "mirror", label: "⇄", title: "Зеркало" },
];
const FX_RIGHT = [
  { msg: "effect", type: "invert", label: "INV", title: "Инверсия", on: true },
  { msg: "effect", type: "sepia", label: "SEP", title: "Сепия" },
];
const AUDIO_FX = [
  { msg: "afx", type: "echo", label: "ECHO", title: "Эхо" },
  { msg: "afx", type: "reverb", label: "REV", title: "Реверберация" },
  { msg: "afx", type: "bass", label: "BASS", title: "Бас-буст" },
  { msg: "afx", type: "dist", label: "DIST", title: "Дисторшн" },
];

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
  ch.playBtn.textContent = ch.playing ? "⏸" : "▶";
  ch.playBtn.classList.toggle("on", ch.playing);
}

function setupMarquee(el, text) {
  el.classList.remove("mq");
  el.textContent = text;
  if (el.scrollWidth <= el.clientWidth + 1) return;
  el.classList.add("mq");
  const inner = document.createElement("span");
  inner.className = "mq-inner";
  const gap = "    ";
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

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function createFader({ kind, min, max, value, format }) {
  const input = createEl("input", "fader " + kind);
  input.type = "range";
  input.min = min;
  input.max = max;
  input.value = value;

  const label = createEl("div", "val", format(input.value));
  const group = createEl("div", "fadergroup");
  group.append(input, label);
  applyFill(input);

  return { input, label, group, format };
}

function createToggle(className, def) {
  const btn = createEl("button", className, def.label);
  btn.title = def.title;
  if (def.on) btn.classList.add("on");
  return { btn, msg: def.msg, type: def.type };
}

function createChannel(wv, index) {
  const strip = createEl("div", "strip");
  const name = createEl("div", "name", "YT " + (index + 1));

  const vol = createFader({
    kind: "vol",
    min: 0,
    max: 100,
    value: 100,
    format: (v) => "VOL " + v + "%",
  });
  const spd = createFader({
    kind: "spd",
    min: 25,
    max: 200,
    value: 25,
    format: (v) => "SPD " + formatSpeed(v / 100),
  });

  const fxLeft = FX_LEFT.map((def) => createToggle("fxbtn", def));
  const fxRight = FX_RIGHT.map((def) => createToggle("fxbtn", def));
  const audioFx = AUDIO_FX.map((def) => createToggle("afxbtn", def));
  const toggles = [...fxLeft, ...fxRight, ...audioFx];

  const fxL = createEl("div", "fx");
  fxL.append(...fxLeft.map((t) => t.btn));
  const fxR = createEl("div", "fx");
  fxR.append(...fxRight.map((t) => t.btn));
  const faders = createEl("div", "faders");
  faders.append(fxL, vol.group, spd.group, fxR);
  const afxRow = createEl("div", "afx");
  afxRow.append(...audioFx.map((t) => t.btn));

  const playBtn = createEl("button", "play", "▶");
  const muteBtn = createEl("button", "mute", "M");
  const btns = createEl("div", "btns");
  btns.append(playBtn, muteBtn);

  const tt = createEl("div", "tt", "—");

  strip.append(name, faders, afxRow, btns, tt);
  channelsEl.appendChild(strip);

  const ch = {
    strip,
    wv,
    playBtn,
    muted: false,
    playing: false,
    ready: false,
    lastTitle: null,
  };

  const sendSet = () => {
    if (!ch.ready) return;
    wv.send("set", {
      volume: vol.input.value / 100,
      speed: spd.input.value / 100,
      muted: ch.muted,
    });
  };

  const sendToggle = ({ btn, msg, type }) => {
    if (!ch.ready) return;
    wv.send(msg, { type, value: btn.classList.contains("on") });
  };

  for (const fader of [vol, spd]) {
    fader.input.addEventListener("input", () => {
      fader.label.textContent = fader.format(fader.input.value);
      applyFill(fader.input);
      sendSet();
    });
  }

  playBtn.addEventListener("click", () => {
    if (!ch.ready) return;
    wv.send("togglePlay");
  });

  muteBtn.addEventListener("click", () => {
    ch.muted = !ch.muted;
    muteBtn.classList.toggle("on", ch.muted);
    sendSet();
  });

  for (const toggle of toggles) {
    toggle.btn.addEventListener("click", () => {
      toggle.btn.classList.toggle("on");
      sendToggle(toggle);
    });
  }

  // Срабатывает и после перезагрузки страницы: preload стартует с настройками
  // по умолчанию, поэтому отправляем ему всё состояние канала заново.
  wv.addEventListener("dom-ready", () => {
    ch.ready = true;
    sendSet();
    toggles.forEach(sendToggle);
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
