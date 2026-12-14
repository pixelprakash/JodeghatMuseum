// Jodeghat Museum 360° walkthrough for the web.
// Reads the same tour.json as the Unity Quest app (copied into ./tour/ by tools/sync-tour.mjs).
import * as THREE from "three";
import { PanoramaSphere, dir, yawPitch, DEG } from "./panorama.js";
import { STRINGS } from "./i18n.js";
import { XRMode } from "./xr.js";

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const TOUR_BASE = new URL(params.get("tour") || document.body.dataset.tour || "tour/", location.href).href;
const EXIT_HREF = params.get("exit") ?? document.body.dataset.exitHref ?? "";
const KIOSK = params.has("kiosk");
const AUTHOR = params.has("author");
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const COARSE = matchMedia("(pointer: coarse)").matches;
const HOTSPOT_R = 10;

// ---------------------------------------------------------------- state
const app = {
  tour: null, manifest: { panoramas: {}, images: {}, audio: {} }, nodes: new Map(),
  node: null, lang: localStorage.getItem("jodeghat.lang") === "te" ? "te" : "en",
  lon: 0, lat: 0, zoom: 1, busy: false, openExhibit: null,
  t: (k) => STRINGS[app.lang][k] ?? STRINGS.en[k] ?? k,
};

// ---------------------------------------------------------------- three.js
const canvas = $("#canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local");
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 200);
camera.rotation.order = "YXZ";
const sphere = new PanoramaSphere(renderer);
scene.add(sphere.mesh);
Object.assign(app, { renderer, scene, camera, sphere });

function baseFov() { return innerWidth < innerHeight ? 82 : 70; }
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = THREE.MathUtils.clamp(baseFov() / app.zoom, 30, 100);
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

// ---------------------------------------------------------------- data + textures
const url = (rel) => new URL(rel, TOUR_BASE).href;
const textures = new Map();   // panorama key -> Promise<Texture>

function panoramaUrl(key) {
  const e = app.manifest.panoramas[key];
  if (!e) return url(key + ".jpg");
  const target = Math.min(sphere.maxSize, COARSE ? 4096 : 8192);
  if (!e.variants || !e.width || e.width <= target) return url(e.src);
  const sizes = Object.keys(e.variants).map(Number).sort((a, b) => b - a);
  const fit = sizes.find((s) => s <= target) ?? sizes[sizes.length - 1];
  return url(e.variants[fit]);
}

function texture(node) {
  if (!textures.has(node.panorama)) {
    const p = sphere.load(panoramaUrl(node.panorama));
    p.catch(() => textures.delete(node.panorama));
    textures.set(node.panorama, p);
  }
  return textures.get(node.panorama);
}

// keep the current node and its neighbours in memory, drop the rest
function preloadAndEvict(node) {
  const keep = new Set([node.panorama]);
  for (const l of node.links) { const n = app.nodes.get(l.target); if (n) { keep.add(n.panorama); texture(n).catch(() => {}); } }
  for (const [key, p] of textures) {
    if (keep.has(key) || textures.size <= 8) continue;
    textures.delete(key);
    p.then((t) => setTimeout(() => t.dispose(), 1500), () => {});
  }
}

async function loadTour() {
  const [tour, manifest] = await Promise.all([
    fetch(url("tour.json")).then((r) => { if (!r.ok) throw new Error(`tour.json: ${r.status}`); return r.json(); }),
    fetch(url("manifest.json")).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  app.tour = tour;
  if (manifest) app.manifest = manifest;
  for (const n of tour.nodes) {
    n.links ??= []; n.exhibits ??= []; n.yawOffset ??= 0;
    app.nodes.set(n.id, n);
  }
}

// ---------------------------------------------------------------- language
function setLang(lang) {
  app.lang = lang;
  localStorage.setItem("jodeghat.lang", lang);
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = app.t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-label]").forEach((el) => el.setAttribute("aria-label", app.t(el.dataset.i18nLabel)));
  document.querySelectorAll(".lang-opt, .welcome__lang button").forEach((el) => el.classList.toggle("is-on", el.dataset.l === lang));
  $("#btn-enter").textContent = app.t(app.tour && !$("#btn-enter").disabled ? "enter" : "loading");
  if (app.openExhibit) renderCard(app.openExhibit, false);
  renderMap();
  xr.refresh();
}
$("#btn-lang").addEventListener("click", () => setLang(app.lang === "en" ? "te" : "en"));
document.querySelectorAll(".welcome__lang button").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.l)));

