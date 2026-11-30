from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "steam-store" / "capsule-previews" / "small" / "page-1.png"
OUT = ROOT / "steam-store" / "capsule-previews" / "small-readability"
OUT.mkdir(parents=True, exist_ok=True)

print(f"source_bytes={SOURCE.stat().st_size}")
with Image.open(SOURCE) as opened:
    source = opened.convert("RGB")
    print(f"source_size={source.size}")
    for width, height in ((462, 174), (184, 69), (120, 45)):
        resized = source.resize((width, height), Image.Resampling.LANCZOS)
        target = OUT / f"small-{width}x{height}.png"
        resized.save(target)
        print(f"saved={target} bytes={target.stat().st_size}")

# 放大展示仅便于人工检查；单独保存的三张 PNG 才是对应实际像素尺寸。
canvas = Image.new("RGB", (1104, 850), "#E8E3D8")
draw = ImageDraw.Draw(canvas)
try:
    label_font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 22)
except OSError:
    label_font = ImageFont.load_default()
rows = ((462, 174, 1), (184, 69, 3), (120, 45, 4))
y = 36
for width, height, scale in rows:
    draw.text((36, y - 28), f"{width} x {height}", fill="#1A2B8F", font=label_font)
    image = Image.open(OUT / f"small-{width}x{height}.png").convert("RGB")
    shown = image.resize((width * scale, height * scale), Image.Resampling.NEAREST)
    canvas.paste(shown, (36, y))
    y += height * scale + 82
canvas.save(OUT / "readability-contact-sheet.png")
print(OUT / "readability-contact-sheet.png")
