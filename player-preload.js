const { ipcRenderer } = require("electron");

const state = { volume: 1, speed: 0.25, muted: false };
let titleOverlay = null;
let cleanBtn = null;
let browsing = false;
let lastPath = "";

function getVideo() {
  const main = document.querySelector("#movie_player video");
  if (main) return main;
  if (location.pathname === "/watch") return document.querySelector("video");
  return null;
}

function getTitle() {
  return (document.title || "").replace(/\s*-\s*YouTube\s*$/, "").trim();
}

function apply(v) {
  if (!v) return;
  v.playbackRate = state.speed;
  if (ensureAudio(v)) {
    masterGain.gain.value = state.muted ? 0 : state.volume;
  } else {
    v.volume = state.volume;
    v.muted = state.muted;
  }
}

const effects = { gray: false, mirror: false, invert: true, sepia: false };

function rand(a, b) {
  return a + Math.random() * (b - a);
}

let glitchActive = false;
let glitch = {};

function applyEffects(v) {
  if (!v) return;
  const parts = [];
  if (effects.gray) parts.push("grayscale(1)");
  if (effects.invert) parts.push("invert(1)");
  if (effects.sepia) parts.push("sepia(1)");
  let transform = effects.mirror ? "scaleX(-1)" : "";
  if (glitchActive) {
    const g = glitch;
    if (g.hue) parts.push("hue-rotate(" + g.hue + "deg)");
    if (g.sat) parts.push("saturate(" + g.sat + ")");
    if (g.con) parts.push("contrast(" + g.con + ")");
    if (g.blur) parts.push("blur(" + g.blur + "px)");
    if (g.inv) parts.push("invert(1)");
    const tx = g.tx || 0,
      ty = g.ty || 0,
      sx = g.sx || 1,
      sy = g.sy || 1,
      sk = g.sk || 0;
    if (tx || ty || sx !== 1 || sy !== 1 || sk) {
      transform += " translate(" + tx + "px," + ty + "px) scale(" + sx + "," + sy + ") skew(" + sk + "deg)";
    }
  }
  v.style.filter = parts.join(" ");
  v.style.transform = transform;
}

function makeGlitch() {
  const kinds = [
    () => ({ tx: rand(-45, 45), ty: rand(-18, 18), sx: rand(1, 1.14), sy: rand(1, 1.12), sk: rand(-6, 6), hue: rand(-360, 360), dur: rand(200, 500) }),
    () => ({ inv: true, hue: rand(-360, 360), sat: rand(3, 8), con: rand(1.5, 3), dur: rand(200, 450) }),
    () => ({ blur: rand(2, 7), con: rand(2, 5), sat: rand(3, 6), hue: rand(-200, 200), dur: rand(180, 450) }),
    () => ({ tx: rand(-60, 60), sk: rand(-8, 8), hue: rand(-250, 250), con: rand(1.5, 3.5), dur: rand(180, 450) }),
    () => ({ con: rand(2, 4), sat: rand(0, 0.25), hue: rand(-180, 180), dur: rand(150, 350) }),
  ];
  return kinds[Math.floor(Math.random() * kinds.length)]();
}

function triggerGlitch() {
  const v = getVideo();
  if (!v || !document.documentElement.classList.contains("grid-minimal")) return;
  glitch = makeGlitch();
  glitchActive = true;
  applyEffects(v);
  const dur = glitch.dur || 200;
  setTimeout(() => {
    glitchActive = false;
    applyEffects(getVideo());
  }, dur);
}

function scheduleGlitch() {
  setTimeout(() => {
    triggerGlitch();
    if (Math.random() < 0.5) {
      const n = Math.floor(rand(1, 3));
      for (let i = 0; i < n; i++) {
        setTimeout(triggerGlitch, rand(150, 500) * (i + 1));
      }
    }
    scheduleGlitch();
  }, rand(10000, 15000));
}

let audioCtx = null;
let inputBus = null;
let masterGain = null;
let activeSource = null;
// createMediaElementSource можно вызвать для элемента только один раз
const mediaSources = new WeakMap();
const fxNodes = {};
const routed = new Set();
const audioFx = { echo: false, reverb: false, bass: false, dist: false };

function makeImpulse(ctx, duration, decay) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * duration);
  const buf = ctx.createBuffer(2, len, rate);
  for (let c = 0; c < 2; c++) {
    const data = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

function makeDistortionCurve(amount) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(amount * x) / Math.tanh(amount);
  }
  return curve;
}