// ---------------------------------------------------------------- hotspots (DOM, for screens)
const layer = $("#hotspots");
let hotspotEls = [];
const ICON_LINK = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14l6-6 6 6"/></svg>`;
const ICON_INFO = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="6" r="2.2"/><rect x="10" y="10" width="4" height="10" rx="1.2"/></svg>`;

function buildHotspots(node) {
  layer.replaceChildren();
  hotspotEls = [];
  for (const link of node.links) {
    const target = app.nodes.get(link.target);
    if (!target) continue;
    const label = link.label || target.title;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "hs hs--link";
    el.setAttribute("aria-label", `${app.t("goTo")}: ${label}`);
    el.innerHTML = `<span class="hs__mark">${ICON_LINK}</span><span class="hs__label"></span>`;
    el.querySelector(".hs__label").textContent = label;
    el.querySelector(".hs__label").lang = "en";
    el.addEventListener("click", () => goTo(link.target, { yaw: link.yaw + node.yawOffset, pitch: link.pitch }));
    hotspotEls.push({ el, pos: dir(link.yaw + node.yawOffset, link.pitch).multiplyScalar(HOTSPOT_R), half: 28 });
  }
  for (const ex of node.exhibits) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "hs hs--exhibit";
    el.dataset.id = ex.id;
    el.setAttribute("aria-label", ex.title);
    el.innerHTML = `<span class="hs__mark">${ICON_INFO}</span><span class="hs__label"></span>`;
    el.querySelector(".hs__label").textContent = ex.title;
    el.querySelector(".hs__label").lang = "en";
    el.addEventListener("click", () => (app.openExhibit === ex ? closeCard() : openExhibit(ex, true)));
    hotspotEls.push({ el, pos: dir(ex.yaw + node.yawOffset, ex.pitch).multiplyScalar(HOTSPOT_R), half: 20 });
  }
  for (const h of hotspotEls) {
    h.el.addEventListener("pointerdown", (e) => e.stopPropagation());
    layer.append(h.el);
  }
}

const _v = new THREE.Vector3();
function updateHotspots() {
  const w = innerWidth, h = innerHeight, small = w <= 640;
  for (const hs of hotspotEls) {
    _v.copy(hs.pos).project(camera);
    const visible = _v.z < 1 && Math.abs(_v.x) < 1.3 && Math.abs(_v.y) < 1.3;
    if (!visible) { if (hs.shown !== false) { hs.el.style.visibility = "hidden"; hs.shown = false; } continue; }
    if (hs.shown !== true) { hs.el.style.visibility = ""; hs.shown = true; }
    const x = (_v.x + 1) / 2 * w, y = (1 - _v.y) / 2 * h;
    const half = small ? hs.half - 3 : hs.half;
    hs.el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y - half).toFixed(1)}px, 0) translateX(-50%)`;
  }
}

// ---------------------------------------------------------------- exhibit card + audio
const card = $("#card"), audio = new Audio();
audio.preload = "none";
const listenBtn = $("#card-listen");

function exhibitAudio(ex) {
  const key = app.lang === "te" ? ex.audioTe : ex.audioEn;
  if (!key) return null;
  return url(app.manifest.audio[key] || key + ".mp3");
}

function renderCard(ex, fresh) {
  const te = app.lang === "te";
  $("#card-title").textContent = ex.title;
  $("#card-title").lang = "en";        // titles are English-only in tour.json for now
  const body = $("#card-body");
  body.replaceChildren();
  body.lang = "en";
  if (te && ex.textImageTe && app.manifest.images[ex.textImageTe]) {
    const img = new Image();
    img.src = url(app.manifest.images[ex.textImageTe]);
    img.alt = ex.textTe || ex.title;
    body.append(img);
    body.lang = "te";
  } else if (te && ex.textTe) {
    body.lang = "te";
    for (const para of ex.textTe.split(/\n\s*\n/)) body.append(Object.assign(document.createElement("p"), { textContent: para }));
  } else {
    for (const para of (ex.text || "").split(/\n\s*\n/)) body.append(Object.assign(document.createElement("p"), { textContent: para }));
    if (te) body.append(Object.assign(document.createElement("p"), { className: "card__note", textContent: app.t("noTelugu"), lang: "te" }));
  }
  const src = exhibitAudio(ex);
  if (fresh || audio.dataset.src !== (src || "")) stopAudio();
  listenBtn.hidden = !src;
  listenBtn.dataset.src = src || "";
}

