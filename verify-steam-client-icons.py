from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
BASE = ROOT / "steam-store" / "client-previews"
OUT = BASE / "readability"
OUT.mkdir(parents=True, exist_ok=True)

sources = {
    "shortcut": BASE / "shortcut" / "page-1.png",
    "app": BASE / "app" / "page-1.png",
}
images = {}
for name, path in sources.items():
    print(f"source={path} bytes={path.stat().st_size}")
    with Image.open(path) as opened:
        images[name] = opened.convert("RGB")
        print(f"source_size={opened.size}")

for size in (256, 128, 64, 32):
    target = OUT / f"shortcut-{size}x{size}.png"
    images["shortcut"].resize((size, size), Image.Resampling.LANCZOS).save(target)
    print(f"saved={target} bytes={target.stat().st_size}")
for size in (184, 92):
    target = OUT / f"app-{size}x{size}.png"
    images["app"].resize((size, size), Image.Resampling.LANCZOS).save(target)
    print(f"saved={target} bytes={target.stat().st_size}")

# 放大仅为人工检查，独立 PNG 保留对应实际尺寸。
canvas = Image.new("RGB", (1800, 480), "#E8E3D8")
draw = ImageDraw.Draw(canvas)
try:
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 22)
except OSError:
    font = ImageFont.load_default()
x = 35
for size in (256, 128, 64, 32):
    draw.text((x, 25), f"Shortcut {size}x{size}", fill="#1A2B8F", font=font)
    with Image.open(OUT / f"shortcut-{size}x{size}.png") as icon:
        scale = 256 // size
        shown = icon.convert("RGB").resize((256, 256), Image.Resampling.NEAREST)
        canvas.paste(shown, (x, 90))
    x += 292
for size in (184, 92):
    draw.text((x, 25), f"App {size}x{size}", fill="#1A2B8F", font=font)
    with Image.open(OUT / f"app-{size}x{size}.png") as icon:
        scale = 256 // size
        shown = icon.convert("RGB").resize((size * scale, size * scale), Image.Resampling.NEAREST)
        canvas.paste(shown, (x, 90))
    x += 292
canvas.save(OUT / "client-icons-contact-sheet.png")
print(OUT / "client-icons-contact-sheet.png")
