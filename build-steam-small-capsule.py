from pathlib import Path
from shutil import copy2

import yaml

ROOT = Path(__file__).resolve().parent
STORE = ROOT / "steam-store"
SHARED = STORE / "capsule-shared"
OUT = STORE / "capsules" / "small"
PAPER = "#F5F1E6"
INK = "#1A2B8F"
FONT = "ZCOOL KuaiLe"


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


def stroke(element_id, bounds, color, rotation=0, width=2.5):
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

elements = [rect("paper", [0, 0, 462, 174], PAPER)]
for index, y in enumerate((22, 54, 86, 118, 150)):
    elements.append(rect(f"rule-{index}", [0, y, 462, 0.8], "#75A6C426"))
elements.append(rect("red-margin", [12, 0, 1, 174], "#C84A4A42"))

# 真实游戏环斩只保留在右侧；纸色渐变保证小尺寸标题轮廓清楚。
elements.append(image("battle", [238, 0, 224, 174], "media/battle-crop.jpg"))
elements.append({
    "elementId": "paper-blend",
    "elementType": "shape",
    "bounds": [180, 0, 115, 174],
    "shapeName": "rect",
    "fill": {
        "type": "gradient",
        "gradientType": "linear",
        "angle": 0,
        "stops": [
            {"position": 0, "color": PAPER + "FF"},
            {"position": 1, "color": PAPER + "00"},
        ],
    },
})
elements.append(image("title-ring", [151, -15, 176, 176], "media/ring-frame.png", 0.08, -11))

for element_id, value, bounds, size, rotation in (
    ("title-main", "坏了！我穿进", [20, 28, 292, 40], 32, -1),
    ("title-sub", "作业本了！", [20, 65, 292, 46], 38, 1),
):
    elements.append({
        "elementId": element_id,
        "elementType": "text",
        "bounds": bounds,
        "content": {
            "text": value,
            "fontSize": size,
            "fontFamily": FONT,
            "color": INK,
            "bold": True,
            "wrap": False,
            "align": ["left", "middle"],
            "letterSpacing": 0,
            "shadow": {"blur": 0, "color": "#13206514", "offset": [1, 2]},
        },
        "rotation": rotation,
    })
elements.append(stroke("title-underline", [21, 112, 221, 14], INK, -1.5, 2.8))
for index, (color, angle) in enumerate(zip(
    (INK, "#D99A36", "#2E9BB6", "#5B5BD6"),
    (-6, 4, -3, 7),
)):
    elements.append(stroke(
        f"color-stroke-{index}",
        [22 + index * 43, 137 + (index % 2) * 3, 48, 10],
        color + "8C",
        angle,
        2.2,
    ))

project = {
    "version": "v2",
    "title": "坏了！我穿进作业本了！ · Steam 小胶囊",
    "size": [462, 174],
    "customFonts": [{
        "family": FONT,
        "src": "https://statics.kimi.ai/neo-design-static/p-font/ZCOOL%20KuaiLe.ttf",
    }],
    "theme": {"colors": {"paper": PAPER, "ink": INK}},
    "pages": ["pages/capsule.page"],
}
page = {"pageType": "cover", "background": solid(PAPER), "elements": elements}

(OUT / "steam-small-capsule.kanva.pptd").write_text(
    yaml.safe_dump(project, allow_unicode=True, sort_keys=False), encoding="utf-8"
)
(OUT / "pages" / "capsule.page").write_text(
    yaml.safe_dump(page, allow_unicode=True, sort_keys=False), encoding="utf-8"
)
print(OUT / "steam-small-capsule.kanva.pptd")