function buildAudioGraph() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const input = ctx.createGain();
  const master = ctx.createGain();
  master.gain.value = state.muted ? 0 : state.volume;
  input.connect(master);
  master.connect(ctx.destination);

  const echoDelay = ctx.createDelay(2);
  echoDelay.delayTime.value = 0.3;
  const echoFb = ctx.createGain();
  echoFb.gain.value = 0.4;
  echoDelay.connect(echoFb);
  echoFb.connect(echoDelay);

  const convolver = ctx.createConvolver();
  convolver.buffer = makeImpulse(ctx, 2.5, 3);

  const bassF = ctx.createBiquadFilter();
  bassF.type = "lowshelf";
  bassF.frequency.value = 180;
  bassF.gain.value = 18;

  const shaper = ctx.createWaveShaper();
  shaper.curve = makeDistortionCurve(30);

  fxNodes.echo = echoDelay;
  fxNodes.reverb = convolver;
  fxNodes.bass = bassF;
  fxNodes.dist = shaper;

  audioCtx = ctx;
  inputBus = input;
  masterGain = master;
  for (const type in audioFx) routeFx(type);
}

// Эффект подключён к графу только пока включён — иначе он зря грузит процессор
// (особенно свёртка реверберации, по одной на каждое окно).
function routeFx(type) {
  const node = fxNodes[type];
  if (!node || audioFx[type] === routed.has(type)) return;
  if (audioFx[type]) {
    inputBus.connect(node);
    node.connect(masterGain);
    routed.add(type);
  } else {
    inputBus.disconnect(node);
    node.disconnect(masterGain);
    routed.delete(type);
  }
}

// Заводит звук видео в аудиограф. false — управлять громкостью самого элемента.
function ensureAudio(v) {
  if (!v) return false;
  try {
    if (!masterGain) buildAudioGraph();
    let source = mediaSources.get(v);
    if (!source) {
      source = audioCtx.createMediaElementSource(v);
      mediaSources.set(v, source);
    }
    if (source !== activeSource) {
      if (activeSource) activeSource.disconnect();
      source.connect(inputBus);
      activeSource = source;
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return true;
  } catch (e) {
    console.error("[grid] audio graph failed", e);
    return false;
  }
}

function setAudioFx(type, on) {
  if (!(type in audioFx)) return;
  audioFx[type] = !!on;
  routeFx(type);
}

function injectStyle() {
  if (document.getElementById("grid-style")) return;
  const css = [
    "html.grid-clean ytd-masthead,html.grid-clean #masthead,html.grid-clean #masthead-container,html.grid-clean #header,html.grid-clean #frosted-glass,html.grid-clean ytd-searchbox,html.grid-clean #search,html.grid-clean #searchbox,html.grid-clean ytd-feed-filter-chip-bar-renderer,html.grid-clean #chips-wrapper,html.grid-clean #chips,html.grid-clean ytd-guide-renderer,html.grid-clean ytd-mini-guide-renderer,html.grid-clean #guide,html.grid-clean #guide-wrapper,html.grid-clean #scrim,html.grid-clean tp-yt-app-drawer{display:none!important}",
    "html.grid-clean #content,html.grid-clean ytd-page-manager,html.grid-clean #page-manager{margin-top:0!important;padding-top:0!important}",
    "html.grid-minimal, html.grid-minimal body{background:#000!important}",
    "html.grid-minimal body{overflow:hidden!important}",
    "html.grid-minimal video{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;object-fit:contain!important;background:#000!important;z-index:2147483000!important}",
    "html.grid-minimal .ytp-chrome-bottom,html.grid-minimal .ytp-chrome-top,html.grid-minimal .ytp-gradient-bottom,html.grid-minimal .ytp-gradient-top,html.grid-minimal .ytp-ce-element,html.grid-minimal .ytp-pause-overlay,html.grid-minimal .ytp-endscreen-content{display:none!important}",
    "html.grid-minimal ytd-masthead,html.grid-minimal #masthead,html.grid-minimal ytd-guide-renderer,html.grid-minimal #guide,html.grid-minimal ytd-mini-guide-renderer,html.grid-minimal #secondary,html.grid-minimal #below,html.grid-minimal #related,html.grid-minimal #comments{display:none!important}",
    "#grid-title-overlay{position:fixed!important;left:12px!important;top:10px!important;max-width:calc(100vw - 56px)!important;z-index:2147483600!important;color:#fff!important;font:600 13px/1.3 system-ui,sans-serif!important;background:rgba(0,0,0,.55)!important;padding:6px 10px!important;border-radius:6px!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;pointer-events:none!important}",
    "#grid-clean-btn{position:fixed!important;right:12px!important;top:10px!important;z-index:2147483600!important;width:30px!important;height:30px!important;border-radius:50%!important;background:rgba(0,0,0,.55)!important;border:1px solid rgba(255,255,255,.35)!important;color:#fff!important;font-size:15px!important;line-height:28px!important;text-align:center!important;cursor:pointer!important;pointer-events:auto!important}",
  ].join("\n");
  const s = document.createElement("style");
  s.id = "grid-style";
  s.textContent = css;
  document.documentElement.appendChild(s);
}

function ensureOverlay() {
  if (!titleOverlay) {
    titleOverlay = document.createElement("div");
    titleOverlay.id = "grid-title-overlay";
    document.documentElement.appendChild(titleOverlay);
  }
  return titleOverlay;
}

function ensureCleanBtn() {
  if (!cleanBtn) {
    cleanBtn = document.createElement("button");
    cleanBtn.id = "grid-clean-btn";
    cleanBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      browsing = !browsing;
      sync();
    });
    document.documentElement.appendChild(cleanBtn);
  }
  return cleanBtn;
}

