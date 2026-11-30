from pathlib import Path

import yaml
from PIL import Image

ROOT = Path(__file__).resolve().parent
STORE = ROOT / "steam-store"
DESIGNS = {
    "Header Capsule": ("capsules/header/steam-header-capsule.kanva.pptd", [920, 430]),
    "Small Capsule": ("capsules/small/steam-small-capsule.kanva.pptd", [462, 174]),
    "Main Capsule": ("capsules/main/steam-main-capsule.kanva.pptd", [1232, 706]),
    "Vertical Capsule": ("capsules/vertical/steam-vertical-capsule.kanva.pptd", [748, 896]),
    "Page Background": ("background/steam-page-background.kanva.pptd", [1438, 810]),
    "Library Capsule": ("library/capsule/steam-library-capsule.kanva.pptd", [600, 900]),
    "Library Hero": ("library/hero/steam-library-hero.kanva.pptd", [3840, 1240]),
    "Library Logo": ("library/logo/steam-library-logo.kanva.pptd", [1280, 320]),
    "Shortcut Icon": ("client/shortcut/steam-shortcut-icon.kanva.pptd", [256, 256]),
    "App Icon": ("client/app/steam-app-icon.kanva.pptd", [184, 184]),
}

for name, (relative, expected) in DESIGNS.items():
    path = STORE / relative
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    actual = data["size"]
    assert actual == expected, f"{name}: expected {expected}, got {actual}"
    for page in data["pages"]:
        page_path = path.parent / page
        assert page_path.is_file(), f"missing page: {page}"
        page_data = yaml.safe_load(page_path.read_text(encoding="utf-8"))
        if name == "Library Hero":
            assert all(item["elementType"] != "text" for item in page_data["elements"])
        if name == "Library Logo":
            assert page_data["background"]["color"] == "#FFFFFF00"
    print(f"PASS design {name}: {actual[0]}x{actual[1]}")

screenshots = sorted((STORE / "screenshots").glob("*.jpg"))
assert len(screenshots) == 6, f"expected 6 screenshots, got {len(screenshots)}"
for path in screenshots:
    with Image.open(path) as image:
        width, height = image.size
        assert width >= 1920 and height >= 1080
        assert abs(width / height - 16 / 9) < 0.001
        print(f"PASS screenshot {path.name}: {width}x{height}")

for relative in ("store-page-zh-CN.md", "store-page-en.md"):
    path = STORE / relative
    assert path.is_file() and path.stat().st_size > 0
    print(f"PASS copy {relative}: {path.stat().st_size} bytes")
