from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent
source = root / "assets" / "icon.png"
target = root / "assets" / "icon.ico"
with Image.open(source) as opened:
    image = opened.convert("RGBA")
    image.save(target, format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print(target)
