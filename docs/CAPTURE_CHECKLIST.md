# Capture checklist: Jodeghat Museum (Insta360 X5)

## Before the shoot
- [ ] Walk the museum, mark every capture point on a floor plan (one per room + doorways/turns, ~3–6 m apart). Name them (`entrance`, `hall`, …) — these become node ids.
- [ ] Note which exhibits get info hotspots and who writes/approves the EN + Telugu text.
- [ ] Permission for photography confirmed; plan a time with no visitors.
- [ ] Batteries charged (2+ spares), microSD formatted, lenses clean, lens guards OFF (they soften the stitch).
- [ ] Invisible selfie stick + **stable stand/tripod**, tape measure, small level.

## Camera settings
- [ ] Photo mode, **max resolution (8K/72MP)**, **HDR / PureShot (bracketed)** for windows vs dark galleries.
- [ ] Same height at every point: **~1.6 m lens height** (standing eye level).
- [ ] Lock white balance (don't use Auto) so rooms match; Auto exposure is fine with HDR.
- [ ] Self-timer 3–5 s or remote shutter from the app; **step out of frame** (hide behind a pillar or another room).
- [ ] Keep the **same lens facing the same direction** (e.g. lens 1 toward the museum entrance) every shot: keeps `yawOffset` ≈ 0.

## At each point
- [ ] Camera level, stand legs tucked, no person, no bag.
- [ ] Keep >1 m from walls and exhibits (stitch line distortion up close); turn a stitch seam away from key objects.
- [ ] Take 2 shots; check stitching/exposure on the phone before moving on.
- [ ] Note in a sheet: point name, file name, which way lens 1 faced, which exhibits are visible.

## After
- [ ] Insta360 Studio: export **equirectangular JPG 2:1**, stitching = optical-flow / AI stitching, horizon level fixed.
- [ ] Optional cleanup: patch the tripod at the nadir (logo/floor patch), touch up exposure.
- [ ] Resize to 4096×2048 (Quest 2) or 5760–8192 wide (Quest 3), rename to node id, drop into `Assets/Jodeghat/Resources/Panoramas/`.
- [ ] Record EN + Telugu narration per exhibit (quiet room, phone is fine, 30–60 s each), MP3/OGG into `Resources/Audio/`.
- [ ] Update `tour.json`, run **Jodeghat → Validate tour.json**, test on headset.
