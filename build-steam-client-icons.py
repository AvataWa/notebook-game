from pathlib import Path
from shutil import copy2

import yaml

ROOT = Path(__file__).resolve().parent
STORE = ROOT / "steam-store"
SOURCE = STORE / "client" / "concepts" / "scared-stickman" / "scared-stickman-icon-clean.png"
PAPER = "#F5F1E6"
INK = "#1A2B8F"


def build_icon(out, filename, title, size):
    (out / "pages").mkdir(parents=True, exist_ok=True)
    (out / "media").mkdir(exist_ok=True)
    copy2(SOURCE, out / "media" / "scared-stickman-icon.png")

    # 使用完整方形纸面扫描，不再叠加矢量圆环或角色，保留真实笔触。
    elements = [{
        "elementId": "handdrawn-scared-stickman",
        "elementType": "image",
        "bounds": [0, 0, size, size],
        "src": "media/scared-stickman-icon.png",
        "fit": {"mode": "cover"},
        "opacity": 1,
    }]
    project = {
        "version": "v2",
        "title": title,
        "size": [size, size],
        "theme": {"colors": {"paper": PAPER, "ink": INK}},
        "pages": ["pages/icon.page"],
    }
    page = {
        "pageType": "cover",
        "background": {"type": "solid", "color": PAPER},
        "elements": elements,
    }
    (out / filename).write_text(
        yaml.safe_dump(project, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    (out / "pages" / "icon.page").write_text(
        yaml.safe_dump(page, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    print(out / filename)


build_icon(
    STORE / "client" / "shortcut",
    "steam-shortcut-icon.kanva.pptd",
    "坏了！我穿进作业本了！ · Steam 快捷方式图标",
    256,
)
build_icon(
    STORE / "client" / "app",
    "steam-app-icon.kanva.pptd",
    "坏了！我穿进作业本了！ · Steam 应用图标",
    184,
)