function updateCleanBtn() {
  if (!cleanBtn) return;
  cleanBtn.textContent = browsing ? "\u2715" : "\uD83D\uDD0D";
  cleanBtn.title = browsing ? "Скрыть YouTube" : "Показать поиск";
}

function updateOverlay() {
  if (!titleOverlay) return;
  const t = getTitle();
  titleOverlay.textContent = t;
  titleOverlay.style.display = t ? "" : "none";
}

function enableSeek(v) {
  if (v.__gridSeek) return;
  v.__gridSeek = true;
  v.addEventListener(
    "click",
    (e) => {
      if (!document.documentElement.classList.contains("grid-minimal")) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (!v.duration || !isFinite(v.duration)) return;
      const rect = v.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      v.currentTime = ratio * v.duration;
    },
    true
  );
}

function bind(v) {
  apply(v);
  applyEffects(v);
  v.addEventListener("play", () => {
    apply(v);
    applyEffects(v);
  });
  v.addEventListener("loadedmetadata", () => {
    apply(v);
    applyEffects(v);
  });
  for (const type of ["play", "playing", "pause", "ended", "emptied"]) {
    v.addEventListener(type, sendState);
  }
}

function sync() {
  const p = location.pathname;
  if (lastPath && p !== lastPath && p === "/watch") {
    browsing = false;
  }
  lastPath = p;

  const v = getVideo();
  const isWatch = p === "/watch";
  const minimal = !browsing && isWatch && !!v;

  document.documentElement.classList.toggle("grid-clean", !browsing);
  document.documentElement.classList.toggle("grid-minimal", minimal);

  if (minimal) {
    ensureOverlay();
    enableSeek(v);
    updateOverlay();
  } else if (titleOverlay) {
    titleOverlay.style.display = "none";
  }
  updateCleanBtn();
}

function setupDom() {
  injectStyle();
  ensureCleanBtn();
  const initial = getVideo();
  if (initial) {
    initial.__gridBound = true;
    bind(initial);
  }
  const mo = new MutationObserver(() => {
    const v = getVideo();
    if (v && !v.__gridBound) {
      v.__gridBound = true;
      bind(v);
    }
    sync();
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
  const tEl = document.querySelector("title");
  if (tEl) {
    new MutationObserver(updateOverlay).observe(tEl, { childList: true });
  }
  sync();
  scheduleGlitch();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setupDom);
} else {
  setupDom();
}

ipcRenderer.on("set", (_e, s) => {
  if (!s) return;
  if (typeof s.volume === "number") state.volume = s.volume;
  if (typeof s.speed === "number") state.speed = s.speed;
  if (typeof s.muted === "boolean") state.muted = s.muted;
  apply(getVideo());
});

ipcRenderer.on("effect", (_e, e) => {
  if (!e) return;
  if (e.type in effects) effects[e.type] = !!e.value;
  applyEffects(getVideo());
});

ipcRenderer.on("afx", (_e, e) => {
  if (!e) return;
  ensureAudio(getVideo());
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  setAudioFx(e.type, e.value);
});

ipcRenderer.on("togglePlay", () => {
  const v = getVideo();
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  if (v) {
    if (v.paused) v.play();
    else v.pause();
  }
});

function sendState() {
  const v = getVideo();
  ipcRenderer.sendToHost("state", {
    title: getTitle(),
    playing: !!(v && !v.paused && !v.ended),
  });
}

// по таймеру — ради названия: оно меняется без событий видео
setInterval(sendState, 2000);
