from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
BASE = ROOT / "steam-store" / "library-previews"
HERO_SOURCE = BASE / "hero" / "page-1.png"
LOGO_SOURCE = BASE / "logo" / "page-1.png"
OUT = BASE / "overlay-check"
OUT.mkdir(parents=True, exist_ok=True)

for path in (HERO_SOURCE, LOGO_SOURCE):
    with Image.open(path) as image:
        alpha = image.getchannel("A").getextrema() if "A" in image.getbands() else None
        print(f"source={path} bytes={path.stat().st_size} size={image.size} mode={image.mode} alpha={alpha}")

with Image.open(HERO_SOURCE) as opened:
    hero = opened.convert("RGB").resize((1920, 620), Image.Resampling.LANCZOS)
hero.save(OUT / "library-hero-1920x620.png")

with Image.open(LOGO_SOURCE) as opened:
    logo = opened.convert("RGBA")
    logo = logo.resize((1280, 320), Image.Resampling.LANCZOS)
alpha = logo.getchannel("A")
if alpha.getextrema()[0] == 255:
    # 模拟渲染器会把透明页面铺白；这里只生成临时去底副本用于叠加检查。
    # 正式透明 PNG 必须从设计编辑器导出，并再次检查 alpha 通道。
    flattened = logo.convert("RGB")
    transparent_pixels = []
    for red, green, blue in flattened.getdata():
        opacity = max(0, min(255, round((255 - min(red, green, blue) - 3) * 1.5)))
        if opacity == 0:
            transparent_pixels.append((255, 255, 255, 0))
            continue
        amount = opacity / 255
        foreground = tuple(
            max(0, min(255, round((channel - 255 * (1 - amount)) / amount)))
            for channel in (red, green, blue)
        )
        transparent_pixels.append((*foreground, opacity))
    logo.putdata(transparent_pixels)
    print("simulated renderer flattened transparency; generated a temporary validation-only cutout")
logo.save(OUT / "library-logo-1280x320.png")

# 模拟 Steam 库详情页的左下角 Logo 位置。
logo_small = logo.resize((640, 160), Image.Resampling.LANCZOS)
overlay = hero.convert("RGBA")
overlay.alpha_composite(logo_small, (96, 410))
overlay.convert("RGB").save(OUT / "library-hero-logo-left-bottom.jpg", quality=92)

# 3840×1240 中央 860×380 安全区，在 1920×620 预览中为 430×190。
safe = hero.copy()
draw = ImageDraw.Draw(safe)
draw.rectangle((745, 215, 1175, 405), outline="#D99A36", width=3)
safe.save(OUT / "library-hero-safe-area-check.png")
print(f"saved overlay and checks to {OUT}")
