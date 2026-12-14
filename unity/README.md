# Jodeghat Museum VR walkthrough: Unity (Meta Quest)

360° photo walkthrough of the Jodeghat Museum for Meta Quest, built in Unity.
One scene; the panorama (skybox) is swapped per node, hotspots are generated from `tour.json`.

## What's in here

```
Assets/Jodeghat/
  Scripts/      TourManager (graph, fades, async load + neighbour preload + eviction),
                PanoramaSkybox, HotspotLayer, Hotspot, TourPointer (ray + trigger, or gaze dwell),
                InfoPanel (EN/TE text + audio), MapMenu, StaffReset, EditorMouseLook, UIFactory, TourData
  Shaders/      EquirectSkybox (yaw offset + fade), UnlitColor (UI/hotspots)
  Editor/       PanoramaImportSettings (auto ASTC/no-mips for Resources/Panoramas),
                TourSceneBuilder (menu: Jodeghat > Set Up Tour In Open Scene / Validate tour.json)
  Resources/    tour.json, Panoramas/*.jpg (placeholders), Audio/, Maps/
../tools/make_placeholders.py   regenerates labelled placeholder panoramas from tour.json
../docs/CAPTURE_CHECKLIST.md for the shoot day
```

## Setup (first time, ~20 min)

1. **Create a project shell**: Unity Hub → New project → Unity 6 LTS (or 2022.3 LTS) → **Universal 3D** (URP),
   in any temp folder. Install the **Android Build Support** module (with OpenJDK + SDK/NDK). Close Unity.
2. **Move it into the repo**: copy that project's `Packages/` and `ProjectSettings/` folders into this repo's `unity/`
   (next to `Assets/`), then Unity Hub → Add → `unity/`. Commit `Packages/` and `ProjectSettings/` once setup below is done.
3. **Packages** (Window → Package Manager): Input System, XR Plugin Management, OpenXR,
   and either *Meta XR Core SDK* or *XR Interaction Toolkit* (the tour scripts don't depend on either).
   Accept the Input System restart prompt (Active Input Handling = Input System Package, or Both).
   Window → TextMeshPro → Import TMP Essential Resources.
4. **Switch platform**: File → Build Profiles → Android → Switch.
5. **Player settings** (Android): Color Space **Linear**, Scripting Backend **IL2CPP**,
   Target Architectures **ARM64** only, Minimum API Level 32 (Android 12L) or what your Meta SDK asks.
6. **XR Plug-in Management** (Android tab): tick **OpenXR**, add the *Meta Quest* feature group
   (Meta Quest Support, + Oculus Touch Controller Profile under Interaction Profiles). Render mode: single pass instanced.
   If you use Meta XR SDK, run **Meta → Tools → Project Setup Tool → Fix All**.
7. **Scene**: add your XR rig (Meta *Camera Rig* building block, or XRI *XR Origin (XR Rig)*),
   then **Jodeghat → Set Up Tour In Open Scene**. It finds the camera and right-hand anchor and wires everything.
   Check the camera's **Clear Flags = Skybox** (Meta's passthrough setups set Solid Color).
8. **Play in the editor**: hold right mouse and drag to look; left click / Space to select;
   **M** map, **hold R 3 s** staff reset, **P** logs the yaw/pitch under the pointer for authoring.
9. **Build & Run** to the headset over USB (Developer Mode on).

## Controls on the headset

| Action | Input |
|---|---|
| Select hotspot / button | Right or left trigger, A button, or look at it for 1.6 s (gaze dwell) |
| Gallery map | X (left) or B (right) |
| Staff reset to entrance | Hold left menu (≡) button 3 s |

## Authoring the tour (`Resources/tour.json`)

* `panorama` is a Resources path without extension: `Panoramas/hall` → `Resources/Panoramas/hall.jpg`.
* Angles: **yaw 0 = centre of the image, positive = right; pitch 0 = horizon, positive = up.**
  From a pixel in a W×H equirect: `yaw = x / W * 360 − 180`, `pitch = 90 − y / H * 180`.
  Easiest: play the scene, point at the doorway, press **P**, paste the logged numbers.
* `yawOffset` rotates a panorama if the camera faced a different way for that shot.
* Exhibits: `text`, `textTe`, `audioEn`, `audioTe` (e.g. `Audio/a1_en`, MP3/OGG in `Resources/Audio`).
* Run **Jodeghat → Validate tour.json** after edits: missing images, broken links, unreachable nodes.

### Telugu text

TextMeshPro does not shape Telugu conjuncts correctly, so typed Telugu will look broken even with
a Telugu font. Recommended: record Telugu **audio** for every exhibit, and for on-screen Telugu text
put a pre-rendered PNG (e.g. exported from Google Docs/Figma with Noto Sans Telugu, ~1200×600, white text
on transparent) in `Resources/` and set `textImageTe`. That path is used in place of `textTe`.

## Panorama budget (Quest)

* Export from Insta360 Studio as 2:1 equirect JPG. Import cap is **4096** (`PanoramaImportSettings.MaxSize`).
  Quest 3/3S: raise to 8192 to keep 5.7K/6K detail; check memory on device.
* ASTC 6×6 4096×2048 ≈ 3.6 MB GPU memory per node, so current + neighbours stays small.
* Images must live under `Resources/Panoramas/` to get the import settings automatically.

## Regenerating placeholders

`python3 tools/make_placeholders.py` (from the repo root) (needs Pillow) rewrites one labelled grid image per node with circles
where link hotspots should appear and boxes for exhibits — if the in-headset hotspot sits on the drawn
marker, angles are right.
