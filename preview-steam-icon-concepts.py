from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
BASE = ROOT / "steam-store" / "client-previews" / "concepts"
OUT = BASE / "selection"
OUT.mkdir(parents=True, exist_ok=True)
NAMES = (("A", "四色猎人"), ("B", "穿越纸页"), ("C", "墨潮一刀"), ("D", "四色剑徽"))

canvas = Image.new("RGB", (1200, 500), "#E8E3D8")
draw = ImageDraw.Draw(canvas)
try:
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 25)
    small_font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 18)
except OSError:
    font = small_font = ImageFont.load_default()

for index, (letter, name) in enumerate(NAMES):
    source = BASE / f"page-{index + 1}.png"
    with Image.open(source) as opened:
        image = opened.convert("RGB")
        print(f"source={source} bytes={source.stat().st_size} size={opened.size}")
        icon = image.resize((256, 256), Image.Resampling.LANCZOS)
    icon.save(OUT / f"concept-{letter.lower()}-256.png")
    icon.resize((64, 64), Image.Resampling.LANCZOS).save(OUT / f"concept-{letter.lower()}-64.png")
    icon.resize((32, 32), Image.Resampling.LANCZOS).save(OUT / f"concept-{letter.lower()}-32.png")
    x = 18 + index * 296
    draw.text((x + 8, 15), f"{letter} · {name}", fill="#1A2B8F", font=font)
    canvas.paste(icon, (x + 8, 62))
    canvas.paste(Image.open(OUT / f"concept-{letter.lower()}-64.png"), (x + 50, 365))
    canvas.paste(Image.open(OUT / f"concept-{letter.lower()}-32.png"), (x + 164, 381))
    draw.text((x + 50, 337), "64 px", fill="#56534D", font=small_font)
    draw.text((x + 156, 337), "32 px", fill="#56534D", font=small_font)

contact = OUT / "icon-concepts-contact-sheet.png"
canvas.save(contact)
print(f"saved={contact} bytes={contact.stat().st_size}")
