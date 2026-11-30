from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "steam-store" / "client" / "concepts"
PAPER = "#F5F1E6"
INK = "#1A2B8F"
DARK = "#17204F"
GOLD = "#D99A36"
CYAN = "#2E9BB6"
VIOLET = "#5B5BD6"


def solid(color):
    return {"type": "solid", "color": color}


def shape(element_id, name, bounds, fill, border=None, rotation=0, opacity=1):
    item = {
        "elementId": element_id,
        "elementType": "shape",
        "bounds": bounds,
        "shapeName": name,
        "fill": solid(fill),
        "opacity": opacity,
    }
    if border:
        item["border"] = {"style": "solid", "width": border[0], "color": border[1]}
    if rotation:
        item["rotation"] = rotation
    return item


def line(element_id, bounds, points, color=INK, width=6, rotation=0, curve="round"):
    item = {
        "elementId": element_id,
        "elementType": "line",
        "bounds": bounds,
        "viewBox": [100, 100],
        "points": points,
        "curve": curve,
        "border": {"style": "solid", "width": width, "color": color},
    }
    if rotation:
        item["rotation"] = rotation
    return item


def grid(color="#75A6C422", dark=False):
    items = []
    for index, position in enumerate(range(32, 256, 32)):
        items.append(shape(f"gh-{index}", "rect", [0, position, 256, 0.8], color))
        items.append(shape(f"gv-{index}", "rect", [position, 0, 0.8, 256], "#FFFFFF0C" if dark else "#75A6C416"))
    return items


def swords(prefix, width=8):
    result = []
    specs = (
        ("gold", [64, 38, 10, 136], GOLD, -31),
        ("cyan", [91, 28, 10, 143], CYAN, -11),
        ("violet", [155, 28, 10, 143], VIOLET, 11),
        ("ink", [182, 38, 10, 136], INK, 31),
    )
    for name, bounds, color, rotation in specs:
        result.append(line(f"{prefix}-sword-{name}", bounds, "50,100 50,0", color, width, rotation))
    return result


def smiling_head(prefix, bounds, border_width=7, fill=PAPER):
    x, y, w, h = bounds
    return [
        shape(f"{prefix}-head", "ellipse", bounds, fill, (border_width, INK)),
        shape(f"{prefix}-eye-l", "ellipse", [x + w * 0.24, y + h * 0.38, w * 0.10, h * 0.14], INK),
        shape(f"{prefix}-eye-r", "ellipse", [x + w * 0.66, y + h * 0.38, w * 0.10, h * 0.14], INK),
        line(f"{prefix}-smile", [x + w * 0.31, y + h * 0.60, w * 0.38, h * 0.20], "0,20 50,85 100,5", INK, border_width * 0.55),
    ]


pages = []

# A：四色猎人头像——大头表情、四剑与手绘爆炸贴纸。
a = [shape("paper", "rect", [0, 0, 256, 256], PAPER)] + grid()
a.append(shape("burst-shadow", "star16", [25, 31, 208, 208], INK + "18", rotation=7))
a.append(shape("burst", "star16", [28, 25, 200, 200], GOLD + "42", rotation=-5))
a += swords("a", 9)
a += smiling_head("a", [77, 65, 102, 102], 8)
a.append(line("shoulders", [71, 160, 114, 58], "0,85 50,0 100,85", INK, 9))
a.append(line("body", [123, 164, 10, 58], "50,0 50,100", INK, 8))
a.append(shape("spark", "star4", [190, 34, 36, 36], GOLD, (3, INK), rotation=12))
pages.append(("a-hunter", a))

# B：穿越纸页——倾斜笔记本、蓝色传送门与跃出的小人。
b = [shape("paper", "rect", [0, 0, 256, 256], "#EAF4F2")] + grid()
b.append(shape("notebook-shadow", "roundRect", [40, 32, 178, 202], INK + "20", rotation=-5))
b.append(shape("notebook", "roundRect", [34, 24, 178, 202], PAPER, (6, INK), rotation=-8))
for index, y in enumerate((50, 88, 126, 164)):
    b.append(shape(f"hole-{index}", "ellipse", [42, y, 14, 14], "#D2CCBF", (2.5, INK)))
