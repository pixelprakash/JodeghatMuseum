# Jodeghat Museum: web walkthrough (three.js + WebXR)

The browser version of the Jodeghat Museum 360° walkthrough, built for DIC, IIT Hyderabad, and styled after
the Gond Virtual Museum on the DIC site. It runs on desktop, phones and tablets, and in headset browsers
(Quest Browser and others) through WebXR.

It reads **the same tour data as the Unity Quest app**: `unity/Assets/Jodeghat/Resources/`
(`tour.json`, `Panoramas/`, `Audio/`, `Maps/`). Nothing is duplicated in git. At build time
`tools/sync-tour.mjs` copies that folder into `web/tour/` (git-ignored) and writes `tour/manifest.json`.

## Run it locally

```bash
cd web
npm install          # optional: installs sharp, which makes 4096/2048 copies of big panoramas
npm run dev          # syncs the tour data, then serves http://localhost:5173/
```

Useful URLs:

| URL | What it does |
|---|---|
| `/#hall` | Opens at a node (any node id). The hash follows you as you walk. |
| `/?author` | Shows yaw/pitch under the mouse. Press **P** to copy `"yaw": …, "pitch": …` for `tour.json`. P works without `?author` too. |
| `/?kiosk` | Festival mode: after 2 minutes idle it goes back to the start node and shows the welcome screen. |
| `/?exit=https://dic-site.vercel.app/` | Shows an Exit button that goes there. |

## Deploy on Vercel

New Project → import `pixelprakash/JodeghatMuseum` → **Root Directory: `web`**.
`vercel.json` sets the build command (`npm run build`, which runs the sync) and serves the folder as static files.
Keep "Include source files outside of the Root Directory" switched on (Vercel's default), because the build reads `../unity/...`.

To show it inside the DIC site like the Gond museum, open it in a full-screen `<iframe>`; the Exit button then posts
`{ type: "jodeghat:exit" }` to the parent page so the site can close its modal.

## Controls

| | Desktop | Phone / tablet | Headset (WebXR) |
|---|---|---|---|
| Look around | Drag, or arrow keys | Drag, or tap **Motion** to use the gyroscope | Turn your head |
| Zoom | Mouse wheel, + / − | Pinch | |
| Walk to the next room | Click a white ring | Tap a white ring | Point and pull the trigger, pinch, or look at it for 1.5 s |
| Read and listen to an exhibit | Click a red marker | Tap a red marker | Same as walking; the panel has English, Telugu, Listen and Close |
| Map | **Map** button or **M** | Map button | |
| Language | EN / తెలుగు | EN / తెలుగు | On the exhibit panel |

## How it maps tour.json

Same conventions as the Unity app (`Scripts/TourData.cs`):

* Panoramas are 2:1 equirectangular. **yaw 0 = image centre, positive = right; pitch 0 = horizon, positive = up.**
* `yawOffset` rotates a node's panorama together with its hotspots.
* `panorama`, `audioEn`, `audioTe`, `textImageTe` and `mapImage` are Resources paths without extensions.
  The sync script finds the real file (`.jpg/.png/.webp`, `.mp3/.m4a/.ogg/.wav`).
* `mapX`, `mapY` place nodes on the map (0..1, 0 = bottom).
* Telugu: the browser shapes Telugu correctly, so `textTe` is shown as real text (Noto Sans Telugu).
  `textImageTe` is used if set. If an exhibit has no Telugu yet, the English text is shown with a short note.

If you need a new field, add it on both sides (Unity `TourData.cs` and here).

## Files

```
index.html          page shell, DIC look (Archivo / DM Sans / Noto Sans Telugu, DIC red, glass pills)
src/main.js         tour loading, look controls, hotspots, exhibit card, audio, map, motion sensor, kiosk, author mode
src/panorama.js     equirect sphere shader (seam-free mipmaps) with cross-fade; yaw/pitch helpers
src/xr.js           WebXR: 3D markers, controller rays, gaze dwell, exhibit panel drawn on a canvas
src/i18n.js         interface strings in English and Telugu (Telugu needs a native speaker's check)
src/style.css
vendor/three/       three.js r187 (MIT), no build step or bundler needed
tools/sync-tour.mjs copies the shared tour data into tour/
tools/serve.mjs     tiny static server for local testing
```

## Panorama sizes

Desktop loads up to 8192 px wide, phones up to 4096 (and never more than the GPU's limit). With `sharp`
installed, the sync script writes 4096 and 2048 copies of anything bigger, so phones download a few MB per room,
not 20. Neighbouring rooms are preloaded; far ones are released.
