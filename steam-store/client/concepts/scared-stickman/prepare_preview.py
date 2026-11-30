from pathlib import Path
from PIL import Image

root = Path(r"E:\KimiData\kimi\tasks\2026-11-01\19-51-15-88afe6a8\notebook-game\steam-store\client\concepts\scared-stickman")
source = Image.open(root / "scared-stickman-icon-v1.png").convert("RGB")
w, h = source.size
margin = 80
clean = source.crop((margin, margin, w - margin, h - margin))
clean.save(root / "scared-stickman-icon-clean.png")
clean.resize((512, 512), Image.Resampling.LANCZOS).save(root / "scared-stickman-icon-512.png")
clean.resize((32, 32), Image.Resampling.LANCZOS).save(root / "scared-stickman-icon-32.png")
print(clean.size)