b.append(shape("portal-outer", "blockArc", [61, 57, 139, 139], VIOLET, (4, INK), rotation=-27))
b.append(shape("portal-inner", "blockArc", [78, 74, 105, 105], CYAN, None, rotation=38, opacity=0.92))
b += smiling_head("b", [106, 91, 43, 43], 5)
b.append(line("jump-body", [123, 130, 10, 48], "50,0 50,100", INK, 6, -12))
b.append(line("jump-arms", [91, 128, 72, 34], "0,75 50,0 100,35", INK, 6, -8))
b.append(line("jump-legs", [105, 169, 65, 42], "0,20 50,70 100,0", INK, 6, 8))
b.append(shape("plane", "triangle", [169, 34, 52, 42], CYAN, (3.5, INK), rotation=24))
b.append(line("motion-1", [177, 191, 47, 12], "0,50 100,35", GOLD, 5, -12))
b.append(line("motion-2", [184, 207, 38, 10], "0,50 100,35", VIOLET, 4, -12))
pages.append(("b-portal", b))

# C：墨潮一刀——深色底、高对比环斩与金色命中星。
c = [shape("ink-paper", "rect", [0, 0, 256, 256], DARK)] + grid("#FFFFFF10", dark=True)
c.append(shape("slash-shadow", "blockArc", [13, 19, 226, 226], INK, None, rotation=24))
c.append(shape("slash-main", "blockArc", [20, 14, 218, 218], CYAN, (3, PAPER), rotation=38))
c.append(shape("slash-inner", "blockArc", [49, 42, 164, 164], VIOLET, None, rotation=-52, opacity=0.88))
c.append(shape("impact", "star4", [174, 55, 52, 52], GOLD, (3, PAPER), rotation=14))
c.append(shape("hero-head", "ellipse", [106, 63, 44, 44], PAPER, (4, INK)))
c.append(line("hero-body", [124, 104, 10, 68], "50,0 50,100", PAPER, 8, -8))
c.append(line("hero-arms", [88, 108, 81, 47], "0,20 50,65 100,0", PAPER, 8, -8))
c.append(line("hero-legs", [98, 160, 65, 55], "0,100 50,0 100,90", PAPER, 8))
c.append(line("hero-blade", [135, 116, 95, 14], "0,60 100,25", GOLD, 10, -24))
c.append(line("hero-blade-glint", [164, 107, 62, 8], "0,60 100,25", PAPER, 3, -24))
c.append(shape("spark-small", "star4", [45, 52, 25, 25], PAPER, None, rotation=10))
pages.append(("c-slash", c))

# D：四色剑徽——几何徽章与四向剑刃，偏简洁品牌标志。
d = [shape("paper", "rect", [0, 0, 256, 256], PAPER)] + grid("#75A6C418")
d.append(shape("badge-shadow", "diamond", [30, 34, 202, 202], INK + "22", rotation=4))
d.append(shape("badge-outer", "diamond", [24, 24, 208, 208], INK))
d.append(shape("badge-inner", "diamond", [41, 41, 174, 174], PAPER))
for index, (color, rotation) in enumerate(((GOLD, 0), (CYAN, 90), (VIOLET, 180), (INK, 270))):
    d.append(shape(f"blade-{index}", "triangle", [111, 37, 34, 88], color, (3, INK), rotation=rotation))
d.append(shape("center-shadow", "ellipse", [82, 87, 100, 100], INK + "25"))
d += smiling_head("d", [76, 75, 104, 104], 8)
d.append(shape("badge-spark", "star4", [178, 170, 38, 38], GOLD, (3, INK), rotation=12))
pages.append(("d-badge", d))

(OUT / "pages").mkdir(parents=True, exist_ok=True)
project = {
    "version": "v2",
    "title": "坏了！我穿进作业本了！ · 客户端图标选稿",
    "size": [256, 256],
    "theme": {"colors": {"paper": PAPER, "ink": INK, "gold": GOLD, "cyan": CYAN, "violet": VIOLET}},
    "pages": [f"pages/{name}.page" for name, _ in pages],
}
(OUT / "steam-icon-concepts.kanva.pptd").write_text(
    yaml.safe_dump(project, allow_unicode=True, sort_keys=False), encoding="utf-8"
)
for name, elements in pages:
    background = DARK if name == "c-slash" else PAPER
    page = {"pageType": "cover", "background": solid(background), "elements": elements}
    (OUT / "pages" / f"{name}.page").write_text(
        yaml.safe_dump(page, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
print(OUT / "steam-icon-concepts.kanva.pptd")
