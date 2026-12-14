"""Generate labelled placeholder equirect panoramas from tour.json.

Each image shows a yaw/pitch grid, the node name, and a marker where every link/exhibit
hotspot should appear, so you can check in the headset that hotspots line up.

Usage: python3 tools/make_placeholders.py [width]   (default 4096; height = width / 2)
"""
import json, sys, colorsys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent / "unity/Assets/Jodeghat/Resources"
W = int(sys.argv[1]) if len(sys.argv) > 1 else 4096
H = W // 2

def font(size):
    for f in ["DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "Arial Bold.ttf", "arialbd.ttf"]:
        try: return ImageFont.truetype(f, size)
        except OSError: pass
    return ImageFont.load_default()

def px(yaw, pitch):
    return ((yaw + 180) % 360 / 360 * W, (90 - pitch) / 180 * H)

tour = json.loads((ROOT / "tour.json").read_text(encoding="utf-8"))
titles = {n["id"]: n["title"] for n in tour["nodes"]}
big, mid, small = font(W // 28), font(W // 64), font(W // 110)

for i, node in enumerate(tour["nodes"]):
    hue = i / max(1, len(tour["nodes"]))
    sky = tuple(int(c * 255) for c in colorsys.hsv_to_rgb(hue, 0.35, 0.55))
    floor = tuple(int(c * 255) for c in colorsys.hsv_to_rgb(hue, 0.45, 0.25))
    img = Image.new("RGB", (W, H), sky)
    d = ImageDraw.Draw(img)
    d.rectangle([0, H // 2, W, H], fill=floor)
    for yaw in range(-180, 180, 30):
        x = px(yaw, 0)[0]
        d.line([x, 0, x, H], fill=(255, 255, 255), width=max(1, W // 2048) * (3 if yaw % 90 == 0 else 1))
        d.text((x + 6, H // 2 + 6), f"{yaw}°", fill="white", font=small)
    for pitch in range(-60, 90, 30):
        y = px(0, pitch)[1]
        d.line([0, y, W, y], fill=(255, 255, 255), width=3 if pitch == 0 else 1)
        d.text((6, y + 4), f"{pitch}°", fill="white", font=small)
    for yaw, word in [(0, "FRONT"), (90, "RIGHT"), (180, "BACK"), (-90, "LEFT")]:
        x, y = px(yaw, 25)
        d.text((x, y), f"{node['title']}\n{word}", fill="white", font=big, anchor="mm", align="center")
    r = W // 70
    for l in node.get("links", []):
        x, y = px(l["yaw"], l["pitch"])
        d.ellipse([x - r, y - r, x + r, y + r], outline=(255, 190, 60), width=r // 4)
        d.text((x, y + r * 2), "→ " + titles.get(l["target"], l["target"]), fill=(255, 190, 60), font=mid, anchor="mm")
    for e in node.get("exhibits", []):
        x, y = px(e["yaw"], e["pitch"])
        d.rectangle([x - r * 3, y - r * 2, x + r * 3, y + r * 2], outline=(90, 200, 255), width=r // 4)
        d.text((x, y + r * 3), e["title"], fill=(90, 200, 255), font=mid, anchor="mm")
    out = ROOT / (node["panorama"] + ".jpg")
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, quality=88)
    print("wrote", out)
