// WebXR mode: the same tour in a headset browser (Quest Browser, Pico, Vision Pro, Android + Cardboard-style viewers).
// Hotspots become 3D markers; select with a controller trigger, a hand pinch, or by looking at a marker for 1.5 s.
import * as THREE from "three";
import { dir, DEG } from "./panorama.js";

const R_HOTSPOT = 4;      // metres
const R_PANEL = 2.2;
const DWELL = 1.5;        // seconds of gaze to select (only when there are no controllers)
const PANEL_W = 1.5, PANEL_H = 0.94, CW = 1200, CH = 752;

function canvasTexture(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { c, g: c.getContext("2d"), t };
}

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

function wrap(g, text, maxW) {
  const lines = [];
  for (const para of String(text).split(/\n+/)) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? line + " " + word : word;
      if (g.measureText(test).width > maxW && line) { lines.push(line); line = word; } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

const FONT_EN = '"DM Sans", system-ui, sans-serif', FONT_TE = '"Noto Sans Telugu", "Nirmala UI", sans-serif', FONT_HEAD = '"Archivo", "Arial Narrow", sans-serif';

export class XRMode {
  constructor(app) {
    this.app = app;
    this.group = new THREE.Group();
    this.targets = [];          // meshes that can be selected
    this.controllers = [];
    this.hover = new Map();     // controller -> hit
    this.gaze = { target: null, t: 0 };
    this.ray = new THREE.Raycaster();
    this.panel = null;
  }

  async enter() {
    const { renderer, scene } = this.app;
    await document.fonts?.ready;
    const session = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking"] });
    await renderer.xr.setSession(session);
    document.body.classList.add("is-xr");
    scene.add(this.group);
    this.setupControllers();
    this.buildReticle();
    this.rebuild();
    session.addEventListener("end", () => {
      document.body.classList.remove("is-xr");
      scene.remove(this.group);
      this.app.camera.position.set(0, 0, 0);
      this.app.audio.pause();
    });
  }

  setupControllers() {
    if (this.controllers.length) return;
    const { renderer, scene } = this.app;
    for (let i = 0; i < 2; i++) {
      const c = renderer.xr.getController(i);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
      line.scale.z = 5;
      line.visible = false;
      c.add(line);
      c.userData.line = line;
      c.addEventListener("connected", (e) => { c.userData.source = e.data; line.visible = e.data.targetRayMode === "tracked-pointer"; });
      c.addEventListener("disconnected", () => { c.userData.source = null; line.visible = false; });
      c.addEventListener("select", () => { const hit = this.hover.get(c) || this.pick(c); if (hit) this.activate(hit); });
      scene.add(c);
      this.controllers.push(c);
    }
  }

  buildReticle() {
    if (this.reticle) return;
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.018, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false }));
    const fill = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.03, 48, 1, Math.PI / 2, 0.0001), new THREE.MeshBasicMaterial({ color: 0xc8200d, depthTest: false }));
    ring.renderOrder = fill.renderOrder = 10;
    g.add(ring, fill);
    g.userData.fill = fill;
    this.reticle = g;
    this.group.add(g);
  }

  /** Rebuild markers for the current node. */
  rebuild() {
    if (!this.app.renderer.xr.isPresenting) return;
    for (const t of this.targets) { t.geometry.dispose(); t.material.map?.dispose(); t.material.dispose(); this.group.remove(t); }
    this.targets = [];
    if (this.panel) { this.group.remove(this.panel); this.panel = null; }
    const node = this.app.node;
    for (const link of node.links) {
      const target = this.app.nodes.get(link.target);
      if (!target) continue;
      const yaw = link.yaw + node.yawOffset;
      this.addMarker("link", link.label || target.title, yaw, link.pitch, () => this.app.goTo(link.target, { yaw, pitch: link.pitch }));
    }
    for (const ex of node.exhibits) {
      this.addMarker("exhibit", ex.title, ex.yaw + node.yawOffset, ex.pitch, () => {
        if (this.app.openExhibit === ex) this.app.closeCard(); else this.app.openExhibitById(ex.id);
      }, ex);
    }
    if (this.reticle) this.group.add(this.reticle);
    this.refresh();
  }

  addMarker(kind, label, yaw, pitch, onSelect, exhibit) {
    const { c, g, t } = canvasTexture(512, 400);
    const cx = 256, cy = 140;
    if (kind === "link") {
      g.lineWidth = 14; g.strokeStyle = "#fff"; g.fillStyle = "rgba(20,18,15,.45)";
      g.beginPath(); g.arc(cx, cy, 100, 0, Math.PI * 2); g.fill(); g.stroke();
      g.lineWidth = 18; g.lineCap = g.lineJoin = "round";
      g.beginPath(); g.moveTo(cx - 40, cy + 22); g.lineTo(cx, cy - 22); g.lineTo(cx + 40, cy + 22); g.stroke();
    } else {
      g.fillStyle = "#c8200d"; g.strokeStyle = "#fff"; g.lineWidth = 10;
      g.beginPath(); g.arc(cx, cy, 70, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = "#fff";
      g.beginPath(); g.arc(cx, cy - 28, 11, 0, Math.PI * 2); g.fill();
      roundRect(g, cx - 9, cy - 8, 18, 50, 4); g.fill();
    }
    g.font = `600 40px ${FONT_EN}`;
    const tw = Math.min(480, g.measureText(label).width + 48);
    g.fillStyle = "rgba(20,18,15,.85)";
    roundRect(g, cx - tw / 2, 270, tw, 64, 32); g.fill();
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(label, cx, 303, 440);
    t.needsUpdate = true;
    const size = kind === "link" ? 0.9 : 0.7;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size * c.height / c.width),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    mesh.position.copy(dir(yaw, pitch).multiplyScalar(R_HOTSPOT));
    mesh.lookAt(0, mesh.position.y, 0);
    // shift so the circle (not the label) sits on the hotspot direction
    const planeH = size * c.height / c.width;
    mesh.translateY((cy - c.height / 2) / c.height * planeH);
    mesh.userData = { onSelect, kind, exhibit };
    this.group.add(mesh);
    this.targets.push(mesh);
  }

  /** Redraw the info panel for the open exhibit (or remove it). */
  refresh() {
    if (!this.app.renderer.xr.isPresenting) return;
    const ex = this.app.openExhibit;
    if (!ex) { if (this.panel) { this.group.remove(this.panel); this.targets = this.targets.filter((t) => t !== this.panel); this.panel = null; } return; }
    if (!this.panel) {
      const { c, g, t } = canvasTexture(CW, CH);
      this.panel = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
      this.panel.userData = { canvas: c, g, t, kind: "panel" };
      this.group.add(this.panel);
      this.targets.push(this.panel);
    }
    if (this.panel.userData.exhibit !== ex) {
      const yaw = ex.yaw + this.app.node.yawOffset;
      const p = dir(yaw + 30, Math.min(10, ex.pitch) - 6).multiplyScalar(R_PANEL);
      this.panel.position.copy(p);
      this.panel.lookAt(0, p.y, 0);
      this.panel.userData.exhibit = ex;
    }
    this.drawPanel(ex);
  }

  drawPanel(ex) {
    const { g, t } = this.panel.userData;
    const app = this.app, te = app.lang === "te";
    g.clearRect(0, 0, CW, CH);
    g.fillStyle = "rgba(20,18,15,.92)";
    g.fillRect(0, 0, CW, CH);
    g.fillStyle = "#c8200d"; g.fillRect(0, 0, CW, 8);
    const pad = 56;
    g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
    g.font = `800 56px ${FONT_HEAD}`;
    g.fillText(ex.title, pad, pad + 56, CW - pad * 2);

    const body = te && ex.textTe ? ex.textTe : ex.text || "";
    const size = te && ex.textTe ? 38 : 36, lh = size * (te ? 1.75 : 1.55);
    g.font = `400 ${size}px ${te && ex.textTe ? FONT_TE : FONT_EN}`;
    g.fillStyle = "rgba(255,255,255,.88)";
    let lines = wrap(g, body, CW - pad * 2);
    if (te && !ex.textTe) lines.push("", app.t("noTelugu"));
    const maxLines = Math.floor((CH - 190 - 140) / lh);
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] += " …"; }
    lines.forEach((l, i) => {
      if (te && !ex.textTe && l === app.t("noTelugu")) g.font = `italic 400 28px ${FONT_TE}`;
      g.fillText(l, pad, 190 + i * lh);
    });

    // buttons
    const buttons = [];
    const by = CH - 110, bh = 72;
    let x = pad;
    const button = (id, label, w, on, font = FONT_EN) => {
      g.fillStyle = on ? "#fff" : "rgba(255,255,255,.1)";
      roundRect(g, x, by, w, bh, 36); g.fill();
      g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 2; g.stroke();
      g.fillStyle = on ? "#14120f" : "#fff"; g.font = `700 30px ${font}`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(label, x + w / 2, by + bh / 2 + 2);
      buttons.push({ id, x, y: by, w, h: bh });
      x += w + 16;
    };
    button("en", "English", 170, !te);
    button("te", "తెలుగు", 170, te, FONT_TE);
    const src = app.exhibitAudio(ex);
    if (src) {
      const playing = !app.audio.paused && app.audio.dataset.src === src;
      x += 16;
      g.fillStyle = "#c8200d"; g.fillRect(x, by, 230, bh);
      if (app.audio.duration && app.audio.dataset.src === src) {
        g.fillStyle = "rgba(255,255,255,.85)"; g.fillRect(x, by + bh - 6, 230 * app.audio.currentTime / app.audio.duration, 6);
      }
      g.fillStyle = "#fff"; g.font = `700 30px ${te ? FONT_TE : FONT_EN}`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText((playing ? "❚❚  " : "▶  ") + app.t(playing ? "pause" : "listen"), x + 115, by + bh / 2 + 2);
      buttons.push({ id: "audio", x, y: by, w: 230, h: bh, src });
    }
    // close
    const cxp = CW - pad - 36;
    g.fillStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.arc(cxp, by + bh / 2, 36, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#fff"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath();
    g.moveTo(cxp - 13, by + bh / 2 - 13); g.lineTo(cxp + 13, by + bh / 2 + 13); g.moveTo(cxp + 13, by + bh / 2 - 13); g.lineTo(cxp - 13, by + bh / 2 + 13); g.stroke();
    buttons.push({ id: "close", x: cxp - 40, y: by - 4, w: 80, h: 80 });
    this.panel.userData.buttons = buttons;
    t.needsUpdate = true;
  }

  pick(controller) {
    const m = controller.matrixWorld;
    this.ray.ray.origin.setFromMatrixPosition(m);
    this.ray.ray.direction.set(0, 0, -1).transformDirection(m);
    return this.hit();
  }

  hit() {
    const hits = this.ray.intersectObjects(this.targets, false);
    for (const h of hits) {
      if (h.object.userData.kind !== "panel") return h;
      const b = this.panelButton(h);
      return b ? h : { ...h, inert: true };    // the panel blocks markers behind it
    }
    return null;
  }

  panelButton(h) {
    const px = h.uv.x * CW, py = (1 - h.uv.y) * CH;
    return h.object.userData.buttons?.find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  }

  activate(h) {
    if (h.inert || this.app.busy) return;
    if (h.object.userData.kind !== "panel") { h.object.userData.onSelect(); return; }
    const b = this.panelButton(h);
    if (!b) return;
    if (b.id === "en" || b.id === "te") this.app.setLang(b.id);
    if (b.id === "audio") this.app.toggleAudio(b.src);
    if (b.id === "close") this.app.closeCard();
  }

  update(dt) {
    if (!this.reticle) return;
    let anyPointer = false;
    for (const t of this.targets) if (t.userData.kind !== "panel") t.scale.setScalar(1);
    for (const c of this.controllers) {
      const src = c.userData.source;
      if (!src || src.targetRayMode !== "tracked-pointer") { this.hover.delete(c); continue; }
      anyPointer = true;
      const h = this.pick(c);
      this.hover.set(c, h);
      c.userData.line.scale.z = h ? h.distance : 5;
      if (h && !h.inert && h.object.userData.kind !== "panel") h.object.scale.setScalar(1.15);
    }

    // gaze + dwell when nobody has a pointer (e.g. phone-in-a-viewer, or controllers asleep)
    const cam = this.app.renderer.xr.getCamera();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    this.reticle.visible = !anyPointer;
    if (anyPointer) { this.gaze = { target: null, t: 0 }; return; }
    this.reticle.position.copy(cam.position).addScaledVector(fwd, 1.2);
    this.reticle.lookAt(cam.position);
    this.ray.ray.origin.copy(cam.position);
    this.ray.ray.direction.copy(fwd);
    const h = this.hit();
    const key = h && !h.inert ? (h.object.userData.kind === "panel" ? this.panelButton(h) : h.object) : null;
    if (key && (key === this.gaze.target || (key.id && key.id === this.gaze.target?.id))) this.gaze.t += dt;
    else this.gaze = { target: key, t: 0 };
    if (h && !h.inert && h.object.userData.kind !== "panel") h.object.scale.setScalar(1.15);
    const k = key ? Math.min(1, this.gaze.t / DWELL) : 0;
    const fill = this.reticle.userData.fill;
    fill.geometry.dispose();
    fill.geometry = new THREE.RingGeometry(0.02, 0.03, 48, 1, Math.PI / 2, Math.max(0.0001, k * Math.PI * 2));
    if (key && this.gaze.t >= DWELL) { this.gaze.t = -1e9; this.activate(h); }
  }
}
