from pathlib import Path
from shutil import copy2

import yaml

ROOT = Path(__file__).resolve().parent
STORE = ROOT / "steam-store"
SHARED = STORE / "capsule-shared"
LIBRARY = STORE / "library"
PAPER = "#F5F1E6"
INK = "#1A2B8F"
FONT = "ZCOOL KuaiLe"
FONT_URL = "https://statics.kimi.ai/neo-design-static/p-font/ZCOOL%20KuaiLe.ttf"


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


def write_project(out, filename, title, size, page_name, elements, background, font=False):
    (out / "pages").mkdir(parents=True, exist_ok=True)
    (out / "media").mkdir(exist_ok=True)
    project = {
        "version": "v2",
        "title": title,
        "size": size,
        "theme": {"colors": {"paper": PAPER, "ink": INK}},
        "pages": [f"pages/{page_name}.page"],
    }
    if font:
        project["customFonts"] = [{"family": FONT, "src": FONT_URL}]
    page = {"pageType": "cover", "background": solid(background), "elements": elements}
    (out / filename).write_text(
        yaml.safe_dump(project, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    (out / "pages" / f"{page_name}.page").write_text(
        yaml.safe_dump(page, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    print(out / filename)


# Library Hero：3840×1240，只有画面，没有任何文字。
hero = LIBRARY / "hero"
(hero / "media").mkdir(parents=True, exist_ok=True)
copy2(SHARED / "battle-crop.jpg", hero / "media" / "battle-crop.jpg")
copy2(SHARED / "ring-frame.png", hero / "media" / "ring-frame.png")

hero_elements = [rect("paper", [0, 0, 3840, 1240], PAPER)]
for index, y in enumerate(range(26, 1240, 38)):
    hero_elements.append(rect(f"rule-{index}", [0, y, 3840, 1], "#75A6C420"))
hero_elements.append(rect("left-margin", [320, 0, 2, 1240], "#C84A4A32"))
hero_elements.append(rect("right-margin", [3518, 0, 2, 1240], "#C84A4A32"))
hero_elements.append(image("left-ring", [70, 170, 900, 900], "media/ring-frame.png", 0.48, -13))
hero_elements.append(image("right-ring", [2920, 110, 860, 860], "media/ring-frame.png", 0.36, 17))
hero_elements.append(image("battle", [1090, 0, 1660, 1240], "media/battle-crop.jpg"))
hero_elements.append(gradient("left-blend", [850, 0, 500, 1240], PAPER + "FF", PAPER + "00"))
hero_elements.append(gradient("right-blend", [2490, 0, 500, 1240], PAPER + "00", PAPER + "FF"))
for index, (color, angle) in enumerate(zip(
    (INK, "#D99A36", "#2E9BB6", "#5B5BD6"),
    (-7, 4, -4, 8),
)):
    hero_elements.append(stroke(
        f"left-color-{index}",
        [180 + index * 110, 1080 + (index % 2) * 20, 230, 36],
        color + "70",
        angle,
        5,
    ))
    hero_elements.append(stroke(
        f"right-color-{index}",
        [3030 + index * 100, 80 + (index % 2) * 18, 210, 34],
        color + "60",
        -angle,
        4.5,
    ))
write_project(
    hero,
    "steam-library-hero.kanva.pptd",
    "坏了！我穿进作业本了！ · Steam 库主页横幅",
    [3840, 1240],
    "hero",
    hero_elements,
    PAPER,
)

# Library Logo：1280×320 透明底，只含标题字形与手写下划线。
logo = LIBRARY / "logo"
logo_elements = [{
    "elementId": "logo-title",
    "elementType": "text",
    "bounds": [30, 18, 1220, 214],
    "content": {
        "text": "坏了！我穿进作业本了！",
        "fontSize": 96,
        "fontFamily": FONT,
        "color": INK,
        "bold": True,
        "wrap": False,
        "align": ["center", "middle"],
        "letterSpacing": 2,
        "shadow": {"blur": 0, "color": "#13206518", "offset": [3, 4]},
    },
}]
logo_elements.append(stroke("logo-underline", [140, 230, 1000, 40], INK, -1.2, 6))
write_project(
    logo,
    "steam-library-logo.kanva.pptd",
    "坏了！我穿进作业本了！ · Steam 库透明标题",
    [1280, 320],
    "logo",
    logo_elements,
    "#FFFFFF00",
    font=True,
)