function openExhibit(ex, turn) {
  app.openExhibit = ex;
  card.hidden = false;
  renderCard(ex, true);
  layer.querySelectorAll(".hs--exhibit").forEach((el) => el.classList.toggle("is-open", el.dataset.id === ex.id));
  if (turn && !REDUCED && !app.motion) turnTo(ex.yaw + app.node.yawOffset, ex.pitch, 700);
  xr.refresh();
}

function closeCard() {
  app.openExhibit = null;
  card.hidden = true;
  stopAudio();
  layer.querySelectorAll(".hs--exhibit.is-open").forEach((el) => el.classList.remove("is-open"));
  xr.refresh();
}
$("#card-close").addEventListener("click", closeCard);

function toggleAudio(src) {
  if (!src) return;
  if (audio.dataset.src === src && !audio.paused) { audio.pause(); return; }
  if (audio.dataset.src !== src) { audio.src = src; audio.dataset.src = src; }
  audio.play().catch(() => {});
}
function stopAudio() { audio.pause(); if (audio.dataset.src) audio.currentTime = 0; syncAudioUi(); }
function syncAudioUi() {
  const playing = !audio.paused && audio.dataset.src === listenBtn.dataset.src;
  listenBtn.classList.toggle("is-playing", playing);
  listenBtn.querySelector("[data-i18n]").textContent = app.t(playing ? "pause" : "listen");
  const p = audio.duration ? audio.currentTime / audio.duration : 0;
  $("#card-progress").style.width = audio.dataset.src === listenBtn.dataset.src ? `${p * 100}%` : "0";
  xr.refresh();
}
["play", "pause", "ended", "timeupdate"].forEach((e) => audio.addEventListener(e, syncAudioUi));
listenBtn.addEventListener("click", () => toggleAudio(listenBtn.dataset.src));
Object.assign(app, { openExhibitById: (id) => openExhibit(app.node.exhibits.find((e) => e.id === id), false), closeCard, toggleAudio, exhibitAudio, audio, setLang });

// ---------------------------------------------------------------- map
function renderMap() {
  if (!app.tour) return;
  const area = $("#map-area");
  area.replaceChildren();
  const pos = (n) => [6 + n.mapX * 88, 6 + (1 - n.mapY) * 88];
  if (app.tour.mapImage && app.manifest.images[app.tour.mapImage]) area.style.backgroundImage = `url("${url(app.manifest.images[app.tour.mapImage])}")`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  const seen = new Set();
  for (const n of app.tour.nodes) for (const l of n.links) {
    const m = app.nodes.get(l.target), key = [n.id, l.target].sort().join("|");
    if (!m || seen.has(key)) continue;
    seen.add(key);
    const [x1, y1] = pos(n), [x2, y2] = pos(m);
    const line = document.createElementNS(svg.namespaceURI, "line");
    Object.entries({ x1, y1, x2, y2 }).forEach(([k, v]) => line.setAttribute(k, v));
    svg.append(line);
  }
  area.append(svg);
  for (const n of app.tour.nodes) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "map__node" + (n === app.node ? " is-here" : "");
    const [x, y] = pos(n);
    b.style.left = x + "%"; b.style.top = y + "%";
    b.innerHTML = `<span class="map__dot"></span><span class="map__name"></span>`;
    b.querySelector(".map__name").textContent = n.title;
    b.querySelector(".map__name").lang = "en";
    if (n === app.node) b.setAttribute("aria-current", "location");
    b.addEventListener("click", () => { closeMap(); if (n !== app.node) goTo(n.id); });
    area.append(b);
  }
}
const mapEl = $("#map");
function openMap() { renderMap(); mapEl.hidden = false; (mapEl.querySelector(".is-here") || $("#map-close")).focus(); }
function closeMap() { mapEl.hidden = true; }
$("#btn-map").addEventListener("click", openMap);
$("#map-close").addEventListener("click", closeMap);
mapEl.addEventListener("click", (e) => { if (e.target === mapEl) closeMap(); });

