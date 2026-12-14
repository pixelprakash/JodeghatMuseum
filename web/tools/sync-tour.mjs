#!/usr/bin/env node
// Copies the shared tour data into ./tour/ for the web viewer, at build time.
//
// The Unity project's Resources folder is the single source of truth (tour.json +
// Panoramas/, Audio/, Maps/...). Nothing under web/tour/ is committed: Vercel runs this
// script as its build step (see package.json / vercel.json), and so does `npm run dev`.
//
// It copies tour.json and every file it references, and writes tour/manifest.json, which maps
// each extension-less Resources path used in tour.json ("Panoramas/hall") to the real file.
// If `sharp` is installed (it is an optionalDependency), panoramas wider than 4096 px also
// get 4096- and 2048-wide copies so phones don't download 8K images.
//
// Usage: node tools/sync-tour.mjs [path/to/Resources]
//   or   TOUR_SRC=path/to/Resources node tools/sync-tour.mjs
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CANDIDATES = [
  process.argv[2],
  process.env.TOUR_SRC,
  "../unity/Assets/Jodeghat/Resources",       // the JodeghatMuseum repo layout
  "../jodeghat-vr/Assets/Jodeghat/Resources", // the starter project layout
].filter(Boolean).map((p) => path.resolve(WEB, p));
const OUT = path.join(WEB, "tour");
const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp"];
const AUDIO_EXT = [".mp3", ".m4a", ".ogg", ".wav"];
const SIZES = [4096, 2048];

let sharp = null;
try { sharp = (await import("sharp")).default; } catch { /* optional */ }

const exists = (p) => fs.stat(p).then((s) => s, () => null);
const problems = [];

let SRC = null;
for (const c of CANDIDATES) if (await exists(path.join(c, "tour.json"))) { SRC = c; break; }
if (!SRC) {
  console.error("tour.json not found. Looked in:\n  " + CANDIDATES.join("\n  "));
  process.exit(1);
}

async function find(resPath, exts) {
  for (const ext of exts) {
    const p = path.join(SRC, resPath + ext);
    if (await exists(p)) return p;
  }
  problems.push(`missing file for "${resPath}" (tried ${exts.join(", ")})`);
  return null;
}

async function copy(p) {
  const rel = path.relative(SRC, p).split(path.sep).join("/");
  const dst = path.join(OUT, rel);
  await fs.mkdir(path.dirname(dst), { recursive: true });
  const [a, b] = [await exists(p), await exists(dst)];
  if (!b || b.size !== a.size || b.mtimeMs < a.mtimeMs) await fs.copyFile(p, dst);
  return rel;
}

async function panorama(resPath) {
  const p = await find(resPath, IMAGE_EXT);
  if (!p) return null;
  const entry = { src: await copy(p) };
  if (sharp) {
    const { width, height } = await sharp(p).metadata();
    entry.width = width;
    if (Math.abs(width - 2 * height) > 2) problems.push(`${entry.src} is ${width}x${height}, not 2:1 equirectangular`);
    for (const size of SIZES) {
      if (width <= size) continue;
      const rel = entry.src.replace(/\.[^.]+$/, `.${size}.jpg`);
      const dst = path.join(OUT, rel);
      const d = await exists(dst);
      if (!d || d.mtimeMs < (await exists(p)).mtimeMs) {
        await sharp(p).resize(size, size / 2).jpeg({ quality: 84, mozjpeg: true }).toFile(dst);
      }
      (entry.variants ??= {})[size] = rel;
    }
  }
  return entry;
}

const tour = JSON.parse(await fs.readFile(path.join(SRC, "tour.json"), "utf8"));
await fs.mkdir(OUT, { recursive: true });
await fs.copyFile(path.join(SRC, "tour.json"), path.join(OUT, "tour.json"));

const manifest = { panoramas: {}, images: {}, audio: {} };
const ids = new Set(tour.nodes.map((n) => n.id));
if (!ids.has(tour.startNode)) problems.push(`startNode "${tour.startNode}" is not a node id`);
if (tour.mapImage) {
  const p = await find(tour.mapImage, IMAGE_EXT);
  if (p) manifest.images[tour.mapImage] = await copy(p);
}
for (const n of tour.nodes) {
  if (n.panorama && !manifest.panoramas[n.panorama]) {
    const e = await panorama(n.panorama);
    if (e) manifest.panoramas[n.panorama] = e;
  }
  for (const l of n.links ?? []) if (!ids.has(l.target)) problems.push(`node "${n.id}" links to unknown node "${l.target}"`);
  for (const ex of n.exhibits ?? []) {
    if (ex.textImageTe) {
      const p = await find(ex.textImageTe, IMAGE_EXT);
      if (p) manifest.images[ex.textImageTe] = await copy(p);
    }
    for (const key of ["audioEn", "audioTe"]) {
      if (!ex[key]) continue;
      const p = await find(ex[key], AUDIO_EXT);
      if (p) manifest.audio[ex[key]] = await copy(p);
    }
  }
}
await fs.writeFile(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));

console.log(`Synced ${tour.nodes.length} nodes, ${Object.keys(manifest.panoramas).length} panoramas, ` +
  `${Object.keys(manifest.audio).length} audio, ${Object.keys(manifest.images).length} images\n  from ${SRC}\n  to   ${OUT}`);
if (!sharp) console.log("Note: sharp not installed, so no downscaled panoramas were made (npm install).");
for (const m of problems) console.warn("WARNING:", m);
