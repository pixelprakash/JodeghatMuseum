// Equirectangular panorama on a sphere around the viewer, with a cross-fade between two images.
// Same mapping as the Unity shader (Jodeghat/EquirectSkybox):
//   yaw 0 = image centre = straight ahead (-Z here, +Z in Unity), positive yaw = to the right,
//   pitch 0 = horizon, positive = up. node.yawOffset rotates the image (and its hotspots).
import * as THREE from "three";

export const DEG = Math.PI / 180;

/** Unit vector for a world yaw/pitch in degrees. */
export function dir(yawDeg, pitchDeg, out = new THREE.Vector3()) {
  const y = yawDeg * DEG, p = pitchDeg * DEG;
  return out.set(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
}

/** World yaw/pitch in degrees for a direction. */
export function yawPitch(v) {
  const n = v.clone().normalize();
  return { yaw: Math.atan2(n.x, -n.z) / DEG, pitch: Math.asin(THREE.MathUtils.clamp(n.y, -1, 1)) / DEG };
}

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uA;
  uniform sampler2D uB;
  uniform float uYawA;
  uniform float uYawB;
  uniform float uMix;
  uniform float uExposure;
  uniform float uHasB;
  varying vec3 vDir;
  const float PI = 3.141592653589793;

  // Seam-free equirect lookup: pick the u parameterisation whose screen-space derivative is
  // small, so mipmapping doesn't draw a line where u wraps from 1 to 0.
  vec3 pano(sampler2D t, vec3 d, float yawOff) {
    float u = 0.5 + (atan(d.x, -d.z) - yawOff) / (2.0 * PI);
    float v = 0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI;   // image row 0 = top (texture not flipped)
    float u1 = fract(u);
    float u2 = fract(u + 0.5) - 0.5;
    vec2 dx1 = dFdx(vec2(u1, v)), dy1 = dFdy(vec2(u1, v));
    vec2 dx2 = dFdx(vec2(u2, v)), dy2 = dFdy(vec2(u2, v));
    bool second = abs(dx2.x) + abs(dy2.x) < abs(dx1.x) + abs(dy1.x);
    vec2 gx = second ? dx2 : dx1;
    vec2 gy = second ? dy2 : dy1;
    return textureGrad(t, vec2(u1, v), gx, gy).rgb;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 c = pano(uA, d, uYawA);
    if (uHasB > 0.5) c = mix(c, pano(uB, d, uYawB), uMix);
    gl_FragColor = vec4(c * uExposure, 1.0);
  }`;

export class PanoramaSphere {
  constructor(renderer) {
    this.renderer = renderer;
    const blank = new THREE.DataTexture(new Uint8Array([20, 18, 15, 255]), 1, 1);
    blank.needsUpdate = true;
    this.material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader,
      uniforms: {
        uA: { value: blank }, uB: { value: blank }, uYawA: { value: 0 }, uYawB: { value: 0 },
        uMix: { value: 0 }, uExposure: { value: 1 }, uHasB: { value: 0 },
      },
      side: THREE.BackSide, depthWrite: false, depthTest: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), this.material);
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.maxSize = Math.min(renderer.capabilities.maxTextureSize, 8192);
  }

  /** Show a texture immediately. */
  set(texture, yawOffsetDeg) {
    const u = this.material.uniforms;
    u.uA.value = texture; u.uYawA.value = yawOffsetDeg * DEG; u.uMix.value = 0; u.uHasB.value = 0;
  }

  /** Cross-fade to a texture over `ms`. Resolves when done. */
  fadeTo(texture, yawOffsetDeg, ms = 600) {
    const u = this.material.uniforms;
    if (ms <= 0) { this.set(texture, yawOffsetDeg); return Promise.resolve(); }
    u.uB.value = texture; u.uYawB.value = yawOffsetDeg * DEG; u.uHasB.value = 1; u.uMix.value = 0;
    const t0 = performance.now();
    return new Promise((resolve) => {
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        u.uMix.value = k * k * (3 - 2 * k);
        if (k < 1) { this._raf = requestAnimationFrame(step); return; }
        this.set(texture, yawOffsetDeg);
        resolve();
      };
      cancelAnimationFrame(this._raf);
      step();
    });
  }

  /** Load an image URL into a GPU texture, downscaling if the device can't hold it. */
  async load(url) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.src = url;
    await img.decode();
    let source = img;
    if (img.naturalWidth > this.maxSize) {
      const c = document.createElement("canvas");
      c.width = this.maxSize; c.height = this.maxSize / 2;
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, c.width, c.height);
      source = c;
    }
    const tex = new THREE.Texture(source);
    tex.flipY = false;                       // shader reads row 0 as the top
    tex.colorSpace = THREE.NoColorSpace;     // pass sRGB pixels straight through
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    this.renderer.initTexture(tex);          // upload now, not on the first frame it shows
    return tex;
  }
}