// ---------------------------------------------------------------- navigation
async function showNode(node, { fade = 600 } = {}) {
  const tex = await texture(node);
  app.node = node;
  closeCard();
  buildHotspots(node);
  hotspotEls.forEach((h) => (h.shown = undefined));
  if (fade) await sphere.fadeTo(tex, node.yawOffset, fade); else sphere.set(tex, node.yawOffset);
  $("#place").textContent = node.title;
  $("#place").lang = "en";
  document.title = `${node.title} · ${app.tour.title} · DIC, IIT Hyderabad`;
  history.replaceState(null, "", "#" + encodeURIComponent(node.id));
  if (!mapEl.hidden) renderMap();
  preloadAndEvict(node);
  xr.rebuild();
}

/** Walk to a node: turn toward the doorway and zoom in while the next image loads, then cross-fade. */
async function goTo(id, toward) {
  const node = app.nodes.get(id);
  if (!node || app.busy) return;
  app.busy = true;
  try {
    const loading = texture(node);
    if (toward && !REDUCED && !renderer.xr.isPresenting) {
      const turn = app.motion ? Promise.resolve() : turnTo(toward.yaw, Math.max(-10, Math.min(10, toward.pitch * .4)), 450);
      await Promise.all([turn, animate(450, (k) => setZoom(app.zoomBase * (1 + 0.35 * k)))]);
    }
    await loading;
    const walk = toward && !REDUCED && !renderer.xr.isPresenting;
    const from = app.zoom;
    await Promise.all([showNode(node, { fade: REDUCED ? 250 : 550 }), walk ? animate(550, (k) => setZoom(from + (app.zoomBase - from) * k)) : null]);
  } catch (err) {
    console.error(err);
    toast(app.t("loadError"));
    setZoom(app.zoomBase);
  } finally {
    app.busy = false;
  }
}
app.goTo = goTo;

// ---------------------------------------------------------------- look controls
app.zoomBase = 1;
function setZoom(z) { app.zoom = THREE.MathUtils.clamp(z, 0.8, 2.6); resize(); }
function animate(ms, fn) {
  const t0 = performance.now();
  return new Promise((res) => {
    const step = () => { const k = Math.min(1, (performance.now() - t0) / ms); fn(k * k * (3 - 2 * k)); k < 1 ? requestAnimationFrame(step) : res(); };
    step();
  });
}
function turnTo(yaw, pitch, ms) {
  const lon0 = app.lon, lat0 = app.lat;
  let d = ((yaw - lon0) % 360 + 540) % 360 - 180;
  app.vel = { x: 0, y: 0 };
  return animate(ms, (k) => { app.lon = lon0 + d * k; app.lat = lat0 + (pitch - lat0) * k; });
}

const pointers = new Map();
let drag = null, pinch = null;
app.vel = { x: 0, y: 0 };
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { drag = { x: e.clientX, y: e.clientY, t: performance.now() }; app.vel = { x: 0, y: 0 }; canvas.classList.add("is-dragging"); }
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: app.zoomBase }; drag = null; }
  bumpIdle();
});
canvas.addEventListener("pointermove", (e) => {
  app.mouse = { x: e.clientX, y: e.clientY };
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    app.zoomBase = THREE.MathUtils.clamp(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, 0.8, 2.6);
    setZoom(app.zoomBase);
    return;
  }
  if (!drag) return;
  const k = camera.fov / innerHeight;          // degrees per pixel: the picture follows the finger
  const dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
  const now = performance.now(), dt = Math.max(1, now - drag.t);
  if (app.motion) app.motionOffset += dx; else app.lon -= dx;
  if (!app.motion) app.lat = THREE.MathUtils.clamp(app.lat + dy, -85, 85);
  app.vel = { x: -dx / dt * 16, y: dy / dt * 16 };
  drag = { x: e.clientX, y: e.clientY, t: now };
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 0) { drag = null; canvas.classList.remove("is-dragging"); if (REDUCED) app.vel = { x: 0, y: 0 }; }
};
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("wheel", (e) => { e.preventDefault(); app.zoomBase = THREE.MathUtils.clamp(app.zoomBase * Math.exp(-e.deltaY * 0.0015), 0.8, 2.6); setZoom(app.zoomBase); bumpIdle(); }, { passive: false });

