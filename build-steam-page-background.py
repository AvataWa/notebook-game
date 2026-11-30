from pathlib import Path
from shutil import copy2

import yaml

ROOT = Path(__file__).resolve().parent
STORE = ROOT / "steam-store"
SHARED = STORE / "capsule-shared"
OUT = STORE / "background"
PAPER = "#F5F1E6"
INK = "#1A2B8F"
WIDTH, HEIGHT = 1438, 810


def solid(color):
    return {"type": "solid", "color": color}


def rect(element_id, bounds, color):
    return {
        "elementId": element_id,
        "elementType": "shape",
        "bounds": bounds,
        "shapeName": "rect",
        "fill": solid(color),
    }


def image(element_id, bounds, src, opacity=1, rotation=0):
    item = {
        "elementId": element_id,
        "elementType": "image",
        "bounds": bounds,
        "src": src,
        "fit": {"mode": "cover"},
        "opacity": opacity,
    }
    if rotation:
        item["rotation"] = rotation
    return item


def gradient(element_id, bounds, start, end):
    return {
        "elementId": element_id,
        "elementType": "shape",
        "bounds": bounds,
        "shapeName": "rect",
        "fill": {
            "type": "gradient",
            "gradientType": "linear",
            "angle": 0,
            "stops": [
                {"position": 0, "color": start},
                {"position": 1, "color": end},
            ],
        },
    }


def stroke(element_id, bounds, color, rotation=0, width=3):
    item = {
        "elementId": element_id,
        "elementType": "line",
        "bounds": bounds,
        "viewBox": [100, 20],
        "points": "0,13 28,8 66,14 100,5",
        "curve": "smooth",
        "border": {"style": "solid", "width": width, "color": color},
    }
    if rotation:
        item["rotation"] = rotation
    return item


(OUT / "pages").mkdir(parents=True, exist_ok=True)
(OUT / "media").mkdir(exist_ok=True)
copy2(SHARED / "battle-crop.jpg", OUT / "media" / "battle-crop.jpg")
copy2(SHARED / "ring-frame.png", OUT / "media" / "ring-frame.png")

elements = [rect("paper", [0, 0, WIDTH, HEIGHT], PAPER)]
# 两侧仅保留低对比涂鸦；中央正文区用纸张底色与柔和渐变覆盖。
elements.append(image("left-ring", [-155, 102, 550, 550], "media/ring-frame.png", 0.14, -13))
elements.append(image("right-battle", [1030, 0, 408, 810], "media/battle-crop.jpg", 0.20))
elements.append(rect("reading-column", [230, 0, 978, HEIGHT], PAPER))
elements.append(gradient("left-fade", [100, 0, 160, HEIGHT], PAPER + "00", PAPER + "FF"))
elements.append(gradient("right-fade", [1178, 0, 160, HEIGHT], PAPER + "FF", PAPER + "00"))

for index, y in enumerate(range(30, HEIGHT, 38)):
    elements.append(rect(f"rule-{index}", [0, y, WIDTH, 0.8], "#75A6C41C"))
elements.append(rect("left-margin", [202, 0, 1, HEIGHT], "#C84A4A26"))
elements.append(rect("right-margin", [1236, 0, 1, HEIGHT], "#C84A4A26"))

for index, (color, angle) in enumerate(zip(
    (INK, "#D99A36", "#2E9BB6", "#5B5BD6"),
    (-9, 5, -5, 8),
)):
    elements.append(stroke(
        f"left-color-{index}",
        [24 + index * 27, 680 + (index % 2) * 12, 106, 22],
        color + "55",
        angle,
        3,
    ))
    elements.append(stroke(
        f"right-color-{index}",
        [1250 + index * 24, 94 + (index % 2) * 11, 96, 20],
        color + "48",
        -angle,
        2.8,
    ))

project = {
    "version": "v2",
    "title": "坏了！我穿进作业本了！ · Steam 商店页背景",
    "size": [WIDTH, HEIGHT],
    "theme": {"colors": {"paper": PAPER, "ink": INK}},
    "pages": ["pages/background.page"],
}
page = {"pageType": "cover", "background": solid(PAPER), "elements": elements}

(OUT / "steam-page-background.kanva.pptd").write_text(
    yaml.safe_dump(project, allow_unicode=True, sort_keys=False), encoding="utf-8"
)
(OUT / "pages" / "background.page").write_text(
    yaml.safe_dump(page, allow_unicode=True, sort_keys=False), encoding="utf-8"
)
print(OUT / "steam-page-background.kanva.pptd")
