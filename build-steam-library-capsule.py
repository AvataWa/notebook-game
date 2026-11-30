from pathlib import Path
from shutil import copy2

import yaml

ROOT = Path(__file__).resolve().parent
STORE = ROOT / "steam-store"
SHARED = STORE / "capsule-shared"
OUT = STORE / "library" / "capsule"
PAPER = "#F5F1E6"
INK = "#1A2B8F"
FONT = "ZCOOL KuaiLe"
WIDTH, HEIGHT = 600, 900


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


def text(element_id, value, bounds, size, rotation=0):
    item = {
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
            "letterSpacing": 2,
            "shadow": {"blur": 0, "color": "#13206518", "offset": [2, 3]},
        },
    }
    if rotation:
        item["rotation"] = rotation
    return item


def stroke(element_id, bounds, color, rotation=0, width=4):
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
for index, y in enumerate(range(24, HEIGHT, 38)):
    elements.append(rect(f"rule-{index}", [0, y, WIDTH, 1], "#75A6C42A"))
elements.append(rect("red-margin", [42, 0, 1.5, HEIGHT], "#C84A4A55"))
for index, y in enumerate(range(38, HEIGHT - 20, 82)):
    elements.append({
        "elementId": f"hole-{index}",
        "elementType": "shape",
        "bounds": [14, y, 18, 18],
        "shapeName": "ellipse",
        "fill": solid("#D2CCBF"),
        "border": {"width": 1.4, "color": "#56534D65"},
    })

# 2:3 竖版重新排版：上方品牌区，下方大幅真实环斩，而非拉伸商店竖版。
elements.append(image("battle", [0, 320, WIDTH, 580], "media/battle-crop.jpg"))
elements.append({
    "elementId": "paper-blend",
    "elementType": "shape",
    "bounds": [0, 250, WIDTH, 240],
    "shapeName": "rect",
    "fill": {
        "type": "gradient",
        "gradientType": "linear",
        "angle": 90,
        "stops": [
            {"position": 0, "color": PAPER + "FF"},
            {"position": 1, "color": PAPER + "00"},
        ],
    },
})
elements.append(image("title-ring", [310, -105, 400, 400], "media/ring-frame.png", 0.11, -11))
elements.append(text("title-main", "坏了！我穿进", [52, 48, 510, 88], 66, -1.5))
elements.append(text("title-sub", "作业本了！", [52, 128, 510, 98], 78, 1.5))
elements.append(stroke("title-underline", [56, 236, 330, 24], INK, -2, 4))
for index, (color, angle) in enumerate(zip(
    (INK, "#D99A36", "#2E9BB6", "#5B5BD6"),
    (-8, 5, -4, 9),
)):
    elements.append(stroke(
        f"color-stroke-{index}",
        [60 + index * 48, 307 + (index % 2) * 6, 70, 18],
        color,
        angle,
        3.2,
    ))

project = {
    "version": "v2",
    "title": "坏了！我穿进作业本了！ · Steam 库胶囊",
    "size": [WIDTH, HEIGHT],
    "customFonts": [{
        "family": FONT,
        "src": "https://statics.kimi.ai/neo-design-static/p-font/ZCOOL%20KuaiLe.ttf",
    }],
    "theme": {"colors": {"paper": PAPER, "ink": INK}},
    "pages": ["pages/capsule.page"],
}
page = {"pageType": "cover", "background": solid(PAPER), "elements": elements}

(OUT / "steam-library-capsule.kanva.pptd").write_text(
    yaml.safe_dump(project, allow_unicode=True, sort_keys=False), encoding="utf-8"
)
(OUT / "pages" / "capsule.page").write_text(
    yaml.safe_dump(page, allow_unicode=True, sort_keys=False), encoding="utf-8"
)
print(OUT / "steam-library-capsule.kanva.pptd")