const keys = new Set();
addEventListener("keydown", (e) => {
  bumpIdle();
  if (e.target.closest?.("input, textarea")) return;
  if (e.key === "Escape") { if (!mapEl.hidden) closeMap(); else if (app.openExhibit) closeCard(); return; }
  if (!$("#welcome").hidden) return;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key) && !e.target.closest?.("button, a")) { keys.add(e.key); e.preventDefault(); }
  if (e.key === "m" || e.key === "M") mapEl.hidden ? openMap() : closeMap();
  if (e.key === "+" || e.key === "=") { app.zoomBase *= 1.15; setZoom(app.zoomBase); }
  if (e.key === "-") { app.zoomBase /= 1.15; setZoom(app.zoomBase); }
  if (e.key === "p" || e.key === "P") copyYawPitch();
});
addEventListener("keyup", (e) => keys.delete(e.key));

// ---------------------------------------------------------------- phone motion sensor
const q = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), euler = new THREE.Euler();
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), zee = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0), q0 = new THREE.Quaternion();
let orient = null;
function onOrient(e) { if (e.alpha != null) orient = e; }
function deviceQuaternion(e, out) {
  const angle = (window.screen.orientation?.angle ?? window.orientation ?? 0) * DEG;
  euler.set(e.beta * DEG, e.alpha * DEG, -e.gamma * DEG, "YXZ");
  out.setFromEuler(euler).multiply(q1).multiply(q0.setFromAxisAngle(zee, -angle));
  return out;
}
async function toggleMotion() {
  if (app.motion) { app.motion = false; removeEventListener("deviceorientation", onOrient); $("#btn-motion").setAttribute("aria-pressed", "false"); return; }
  try {
    if (typeof DeviceOrientationEvent.requestPermission === "function" && (await DeviceOrientationEvent.requestPermission()) !== "granted") throw new Error("denied");
  } catch { toast(app.t("motionDenied")); return; }
  addEventListener("deviceorientation", onOrient);
  app.motion = true; app.motionOffset = null;
  $("#btn-motion").setAttribute("aria-pressed", "true");
}
$("#btn-motion").addEventListener("click", toggleMotion);
if ("DeviceOrientationEvent" in window && COARSE) $("#btn-motion").hidden = false;

// ---------------------------------------------------------------- misc UI
let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 3200); }

if (document.fullscreenEnabled) {
  $("#btn-fullscreen").addEventListener("click", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {})));
} else $("#btn-fullscreen").hidden = true;

if (EXIT_HREF || window.parent !== window) {
  const exit = $("#btn-exit");
  exit.hidden = false;
  exit.href = EXIT_HREF || "#";
  exit.addEventListener("click", (e) => {
    if (window.parent !== window) { e.preventDefault(); window.parent.postMessage({ type: "jodeghat:exit" }, "*"); }
  });
}

// ---------------------------------------------------------------- authoring helper (P key, or ?author)
const ray = new THREE.Raycaster();
function pointerYawPitch() {
  const m = app.mouse || { x: innerWidth / 2, y: innerHeight / 2 };
  ray.setFromCamera(new THREE.Vector2(m.x / innerWidth * 2 - 1, -(m.y / innerHeight) * 2 + 1), camera);
  const { yaw, pitch } = yawPitch(ray.ray.direction);
  const local = ((yaw - (app.node?.yawOffset || 0)) % 360 + 540) % 360 - 180;   // image yaw, as tour.json wants it
  return { yaw: +local.toFixed(1), pitch: +pitch.toFixed(1) };
}
function copyYawPitch() {
  const { yaw, pitch } = pointerYawPitch();
  const text = `"yaw": ${yaw}, "pitch": ${pitch}`;
  console.log(`[Jodeghat] node '${app.node?.id}': ${text}`);
  navigator.clipboard?.writeText(text).catch(() => {});
  toast(`${app.node?.id}: ${text}  (${app.t("copied")})`);
}
if (AUTHOR) $("#author").hidden = false;

