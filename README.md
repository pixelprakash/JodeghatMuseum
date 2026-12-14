# Jodeghat Museum: virtual walkthrough

A 360° walkthrough of the Jodeghat Museum, made by DIC, IIT Hyderabad for the Jodeghat festival.
Two front-ends share one set of tour data:

| Folder | What |
|---|---|
| `unity/` | Immersive VR app for **Meta Quest** (Unity, OpenXR). See [unity/README.md](unity/README.md). |
| `web/` | Browser version (three.js). |
| `docs/` | [Capture checklist](docs/CAPTURE_CHECKLIST.md) for the Insta360 shoot. |
| `tools/` | `make_placeholders.py` regenerates labelled placeholder panoramas. |

## Shared tour data (single source of truth)

`unity/Assets/Jodeghat/Resources/` holds `tour.json`, `Panoramas/*.jpg`, `Audio/`, `Maps/`.
Unity needs them inside `Resources/`; the web build reads the same files from there. Edit them once.

`tour.json` conventions: 2:1 equirect panoramas; **yaw 0 = image centre, positive = right;
pitch 0 = horizon, positive = up**; `yawOffset` rotates a node's panorama and hotspots;
asset paths are relative to `Resources/` without extension. Schema: `unity/Assets/Jodeghat/Scripts/TourData.cs`.

Media is stored as plain git files (no LFS). Export panoramas at 4096×2048 JPG (~3–5 MB) and audio as MP3/OGG to keep the repo light.