// ---------------------------------------------------------------- kiosk: back to the start after 2 min idle
let idleTimer;
function bumpIdle() {
  if (!KIOSK) return;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    closeMap(); closeCard();
    const start = app.nodes.get(app.tour.startNode);
    if (start && app.node !== start) showNode(start, { fade: 800 });
    app.lon = 0; app.lat = 0; app.zoomBase = 1; setZoom(1);
    $("#welcome").hidden = false; $("#welcome").classList.remove("is-leaving");
  }, 120000);
}
["pointerdown", "touchstart"].forEach((e) => addEventListener(e, bumpIdle, { passive: true }));

// ---------------------------------------------------------------- frame loop
const timer = new THREE.Timer();
const xr = new XRMode(app);
function frame() {
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  if (renderer.xr.isPresenting) { xr.update(dt); renderer.render(scene, camera); return; }

  // keyboard + inertia
  const kspeed = 70 * dt / app.zoom;
  if (keys.has("ArrowLeft")) app.lon -= kspeed;
  if (keys.has("ArrowRight")) app.lon += kspeed;
  if (keys.has("ArrowUp")) app.lat += kspeed;
  if (keys.has("ArrowDown")) app.lat -= kspeed;
  if (!drag && !pinch && (Math.abs(app.vel.x) > 0.001 || Math.abs(app.vel.y) > 0.001)) {
    if (app.motion) app.motionOffset -= app.vel.x; else { app.lon += app.vel.x; app.lat += app.vel.y; }
    app.vel.x *= 0.92; app.vel.y *= 0.92;
  }
  app.lat = THREE.MathUtils.clamp(app.lat, -85, 85);

  if (app.motion && orient) {
    deviceQuaternion(orient, q);
    const facing = yawPitch(new THREE.Vector3(0, 0, -1).applyQuaternion(q));
    if (app.motionOffset == null) app.motionOffset = app.lon - facing.yaw;  // keep looking where we were
    camera.quaternion.copy(qYaw.setFromAxisAngle(up, -app.motionOffset * DEG)).multiply(q);
    const now = yawPitch(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion));
    app.lon = now.yaw; app.lat = now.pitch;
  } else {
    camera.rotation.set(app.lat * DEG, -app.lon * DEG, 0);
  }
  camera.updateMatrixWorld();
  updateHotspots();
  if (AUTHOR && app.node) {
    const p = pointerYawPitch();
    $("#author").textContent = `node   ${app.node.id}\nyaw    ${p.yaw}\npitch  ${p.pitch}\nP = copy`;
  }
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- start
async function start() {
  setLang(app.lang);
  try {
    await loadTour();
  } catch (err) {
    console.error(err);
    const e = $("#welcome-error"); e.hidden = false; e.textContent = `${app.t("loadError")} (${err.message})`;
    return;
  }
  $("#welcome-title").textContent = app.tour.title || "Jodeghat Museum";
  $("#welcome-title").lang = "en";
  const fromHash = app.nodes.get(decodeURIComponent(location.hash.slice(1)));
  const first = fromHash || app.nodes.get(app.tour.startNode) || app.tour.nodes[0];
  try {
    await showNode(first, { fade: 0 });
  } catch (err) {
    console.error(err);
    const e = $("#welcome-error"); e.hidden = false; e.textContent = app.t("loadError");
  }
  renderer.setAnimationLoop(frame);
  const enter = $("#btn-enter");
  enter.disabled = false;
  enter.textContent = app.t("enter");
  enter.addEventListener("click", () => {
    const w = $("#welcome");
    w.classList.add("is-leaving");
    setTimeout(() => { w.hidden = true; }, 600);
    bumpIdle();
    if (AUTHOR) toast("Author mode: point and press P to copy yaw/pitch");
  });
  if (navigator.xr?.isSessionSupported) {
    navigator.xr.isSessionSupported("immersive-vr").then((ok) => {
      if (!ok) return;
      const b = $("#btn-vr"); b.hidden = false;
      b.addEventListener("click", () => { $("#welcome").hidden = true; xr.enter().catch((err) => { console.error(err); toast(String(err.message || err)); }); });
    }).catch(() => {});
  }
}
start();

// exposed for debugging and tests
window.jodeghat = app;
